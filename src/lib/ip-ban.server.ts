import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { OWNER_DISCORD_ID } from "./admin-features";
import { loadPersistedBanShieldBlob, savePersistedBanShieldBlob } from "./admin-config.server";
import { getSessionFromRequest, parseCookies } from "./auth.server";
import {
  createEmptyBanShieldState,
  evaluateBanShieldMatch,
  extractClientIpFromHeaders,
  hydrateBanShieldState,
  isBanShieldRecordActive,
  normalizeFingerprintHash,
  normalizeIpAddress,
  recordUserNetworkObservation,
  removeBanShieldRecords,
  upsertBanShieldRecord,
  type BanEvasionReason,
  type BanShieldRecord,
  type BanShieldStoreState,
} from "./ip-ban";
import { isTimedSuspensionExpired, parseTimedSuspension } from "./moderation-bot";
import { logSiteActivity } from "./site-logger.server";
import { getOptionalSupabaseServer } from "./supabase.server";

const BAN_COOKIE_NAME = "nocturia_shield";
const DEFAULT_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 365; // 1 an pour bans permanents
const IS_PROD = process.env["NODE_ENV"] === "production";
const RUNTIME_EPHEMERAL_SECRET = randomBytes(32).toString("hex");

function getSigningSecret(): string {
  const configured = (process.env["SESSION_SECRET"] ?? "").trim();
  return configured || RUNTIME_EPHEMERAL_SECRET;
}

const SHIELD_REFRESH_TTL_MS = 2000;
let store: BanShieldStoreState = createEmptyBanShieldState();
let hydrated = false;
let lastHydratedAtMs = 0;
let storageMode: "supabase" | "memory" = "memory";

export function resetBanShieldStateForTests(): void {
  store = createEmptyBanShieldState();
  hydrated = false;
  lastHydratedAtMs = 0;
  storageMode = "memory";
}

async function ensureHydrated(options?: { force?: boolean }): Promise<void> {
  const nowMs = Date.now();
  if (!options?.force && hydrated && nowMs - lastHydratedAtMs < SHIELD_REFRESH_TTL_MS) {
    return;
  }
  const { blob, storage } = await loadPersistedBanShieldBlob(
    options?.force !== undefined ? { force: options.force } : undefined,
  );
  storageMode = storage;
  if (blob) {
    store = hydrateBanShieldState(blob);
  } else if (storage === "supabase") {
    store = createEmptyBanShieldState();
  }
  hydrated = true;
  lastHydratedAtMs = Date.now();
}

async function persistStore(actorName = "Bouclier IP Nocturia"): Promise<void> {
  const status = await savePersistedBanShieldBlob(
    {
      records: store.records,
      userNetworks: store.userNetworks,
    },
    actorName,
  );
  storageMode = status.persisted ? "supabase" : "memory";
}

export function getRequestClientIp(request: Request): string | null {
  const fromHeaders = extractClientIpFromHeaders(request.headers);
  if (fromHeaders) return fromHeaders;
  try {
    const hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
      return "127.0.0.1";
    }
  } catch {
    // Ignore malformed URL
  }
  return null;
}

export function getRequestFingerprint(request: Request, explicitFp?: unknown): string | null {
  const fromBody = normalizeFingerprintHash(explicitFp);
  if (fromBody) return fromBody;
  const fromHeader = normalizeFingerprintHash(request.headers.get("x-nocturia-fp"));
  if (fromHeader) return fromHeader;
  try {
    const url = new URL(request.url);
    return normalizeFingerprintHash(url.searchParams.get("_nfp"));
  } catch {
    return null;
  }
}

function signBanCookieToken(record: BanShieldRecord): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = record.expiresAt
    ? Math.max(nowSec + 60, Math.floor(Date.parse(record.expiresAt) / 1000))
    : nowSec + DEFAULT_COOKIE_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ rid: record.id, exp: expSec }), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyBanCookieToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;
  const expectedSig = createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
  try {
    const sigBuf = Buffer.from(sig, "base64url");
    const expectedBuf = Buffer.from(expectedSig, "base64url");
    if (sigBuf.length === 0 || sigBuf.length !== expectedBuf.length) return null;
    if (!timingSafeEqual(sigBuf, expectedBuf)) return null;
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      rid?: unknown;
      exp?: unknown;
    };
    if (typeof parsed.rid !== "string" || !parsed.rid) return null;
    if (typeof parsed.exp === "number" && Date.now() / 1000 > parsed.exp) return null;
    return parsed.rid;
  } catch {
    return null;
  }
}

