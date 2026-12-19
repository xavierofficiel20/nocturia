/* ============================================================================
  Routes API Discord Rich Presence — 100 % CÔTÉ SERVEUR (Discord Social SDK)
  - GET    /api/discord/presence : Lit la présence active de l'utilisateur connecté
  - POST   /api/discord/presence : Met à jour la présence et l'envoie directement
                                   sur le profil Discord via Headless Sessions
  - DELETE /api/discord/presence : Efface immédiatement la présence sur Discord
============================================================================ */

import {
  createDiscordOAuthTokenCookie,
  getDiscordOAuthTokensFromRequest,
  getSessionFromRequest,
  hasDiscordPresenceScope,
} from "./auth.server";
import {
  deleteDiscordHeadlessPresence,
  getRememberedDiscordOAuthToken,
  pushDiscordHeadlessPresence,
} from "./discord-headless.server";
import {
  buildDiscordRichPresenceActivity,
  isPresenceExpired,
  sanitizePresenceHttpUrl,
  sanitizePresenceText,
  type DiscordPlaybackState,
  type StoredDiscordPresence,
} from "./discord-presence";

const MAX_STORED_PRESENCES = 2_000;

const globalPresenceStore = globalThis as typeof globalThis & {
  __nocturiaDiscordPresences?: Map<string, StoredDiscordPresence>;
};

function getPresenceMap(): Map<string, StoredDiscordPresence> {
  if (!globalPresenceStore.__nocturiaDiscordPresences) {
    globalPresenceStore.__nocturiaDiscordPresences = new Map();
  }
  return globalPresenceStore.__nocturiaDiscordPresences;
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

export async function clearDiscordPresenceForUser(
  discordId: string,
  request?: Request,
  fetchImpl?: typeof fetch,
): Promise<{ setCookie?: string }> {
  getPresenceMap().delete(discordId);
  const tokenRecord = request ? getDiscordOAuthTokensFromRequest(request, discordId) : null;
  const result = await deleteDiscordHeadlessPresence({
    discordId,
    tokenRecord,
    ...(fetchImpl ? { fetchImpl } : {}),
  });
  if (result.updatedTokenRecord && request) {
    return { setCookie: createDiscordOAuthTokenCookie(result.updatedTokenRecord, request) };
  }
  return {};
}

async function handleGetPresence(request: Request): Promise<Response> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ ok: false, error: "Non authentifié" }, 401);
  }

  const presence = getActiveDiscordPresenceForUser(session.discordId);
  const tokenRecord =
    getDiscordOAuthTokensFromRequest(request, session.discordId) ??
    getRememberedDiscordOAuthToken(session.discordId);

  return jsonResponse({
    ok: true,
    active: Boolean(presence),
    presence,
    discordSync: {
      authorized: hasDiscordPresenceScope(tokenRecord?.scope),
      mode: "server_headless",
    },
  });
}

async function handlePostPresence(
  request: Request,
  options?: { fetchImpl?: typeof fetch; applicationId?: string },
): Promise<Response> {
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
    const cleared = await clearDiscordPresenceForUser(
      session.discordId,
      request,
      options?.fetchImpl,
    );
    return jsonResponse(
      { ok: true, active: false, presence: null, discordSync: { synced: true, reason: "ok" } },
      200,
      cleared.setCookie ? { "Set-Cookie": cleared.setCookie } : {},
    );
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

  // Envoi direct côté serveur vers le profil Discord (API Headless Sessions)
  const tokenRecord = getDiscordOAuthTokensFromRequest(request, session.discordId);
  const syncResult = await pushDiscordHeadlessPresence({
    discordId: session.discordId,
    activity,
    tokenRecord,
    applicationId: options?.applicationId,
    ...(options?.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
  });

  const extraHeaders: Record<string, string> = {};
  if (syncResult.updatedTokenRecord) {
    extraHeaders["Set-Cookie"] = createDiscordOAuthTokenCookie(
      syncResult.updatedTokenRecord,
      request,
    );
  }

  return jsonResponse(
    {
      ok: true,
      active: true,
      presence: record,
      discordSync: {
        synced: syncResult.synced,
        reason: syncResult.reason,
        ...(syncResult.status ? { status: syncResult.status } : {}),
      },
    },
    200,
    extraHeaders,
  );
}

async function handleDeletePresence(
  request: Request,
  options?: { fetchImpl?: typeof fetch },
): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return jsonResponse({ ok: false, error: "Origine non autorisée" }, 403);
  }
  const session = getSessionFromRequest(request);
  if (!session) {
    return jsonResponse({ ok: false, error: "Non authentifié" }, 401);
  }
  const cleared = await clearDiscordPresenceForUser(session.discordId, request, options?.fetchImpl);
  return jsonResponse(
    { ok: true, active: false, presence: null, discordSync: { synced: true, reason: "ok" } },
    200,
    cleared.setCookie ? { "Set-Cookie": cleared.setCookie } : {},
  );
}

export async function handleDiscordPresenceRoutes(
  request: Request,
  options?: { fetchImpl?: typeof fetch; applicationId?: string },
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/api/discord/presence") {
    if (request.method === "GET") return handleGetPresence(request);
    if (request.method === "POST") return handlePostPresence(request, options);
    if (request.method === "DELETE") return handleDeletePresence(request, options);
    return jsonResponse({ ok: false, error: "Méthode non autorisée" }, 405);
  }

  return null;
}
