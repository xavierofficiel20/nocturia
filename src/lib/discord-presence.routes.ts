/* ============================================================================
  Routes API Discord Rich Presence — Handlers HTTP purs (pour server.ts)
  - GET    /api/discord/presence               : Lit la présence active (cookie ou Bearer sync token)
  - POST   /api/discord/presence               : Met à jour la présence en lecture (cookie Discord requis)
  - DELETE /api/discord/presence               : Efface immédiatement la présence
  - POST   /api/discord/presence/token         : Génère un jeton HMAC personnel pour le pont Discord Desktop
  - GET    /api/discord/presence/companion.mjs : Télécharge le pont Node.js zéro-dépendance pour Discord Desktop
============================================================================ */

import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { getSessionFromRequest } from "./auth.server";
import {
  buildDiscordRichPresenceActivity,
  isPresenceExpired,
  sanitizePresenceHttpUrl,
  sanitizePresenceText,
  type DiscordPlaybackState,
  type StoredDiscordPresence,
} from "./discord-presence";

const TOKEN_PREFIX = "nrpc_";
const MAX_STORED_PRESENCES = 2_000;

const globalPresenceStore = globalThis as typeof globalThis & {
  __nocturiaDiscordPresences?: Map<string, StoredDiscordPresence>;
  __nocturiaDiscordRpcSecret?: string;
};

function getPresenceMap(): Map<string, StoredDiscordPresence> {
  if (!globalPresenceStore.__nocturiaDiscordPresences) {
    globalPresenceStore.__nocturiaDiscordPresences = new Map();
  }
  return globalPresenceStore.__nocturiaDiscordPresences;
}