export function serializeBanShieldCookie(record: BanShieldRecord): string {
  const token = signBanCookieToken(record);
  const maxAge = record.expiresAt
    ? Math.max(60, Math.floor((Date.parse(record.expiresAt) - Date.now()) / 1000))
    : DEFAULT_COOKIE_TTL_SECONDS;
  const parts = [
    `${BAN_COOKIE_NAME}=${token}`,
    `Max-Age=${maxAge}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (IS_PROD) parts.push("Secure");
  return parts.join("; ");
}

export function serializeClearBanShieldCookie(): string {
  const parts = [`${BAN_COOKIE_NAME}=`, "Max-Age=0", "Path=/", "HttpOnly", "SameSite=Lax"];
  if (IS_PROD) parts.push("Secure");
  return parts.join("; ");
}

export async function observeUserNetwork(
  request: Request,
  discordId: string | null | undefined,
  explicitFp?: unknown,
): Promise<void> {
  if (!discordId || discordId === OWNER_DISCORD_ID || !/^\d{5,30}$/.test(discordId)) return;
  await ensureHydrated();
  const ip = getRequestClientIp(request);
  const fp = getRequestFingerprint(request, explicitFp);
  if (!ip && !fp) return;

  const prevNet = store.userNetworks[discordId];
  const ipKnown = !ip || Boolean(prevNet?.ips.includes(ip));
  const fpKnown = !fp || Boolean(prevNet?.fingerprints.includes(fp));

  const nextState = recordUserNetworkObservation(store, {
    discordId,
    ip,
    fingerprint: fp,
  });
  store = nextState;

  if (!ipKnown || !fpKnown) {
    await persistStore("Observation réseau");
  }
}

export async function registerBanShield(params: {
  discordId?: string | null;
  username?: string | null;
  ips?: Array<string | null | undefined>;
  fingerprints?: Array<string | null | undefined>;
  reason: string;
  bannedBy: string;
  startedAt?: string;
  expiresAt?: string | null;
  durationLabel?: string | null;
  request?: Request;
  explicitFp?: unknown;
}): Promise<{ record: BanShieldRecord | null; cookieHeader: string | null }> {
  await ensureHydrated({ force: true });
  if (params.discordId === OWNER_DISCORD_ID) {
    return { record: null, cookieHeader: null };
  }

  const reqIp = params.request ? getRequestClientIp(params.request) : null;
  const reqFp = params.request
    ? getRequestFingerprint(params.request, params.explicitFp)
    : normalizeFingerprintHash(params.explicitFp);

  const result = upsertBanShieldRecord(store, {
    discordId: params.discordId ?? null,
    username: params.username ?? null,
    ips: [...(params.ips ?? []), reqIp],
    fingerprints: [...(params.fingerprints ?? []), reqFp],
    reason: params.reason,
    bannedBy: params.bannedBy,
    ...(params.startedAt !== undefined ? { startedAt: params.startedAt } : {}),
    expiresAt: params.expiresAt ?? null,
    durationLabel: params.durationLabel ?? null,
  });

  store = result.state;
  if (!result.record) {
    return { record: null, cookieHeader: null };
  }

  await persistStore(params.bannedBy);
  logSiteActivity({
    category: "security",
    level: "warning",
    eventType: "security:ip_ban_created",
    userId: result.record.discordId ?? null,
    username: result.record.username ?? null,
    details: `Bouclier IP/Empreinte activé (${result.record.ips.length} IP, ${result.record.fingerprints.length} empreinte(s)) — ${result.record.reason}`,
    metadata: {
      banId: result.record.id,
      ipCount: result.record.ips.length,
      fpCount: result.record.fingerprints.length,
      expiresAt: result.record.expiresAt,
    },
  });

  return {
    record: result.record,
    cookieHeader: serializeBanShieldCookie(result.record),
  };
}

export async function liftBanShield(
  criteria: {
    recordId?: string | null;
    discordId?: string | null;
    ip?: string | null;
    ips?: Array<string | null | undefined>;
    fingerprints?: Array<string | null | undefined>;
  },
  actorName = "Administration",
): Promise<{
  removedCount: number;
  removedRecords: BanShieldRecord[];
  clearCookieHeader: string;
}> {
  await ensureHydrated({ force: true });
  const res = removeBanShieldRecords(store, criteria);
  store = res.state;
  if (res.removedCount > 0) {
    await persistStore(actorName);
    logSiteActivity({
      category: "security",
      level: "info",
      eventType: "security:ip_ban_lifted",
      userId: criteria.discordId ?? null,
      details: `Bouclier IP/Empreinte levé (${res.removedCount} règle(s) supprimée(s)) par ${actorName}`,
      metadata: {
        recordId: criteria.recordId ?? null,
        ip: normalizeIpAddress(criteria.ip),
      },
    });
  }
  return {
    removedCount: res.removedCount,
    removedRecords: res.removedRecords,
    clearCookieHeader: serializeClearBanShieldCookie(),
  };
}

export interface RequestShieldCheckResult {
  banned: boolean;
  record: BanShieldRecord | null;
  evasionDetected: boolean;
  evasionReasons: BanEvasionReason[];
  setCookieHeader: string | null;
}

export async function inspectRequestBanShield(
  request: Request,
  options: {
    discordId?: string | null;
    isOwnerOrFounder?: boolean;
    explicitFingerprint?: unknown;
  } = {},
): Promise<RequestShieldCheckResult> {
  await ensureHydrated();

  if (options.isOwnerOrFounder || options.discordId === OWNER_DISCORD_ID) {
    return {
      banned: false,
      record: null,
      evasionDetected: false,
      evasionReasons: [],
      setCookieHeader: null,
    };
  }

  const ip = getRequestClientIp(request);
  const fp = getRequestFingerprint(request, options.explicitFingerprint);
  const cookies = parseCookies(request.headers.get("cookie"));
  const hasShieldCookie = Boolean(cookies[BAN_COOKIE_NAME]);
  const banRecordId = verifyBanCookieToken(cookies[BAN_COOKIE_NAME]);

  let evalRes = evaluateBanShieldMatch(store, {
    ip,
    fingerprint: fp,
    discordId: options.discordId ?? null,
    banRecordId,
    isOwnerOrFounder: Boolean(options.isOwnerOrFounder),
  });

  // Vérification autoritaire en base Supabase : si le compte associé a été réactivé
  // (ou si sa suspension temporaire a expiré), purger immédiatement la règle devenue obsolète.
  const supabase = getOptionalSupabaseServer();
  if (supabase && evalRes.matched && evalRes.record?.discordId) {
    const linkedDiscordId = evalRes.record.discordId;
    const { data: dbUser, error: dbErr } = await supabase
      .from("users")
      .select("is_banned, ban_reason, role")
      .eq("discord_id", linkedDiscordId)
      .maybeSingle();

    if (!dbErr && dbUser) {
      const expiredInDb = Boolean(dbUser.is_banned) && isTimedSuspensionExpired(dbUser.ban_reason);
      if (expiredInDb) {
        const nowIso = new Date().toISOString();
        await supabase
          .from("users")
          .update({
            is_banned: false,
            ban_reason: null,
            banned_at: null,
            banned_by: null,
            force_logout_at: null,
            updated_at: nowIso,
          })
          .eq("discord_id", linkedDiscordId);
      }

      if (!dbUser.is_banned || dbUser.role === "founder" || expiredInDb) {
        const purged = removeBanShieldRecords(store, {
          recordId: evalRes.record.id,
          discordId: linkedDiscordId,
        });
        if (purged.removedCount > 0) {
          store = purged.state;
          await persistStore("Synchronisation levée suspension");
        }
        evalRes = evaluateBanShieldMatch(store, {
          ip,
          fingerprint: fp,
          discordId: options.discordId ?? null,
          banRecordId: null,
          isOwnerOrFounder: Boolean(options.isOwnerOrFounder),
        });
      }
    }
  }

  if (evalRes.state !== store) {
    store = evalRes.state;
    await persistStore("Bouclier anti-contournement");
  }

  if (!evalRes.matched || !evalRes.record) {
    return {
      banned: false,
      record: null,
      evasionDetected: false,
      evasionReasons: [],
      setCookieHeader: hasShieldCookie ? serializeClearBanShieldCookie() : null,
    };
  }

  if (evalRes.evasionDetected) {
    logSiteActivity({
      category: "security",
      level: "error",
      eventType: "security:ban_evasion_blocked",
      userId: options.discordId ?? evalRes.record.discordId ?? null,
      username: evalRes.record.username ?? null,
      path: new URL(request.url).pathname,
      method: request.method,
      statusCode: 403,
      details: `Tentative de contournement bloquée (${evalRes.evasionReasons.join(", ")}) — nouvelle IP/session rattachée au bannissement`,
      metadata: {
        banId: evalRes.record.id,
        evasionCount: evalRes.record.evasionCount,
        reasons: evalRes.evasionReasons,
        totalBlockedIps: evalRes.record.ips.length,
      },
    });
  }

  return {
    banned: true,
    record: evalRes.record,
    evasionDetected: evalRes.evasionDetected,
    evasionReasons: evalRes.evasionReasons,
    setCookieHeader: serializeBanShieldCookie(evalRes.record),
  };
}

export async function listBanShieldRecords(): Promise<{
  records: BanShieldRecord[];
  trackedUsersCount: number;
  storage: "supabase" | "memory";
}> {
  await ensureHydrated({ force: true });
  const active = store.records.filter((r) => isBanShieldRecordActive(r));
  if (active.length !== store.records.length) {
    store = { ...store, records: active };
    await persistStore("Nettoyage expirations");
  }
  return {
    records: active,
    trackedUsersCount: Object.keys(store.userNetworks).length,
    storage: storageMode,
  };
}

async function resolveCallerBanContext(request: Request): Promise<{
  discordId: string | null;
  username: string | null;
  isFounder: boolean;
  dbBannedRecord: {
    reason: string;
    bannedAt: string | null;
    expiresAt: string | null;
    durationLabel: string | null;
  } | null;
}> {
  const session = getSessionFromRequest(request);
  if (!session) {
    return { discordId: null, username: null, isFounder: false, dbBannedRecord: null };
  }
  if (session.discordId === OWNER_DISCORD_ID) {
    return {
      discordId: session.discordId,
      username: session.globalName ?? session.username,
      isFounder: true,
      dbBannedRecord: null,
    };
  }
  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    return {
      discordId: session.discordId,
      username: session.globalName ?? session.username,
      isFounder: false,
      dbBannedRecord: null,
    };
  }
  const { data: dbUser } = await supabase
    .from("users")
    .select("username, role, is_banned, ban_reason, banned_at")
    .eq("discord_id", session.discordId)
    .maybeSingle();

  const isFounder = dbUser?.role === "founder";
  if (dbUser?.is_banned && !isFounder && !isTimedSuspensionExpired(dbUser.ban_reason)) {
    const parsed = parseTimedSuspension(dbUser.ban_reason);
    return {
      discordId: session.discordId,
      username: dbUser.username ?? session.username,
      isFounder: false,
      dbBannedRecord: {
        reason: parsed.cleanReason || "Votre compte a été suspendu.",
        bannedAt: dbUser.banned_at ?? null,
        expiresAt: parsed.expiresAt,
        durationLabel: parsed.durationLabel,
      },
    };
  }

  return {
    discordId: session.discordId,
    username: dbUser?.username ?? session.globalName ?? session.username,
    isFounder,
    dbBannedRecord: null,
  };
}

export async function handleSecurityRoutes(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/security/shield") return null;

  if (request.method !== "GET" && request.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Méthode non autorisée" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let explicitFingerprint: unknown = undefined;
  if (request.method === "POST") {
    try {
      const body = (await request.json()) as { fingerprint?: unknown };
      explicitFingerprint = body?.fingerprint;
    } catch {
      // Optional JSON body
    }
  }

  const caller = await resolveCallerBanContext(request);
  if (caller.isFounder) {
    return new Response(
      JSON.stringify({ ok: true, banned: false, evasionDetected: false, bypass: "founder" }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  // If the account is already marked banned in DB, make sure IP & fingerprint are registered immediately
  if (caller.dbBannedRecord && caller.discordId) {
    await registerBanShield({
      discordId: caller.discordId,
      username: caller.username,
      reason: caller.dbBannedRecord.reason,
      bannedBy: "Modération Nocturia",
      ...(caller.dbBannedRecord.bannedAt ? { startedAt: caller.dbBannedRecord.bannedAt } : {}),
      expiresAt: caller.dbBannedRecord.expiresAt,
      durationLabel: caller.dbBannedRecord.durationLabel,
      request,
      explicitFp: explicitFingerprint,
    });
  }

  const shieldResult = await inspectRequestBanShield(request, {
    discordId: caller.discordId,
    isOwnerOrFounder: caller.isFounder,
    explicitFingerprint,
  });

  if (shieldResult.banned && shieldResult.record) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };
    if (shieldResult.setCookieHeader) {
      headers["Set-Cookie"] = shieldResult.setCookieHeader;
    }
    return new Response(
      JSON.stringify({
        ok: true,
        banned: true,
        reason: shieldResult.record.reason,
        startedAt: shieldResult.record.startedAt,
        expiresAt: shieldResult.record.expiresAt,
        durationLabel: shieldResult.record.durationLabel,
        evasionDetected: shieldResult.evasionDetected,
        evasionCount: shieldResult.record.evasionCount,
      }),
      { status: 200, headers },
    );
  }

  // Not banned — observe authenticated user network for future IP/fingerprint ban accuracy
  if (caller.discordId) {
    await observeUserNetwork(request, caller.discordId, explicitFingerprint);
  }

  const clearHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
  const reqCookies = parseCookies(request.headers.get("cookie"));
  if (reqCookies[BAN_COOKIE_NAME]) {
    clearHeaders["Set-Cookie"] = serializeClearBanShieldCookie();
  }

  return new Response(
    JSON.stringify({
      ok: true,
      banned: false,
      evasionDetected: false,
    }),
    {
      status: 200,
      headers: clearHeaders,
    },
  );
}