function getTokenSigningSecret(): string {
  const configured = (process.env["SESSION_SECRET"] ?? "").trim();
  if (configured) return configured;
  if (!globalPresenceStore.__nocturiaDiscordRpcSecret) {
    globalPresenceStore.__nocturiaDiscordRpcSecret = randomBytes(32).toString("hex");
  }
  return globalPresenceStore.__nocturiaDiscordRpcSecret;
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function isSameOriginMutation(request: Request): boolean {
  const customHeader = request.headers.get("x-requested-with");
  if (customHeader === "Nocturia-Client") return true;
  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? request.headers.get("host");
  if (!origin) return true;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function createDiscordPresenceSyncToken(discordId: string): string {
  const cleanId = discordId.trim();
  const payload = Buffer.from(JSON.stringify({ sub: cleanId, scope: "discord_rpc" })).toString(
    "base64url",
  );
  const sig = createHmac("sha256", getTokenSigningSecret())
    .update(`discord-rpc:${payload}`)
    .digest("base64url");
  return `${TOKEN_PREFIX}${payload}.${sig}`;
}

export function verifyDiscordPresenceSyncToken(token: string): string | null {
  if (!token || !token.startsWith(TOKEN_PREFIX)) return null;
  const raw = token.slice(TOKEN_PREFIX.length);
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return null;
  const payload = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expected = createHmac("sha256", getTokenSigningSecret())
    .update(`discord-rpc:${payload}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: unknown;
      scope?: unknown;
    };
    if (parsed.scope !== "discord_rpc" || typeof parsed.sub !== "string") return null;
    const sub = parsed.sub.trim();
    return /^\d{5,30}$/.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

function resolveBearerDiscordId(request: Request): string | null {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  const token = auth.slice(7).trim();
  return verifyDiscordPresenceSyncToken(token);
}

function pruneExpiredPresences(nowMs = Date.now()) {
  const map = getPresenceMap();
  for (const [id, entry] of map) {
    if (isPresenceExpired(entry.updatedAt, nowMs)) {
      map.delete(id);
    }
  }
  if (map.size > MAX_STORED_PRESENCES) {
    const entries = [...map.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    const excess = map.size - MAX_STORED_PRESENCES;
    for (let i = 0; i < excess; i += 1) {
      const key = entries[i]?.[0];
      if (key) map.delete(key);
    }
  }
}

export function getActiveDiscordPresenceForUser(
  discordId: string,
  nowMs = Date.now(),
): StoredDiscordPresence | null {
  const map = getPresenceMap();
  const entry = map.get(discordId);
  if (!entry) return null;
  if (isPresenceExpired(entry.updatedAt, nowMs)) {
    map.delete(discordId);
    return null;
  }
  return entry;
}

export function clearDiscordPresenceForUser(discordId: string): void {
  getPresenceMap().delete(discordId);
}

export function buildCompanionBridgeScript(params: { origin: string; clientId: string }): string {
  const safeOrigin = sanitizePresenceHttpUrl(params.origin) ?? "https://nocturia.app";
  const safeClientId = /^\d{5,30}$/.test(params.clientId.trim())
    ? params.clientId.trim()
    : "1409981197043372164";

  return `#!/usr/bin/env node
/**
 * Nocturia — Pont Discord Rich Presence (zéro dépendance, Node.js 18+)
 *
 * Affiche automatiquement l'animé que vous regardez sur Nocturia dans votre
 * statut Discord ("Regarde Frieren — S01E01 · La fin de l'aventure").
 *
 * Utilisation :
 *   NOCTURIA_RPC_TOKEN="votre_jeton" node nocturia-discord-rpc.mjs
 *
 * Ou passez le jeton directement en argument :
 *   node nocturia-discord-rpc.mjs "votre_jeton"
 */

import net from "node:net";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const SITE_ORIGIN = process.env.NOCTURIA_URL || ${JSON.stringify(safeOrigin)};
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || ${JSON.stringify(safeClientId)};
const SYNC_TOKEN = (process.argv[2] || process.env.NOCTURIA_RPC_TOKEN || "").trim();
const POLL_MS = 5000;

if (!SYNC_TOKEN) {
  console.error("[Nocturia RPC] Jeton manquant. Copiez votre commande depuis Paramètres > Lecture > Discord Rich Presence.");
  process.exit(1);
}

function getIpcPaths() {
  if (process.platform === "win32") {
    return Array.from({ length: 10 }, (_, i) => "\\\\\\\\.\\\\pipe\\\\discord-ipc-" + i);
  }
  const base =
    process.env.XDG_RUNTIME_DIR ||
    process.env.TMPDIR ||
    process.env.TMP ||
    process.env.TEMP ||
    os.tmpdir();
  const dirs = [base, path.join(base, "app/com.discordapp.Discord"), path.join(base, "snap.discord")];
  const paths = [];
  for (const dir of dirs) {
    for (let i = 0; i < 10; i += 1) {
      paths.push(path.join(dir, "discord-ipc-" + i));
    }
  }
  return paths;
}

function encodeFrame(opcode, payload) {
  const data = Buffer.from(JSON.stringify(payload), "utf8");
  const header = Buffer.alloc(8);
  header.writeInt32LE(opcode, 0);
  header.writeInt32LE(data.length, 4);
  return Buffer.concat([header, data]);
}

function connectDiscordIpc() {
  return new Promise((resolve, reject) => {
    const candidates = getIpcPaths();
    let idx = 0;

    function tryNext() {
      if (idx >= candidates.length) {
        reject(new Error("Discord Desktop introuvable. Vérifiez que l'application Discord est ouverte."));
        return;
      }
      const target = candidates[idx++];
      const socket = net.createConnection(target);
      let settled = false;

      socket.once("connect", () => {
        settled = true;
        socket.write(encodeFrame(0, { v: 1, client_id: DISCORD_CLIENT_ID }));
        resolve(socket);
      });

      socket.once("error", () => {
        socket.destroy();
        if (!settled) tryNext();
      });
    }

    tryNext();
  });
}

function sendActivity(socket, activity) {
  const payload = {
    cmd: "SET_ACTIVITY",
    args: {
      pid: process.pid,
      activity: activity
        ? {
            type: 3,
            name: activity.name,
            details: activity.details,
            ...(activity.state ? { state: activity.state } : {}),
            ...(activity.timestamps ? { timestamps: activity.timestamps } : {}),
            ...(activity.assets ? { assets: activity.assets } : {}),
            ...(activity.buttons ? { buttons: activity.buttons } : {}),
          }
        : null,
    },
    nonce: crypto.randomUUID(),
  };
  socket.write(encodeFrame(1, payload));
}

async function fetchLivePresence() {
  const res = await fetch(new URL("/api/discord/presence", SITE_ORIGIN), {
    headers: {
      Authorization: "Bearer " + SYNC_TOKEN,
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error("HTTP " + res.status);
  }
  const data = await res.json();
  return data && data.active && data.presence ? data.presence.activity : null;
}

let activeSocket = null;
let lastSignature = null;

async function ensureSocket() {
  if (activeSocket && !activeSocket.destroyed) return activeSocket;
  activeSocket = await connectDiscordIpc();
  activeSocket.on("close", () => {
    activeSocket = null;
    lastSignature = null;
  });
  activeSocket.on("error", () => {
    activeSocket = null;
    lastSignature = null;
  });
  console.log("[Nocturia RPC] Connecté à Discord Desktop.");
  return activeSocket;
}

async function tick() {
  try {
    const activity = await fetchLivePresence();
    const signature = JSON.stringify(activity || null);
    if (signature === lastSignature) return;
    const socket = await ensureSocket();
    sendActivity(socket, activity);
    lastSignature = signature;
    if (activity) {
      console.log("[Nocturia RPC] Statut actif : Regarde " + activity.name + " — " + activity.details);
    } else {
      console.log("[Nocturia RPC] Lecture terminée — statut Discord effacé.");
    }
  } catch (err) {
    console.warn("[Nocturia RPC] En attente :", err instanceof Error ? err.message : String(err));
  }
}

console.log("[Nocturia RPC] Synchronisation démarrée avec " + SITE_ORIGIN);
void tick();
setInterval(() => {
  void tick();
}, POLL_MS);
`;
}

async function handleGetPresence(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  const bearerDiscordId = session ? null : resolveBearerDiscordId(request);
  const discordId = session?.discordId ?? bearerDiscordId;

  if (!discordId) {
    return jsonResponse({ ok: false, error: "Non authentifié" }, 401);
  }

  const presence = getActiveDiscordPresenceForUser(discordId);
  return jsonResponse({
    ok: true,
    active: Boolean(presence),
    presence,
  });
}

async function handlePostPresence(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return jsonResponse({ ok: false, error: "Origine non autorisée" }, 403);
  }

  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ ok: false, error: "Connexion Discord requise" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return jsonResponse({ ok: false, error: "Payload JSON invalide" }, 400);
    }
    body = raw as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: "Body JSON invalide" }, 400);
  }

  if (body["active"] === false) {
    clearDiscordPresenceForUser(session.discordId);
    return jsonResponse({ ok: true, active: false, presence: null });
  }

  const animeId = Number(body["animeId"]);
  const animeTitle = sanitizePresenceText(body["animeTitle"], 96);
  if (!Number.isSafeInteger(animeId) || animeId <= 0 || !animeTitle) {
    return jsonResponse({ ok: false, error: "animeId et animeTitle valides requis" }, 400);
  }

  const seasonRaw = Number(body["season"]);
  const episodeRaw = Number(body["episode"]);
  const season = Number.isSafeInteger(seasonRaw) && seasonRaw >= 0 ? seasonRaw : 1;
  const episode = Number.isSafeInteger(episodeRaw) && episodeRaw >= 1 ? episodeRaw : 1;
  const isMovie = body["isMovie"] === true;
  const episodeTitle = sanitizePresenceText(body["episodeTitle"], 108) || null;
  const showSynopsis = body["showSynopsis"] !== false;
  const synopsis = showSynopsis ? sanitizePresenceText(body["synopsis"], 160) || null : null;
  const coverImage = sanitizePresenceHttpUrl(body["coverImage"]);
  const pageUrl = sanitizePresenceHttpUrl(body["pageUrl"]);
  const playbackState: DiscordPlaybackState =
    body["playbackState"] === "paused" ? "paused" : "playing";

  const progressRaw = Number(body["progressSeconds"]);
  const progressSeconds =
    Number.isFinite(progressRaw) && progressRaw >= 0
      ? Math.min(86_400, Math.floor(progressRaw))
      : 0;
  const durationRaw = Number(body["durationSeconds"]);
  const durationSeconds =
    Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.min(86_400, Math.floor(durationRaw))
      : null;

  const nowMs = Date.now();
  const activity = buildDiscordRichPresenceActivity({
    animeId,
    animeTitle,
    season,
    episode,
    isMovie,
    episodeTitle,
    synopsis,
    showSynopsis,
    coverImage,
    playbackState,
    progressSeconds,
    durationSeconds: durationSeconds ?? undefined,
    pageUrl,
    nowMs,
  });

  const record: StoredDiscordPresence = {
    discordId: session.discordId,
    animeId,
    animeTitle,
    season,
    episode,
    isMovie,
    episodeTitle,
    synopsis,
    coverImage,
    playbackState,
    progressSeconds,
    durationSeconds,
    pageUrl,
    updatedAt: nowMs,
    activity,
  };

  pruneExpiredPresences(nowMs);
  getPresenceMap().set(session.discordId, record);

  return jsonResponse({
    ok: true,
    active: true,
    presence: record,
  });
}

async function handleDeletePresence(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return jsonResponse({ ok: false, error: "Origine non autorisée" }, 403);
  }
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ ok: false, error: "Non authentifié" }, 401);
  }
  clearDiscordPresenceForUser(session.discordId);
  return jsonResponse({ ok: true, active: false, presence: null });
}

async function handleCreateToken(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return jsonResponse({ ok: false, error: "Origine non autorisée" }, 403);
  }
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ ok: false, error: "Connexion Discord requise" }, 401);
  }
  const token = createDiscordPresenceSyncToken(session.discordId);
  const url = new URL(request.url);
  return jsonResponse({
    ok: true,
    token,
    origin: url.origin,
    clientIdConfigured: Boolean(process.env["DISCORD_CLIENT_ID"]?.trim()),
  });
}

function handleGetCompanionScript(request: Request): Response {
  const url = new URL(request.url);
  const clientId = (process.env["DISCORD_CLIENT_ID"] ?? "").trim();
  const script = buildCompanionBridgeScript({
    origin: url.origin,
    clientId,
  });
  return new Response(script, {
    status: 200,
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Content-Disposition": 'attachment; filename="nocturia-discord-rpc.mjs"',
      "Cache-Control": "no-store",
    },
  });
}

export async function handleDiscordPresenceRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/api/discord/presence") {
    if (request.method === "GET") return handleGetPresence(request);
    if (request.method === "POST") return handlePostPresence(request);
    if (request.method === "DELETE") return handleDeletePresence(request);
    return jsonResponse({ ok: false, error: "Méthode non autorisée" }, 405);
  }

  if (path === "/api/discord/presence/token") {
    if (request.method === "POST") return handleCreateToken(request);
    return jsonResponse({ ok: false, error: "Méthode non autorisée" }, 405);
  }

  if (path === "/api/discord/presence/companion.mjs") {
    if (request.method === "GET") return handleGetCompanionScript(request);
    return jsonResponse({ ok: false, error: "Méthode non autorisée" }, 405);
  }

  return null;
}
