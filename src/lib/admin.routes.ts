import { getSessionFromRequest } from "./auth.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { buildDiscordAvatarUrl } from "./discord-avatar";

export const OWNER_DISCORD_ID = "1409981197043372164";
export type AdminRole = "user" | "staff" | "founder";

const NO_STORE_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: NO_STORE_HEADERS });
}

function forbidden(message = "Forbidden"): Response {
  return json({ ok: false, error: "403 Forbidden", message }, 403);
}

export function resolveEffectiveRole(discordId: string, dbRole?: string | null): AdminRole {
  if (discordId === OWNER_DISCORD_ID) return "founder";
  if (dbRole === "founder" || dbRole === "staff") return dbRole;
  return "user";
}

export function getDiscordAccountCreatedAt(discordId: string): string | null {
  try {
    const ms = Number((BigInt(discordId) >> 22n) + 1420070400000n);
    return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
  } catch {
    return null;
  }
}

async function getCaller() {
  return null;
}

async function requireCaller(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) return { session: null, role: "user" as AdminRole, dbUser: null };
  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    return {
      session,
      dbUser: null,
      role: resolveEffectiveRole(session.discordId, null),
    };
  }
  const { data: dbUser, error } = await supabase
    .from("users")
    .select("discord_id, username, avatar, role, is_banned")
    .eq("discord_id", session.discordId)
    .maybeSingle();
  if (error) throw new Error(`RBAC lookup failed: ${error.message}`);
  return {
    session,
    dbUser,
    role: resolveEffectiveRole(session.discordId, dbUser?.role),
  };
}

async function requireAdmin(request: Request) {
  const caller = await requireCaller(request);
  if (!caller.session) return { caller, response: forbidden("Authentification requise") };
  if (caller.role !== "founder" && caller.role !== "staff") {
    return { caller, response: forbidden("Accès administrateur requis") };
  }
  return { caller, response: null };
}

// Historique en mémoire des sondes : sert au mini-graphique de latence du dashboard.
type HealthSample = { at: number; latency: number; ok: boolean };
const HEALTH_HISTORY: Record<string, HealthSample[]> = {};
const HEALTH_MAX_SAMPLES = 40;
const SERVER_STARTED_AT = Date.now();

function recordSamples(services: Array<{ key: string; latency: number; ok: boolean }>) {
  const at = Date.now();
  for (const service of services) {
    const bucket = HEALTH_HISTORY[service.key] ?? (HEALTH_HISTORY[service.key] = []);
    bucket.push({ at, latency: service.latency, ok: service.ok });
    if (bucket.length > HEALTH_MAX_SAMPLES) bucket.splice(0, bucket.length - HEALTH_MAX_SAMPLES);
  }
}

function summarizeService(key: string) {
  const samples = HEALTH_HISTORY[key] ?? [];
  if (!samples.length) return { samples: 0, avg: 0, min: 0, max: 0, uptime: 0 };
  const healthy = samples.filter((sample) => sample.ok);
  const latencies = (healthy.length ? healthy : samples).map((sample) => sample.latency);
  return {
    samples: samples.length,
    avg: Math.round(latencies.reduce((total, value) => total + value, 0) / latencies.length),
    min: Math.min(...latencies),
    max: Math.max(...latencies),
    uptime: Math.round((healthy.length / samples.length) * 100),
  };
}

// Sonde de santé : vérifie chaque service externe utilisé par le site et mesure sa latence réelle.
async function ping(url: string, init?: RequestInit, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return {
      ok: response.ok,
      status: response.status,
      latency: Math.round(performance.now() - started),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      latency: Math.round(performance.now() - started),
    };
  } finally {
    clearTimeout(timer);
  }
}

// Mesure la base PostgreSQL (Supabase) : ce n'est pas une API du site, mais on surveille sa réponse.
async function measureDatabase() {
  const url = process.env["VITE_SUPABASE_URL"] ?? process.env["SUPABASE_URL"] ?? "";
  const anonKey = process.env["VITE_SUPABASE_ANON_KEY"] ?? "";
  if (!url || !anonKey) {
    return { ok: false, status: 0, latency: 0, configured: false };
  }
  const result = await ping(
    `${url}/rest/v1/profiles?select=id&limit=1`,
    { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } },
    5000,
  );
  recordSamples([{ key: "database", latency: result.latency, ok: result.ok }]);
  return { ...result, configured: true };
}

async function handleHealth(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  // Seuls les vrais services HTTP sont sondés ici. La base de données est mesurée à part.
  const [anilist, discord, heiwa] = await Promise.all([
    ping("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "{ Media(id:1){ id } }" }),
    }),
    ping("https://discord.com/api/v10/gateway"),
    ping("https://heiwastream.fr/", undefined, 6000).then((result) => ({
      ...result,
      // Le lecteur embarque des iframes : une réponse HTTP (même 404/403) prouve que le domaine répond.
      ok: result.status > 0,
    })),
  ]);

  const services = [
    { key: "anilist", name: "AniList — catalogue et fiches", ...anilist },
    { key: "discord", name: "Discord — connexion OAuth", ...discord },
    { key: "heiwa", name: "HeiwaStream — lecteur vidéo", ...heiwa },
  ];

  recordSamples(services);

  return json({
    ok: true,
    checkedAt: new Date().toISOString(),
    services: services.map((service) => ({
      ...service,
      stats: summarizeService(service.key),
      history: (HEALTH_HISTORY[service.key] ?? []).map((sample) => sample.latency),
    })),
    // Supabase est une base de données PostgreSQL, pas une API publique : on mesure sa réponse à part.
    database: {
      name: "Supabase — PostgreSQL",
      ...(await measureDatabase()),
      stats: summarizeService("database"),
      history: (HEALTH_HISTORY["database"] ?? []).map((sample) => sample.latency),
    },
    allUp: services.every((service) => service.ok),
    server: {
      uptimeSeconds: Math.round((Date.now() - SERVER_STARTED_AT) / 1000),
      node: process.version,
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      region: process.env["VERCEL_REGION"] ?? process.env["FLY_REGION"] ?? "local",
    },
  });
}

// Compteurs globaux du site pour les cartes du dashboard.
async function handleStats(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const client = supabase;
  const countOf = async (
    table: string,
    apply?: (query: ReturnType<ReturnType<typeof client.from>["select"]>) => unknown,
  ) => {
    let query = client.from(table).select("*", { count: "exact", head: true });
    if (apply) query = apply(query) as typeof query;
    const { count, error } = await query;
    return error ? null : (count ?? 0);
  };

  const [users, banned, active24h, new7d, staff, profiles, history, list] = await Promise.all([
    countOf("users"),
    countOf("users", (query) => query.eq("is_banned", true)),
    countOf("users", (query) => query.gte("last_login_at", since24h)),
    countOf("users", (query) => query.gte("created_at", since7d)),
    countOf("users", (query) => query.in("role", ["staff", "founder"])),
    countOf("profiles"),
    countOf("watch_history"),
    countOf("watch_list"),
  ]);

  return json({
    ok: true,
    counts: {
      users: users ?? 0,
      banned: banned ?? 0,
      active24h: active24h ?? 0,
      new7d: new7d ?? 0,
      staff: staff ?? 0,
      profiles: profiles ?? 0,
      history: history ?? 0,
      list: list ?? 0,
    },
    degraded: [users, profiles, history, list].some((value) => value === null),
    server: {
      uptimeSeconds: Math.round((Date.now() - SERVER_STARTED_AT) / 1000),
      node: process.version,
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    },
  });
}

const DEFAULT_SITE_STATUS = {
  ok: true,
  isLocked: false,
  reasonType: "maintenance",
  reasonTitle: "Site en maintenance",
  reasonMessage: "Nocturia est temporairement indisponible.",
  updatedAt: null,
};

async function handleSiteStatus(request: Request) {
  if (request.method === "GET") {
    const supabase = getOptionalSupabaseServer();
    if (!supabase) return json(DEFAULT_SITE_STATUS);
    try {
      const { data, error } = await supabase
        .from("site_status")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (error) {
        console.error("[Admin Routes] Erreur lecture site_status:", error.message);
        return json(DEFAULT_SITE_STATUS);
      }
      return json({
        ok: true,
        isLocked: Boolean(data?.is_locked),
        reasonType: data?.reason_type ?? "maintenance",
        reasonTitle: data?.reason_title ?? "Site en maintenance",
        reasonMessage: data?.reason_message ?? "Nocturia est temporairement indisponible.",
        updatedAt: data?.updated_at ?? null,
      });
    } catch (error) {
      console.error("[Admin Routes] Erreur inattendue site_status:", error);
      return json(DEFAULT_SITE_STATUS);
    }
  }
  return json({ ok: false, error: "Méthode non autorisée" }, 405);
}

async function handleUsers(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);
  const { data: users, error } = await supabase
    .from("users")
    .select(
      "discord_id, username, avatar, role, created_at, last_login_at, is_banned, ban_reason, banned_at",
    )
    .order("last_login_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) return json({ ok: false, error: error.message, code: error.code }, 500);

  const list = await Promise.all(
    (users ?? []).map(async (user) => {
      const { data: profileRows, count: profilesCount } = await supabase
        .from("profiles")
        .select("id", { count: "exact" })
        .eq("user_id", user.discord_id);
      const accountProfileIds = (profileRows ?? []).map((profile) => profile.id);
      let historyCount = 0;
      let watchListCount = 0;
      if (accountProfileIds.length) {
        const [{ count: historyTotal }, { count: listTotal }] = await Promise.all([
          supabase
            .from("watch_history")
            .select("id", { count: "exact", head: true })
            .in("profile_id", accountProfileIds),
          supabase
            .from("watch_list")
            .select("id", { count: "exact", head: true })
            .in("profile_id", accountProfileIds),
        ]);
        historyCount = historyTotal ?? 0;
        watchListCount = listTotal ?? 0;
      }
      let lastWatched: unknown = null;
      const { data: profileIds } = await supabase
        .from("profiles")
        .select("id, name")
        .eq("user_id", user.discord_id);
      if (profileIds?.length) {
        const { data: history } = await supabase
          .from("watch_history")
          .select("*")
          .in(
            "profile_id",
            profileIds.map((profile) => profile.id),
          )
          .order("updated_at", { ascending: false })
          .limit(1);
        if (history?.[0]) {
          const profile = profileIds.find((item) => item.id === history[0].profile_id);
          lastWatched = {
            ...history[0],
            profileName: profile?.name ?? null,
          };
        }
      }
      const role = resolveEffectiveRole(user.discord_id, user.role);
      const result: Record<string, unknown> = {
        discordId: user.discord_id,
        username: user.username,
        avatar: buildDiscordAvatarUrl(user.discord_id, user.avatar, 128),
        role,
        isOwner: user.discord_id === OWNER_DISCORD_ID,
        discordCreatedAt: getDiscordAccountCreatedAt(user.discord_id),
        createdAt: user.created_at,
        lastLoginAt: user.last_login_at,
        isBanned: Boolean(user.is_banned),
        banReason: user.ban_reason,
        bannedAt: user.banned_at,
        profilesCount: profilesCount ?? 0,
        historyCount: historyCount ?? 0,
        watchListCount: watchListCount ?? 0,
        lastWatched,
      };
      return result;
    }),
  );
  return json({ ok: true, users: list });
}

async function handleUserDetails(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  const discordId = new URL(request.url).searchParams.get("discordId");
  if (!discordId) return json({ ok: false, error: "discordId requis" }, 400);
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);
  const { data: user, error } = await supabase
    .from("users")
    .select(
      "discord_id, username, avatar, role, created_at, last_login_at, is_banned, ban_reason, banned_at",
    )
    .eq("discord_id", discordId)
    .maybeSingle();
  if (error) return json({ ok: false, error: error.message }, 500);
  if (!user) return json({ ok: false, error: "Compte introuvable" }, 404);

  const [{ data: profiles }, { data: settings }, { data: watchHistory }, { data: watchList }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("user_id", discordId)
        .order("created_at", { ascending: true }),
      supabase
        .from("user_settings")
        .select("theme, preferred_language, autoplay")
        .eq("user_id", discordId)
        .maybeSingle(),
      supabase
        .from("watch_history")
        .select("*")
        .in(
          "profile_id",
          (await supabase.from("profiles").select("id").eq("user_id", discordId)).data?.map(
            (p) => p.id,
          ) ?? [],
        )
        .order("updated_at", { ascending: false }),
      supabase
        .from("watch_list")
        .select("*")
        .in(
          "profile_id",
          (await supabase.from("profiles").select("id").eq("user_id", discordId)).data?.map(
            (p) => p.id,
          ) ?? [],
        )
        .order("updated_at", { ascending: false }),
    ]);
  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const normalizeHistory = (watchHistory ?? []).map((item) => ({
    ...item,
    profileName: profileMap.get(item.profile_id)?.name ?? null,
  }));
  const normalizeList = (watchList ?? []).map((item) => ({
    ...item,
    profileName: profileMap.get(item.profile_id)?.name ?? null,
  }));
  const normalizedUser: Record<string, unknown> = {
    discordId: user.discord_id,
    username: user.username,
    avatar: buildDiscordAvatarUrl(user.discord_id, user.avatar, 128),
    role: resolveEffectiveRole(user.discord_id, user.role),
    isOwner: user.discord_id === OWNER_DISCORD_ID,
    discordCreatedAt: getDiscordAccountCreatedAt(user.discord_id),
    createdAt: user.created_at,
    lastLoginAt: user.last_login_at,
    isBanned: Boolean(user.is_banned),
    banReason: user.ban_reason,
    bannedAt: user.banned_at,
  };
  return json({
    ok: true,
    user: normalizedUser,
    profiles: profiles ?? [],
    watchHistory: normalizeHistory,
    watchList: normalizeList,
    lastWatched: normalizeHistory[0] ?? null,
    settings: settings ?? null,
  });
}

async function handleSetRole(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") return forbidden("Seul le Fondateur peut modifier les rôles");
  let body: { discordId?: string; role?: AdminRole };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body.discordId || !body.role || !["founder", "staff", "user"].includes(body.role)) {
    return json({ ok: false, error: "Payload invalide" }, 400);
  }
  if (body.discordId === OWNER_DISCORD_ID) {
    return json({ ok: false, error: "Impossible de modifier le Fondateur principal" }, 403);
  }
  if (body.discordId === caller.session?.discordId) {
    return json({ ok: false, error: "Impossible de modifier votre propre rôle" }, 400);
  }
  if (body.role === "founder" && caller.session?.discordId !== OWNER_DISCORD_ID) {
    return json(
      { ok: false, error: "Seul le Fondateur principal peut nommer un autre Fondateur" },
      403,
    );
  }
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);
  const { data: target, error: targetError } = await supabase
    .from("users")
    .select("discord_id")
    .eq("discord_id", body.discordId)
    .maybeSingle();
  if (targetError) return json({ ok: false, error: targetError.message }, 500);
  if (!target) return json({ ok: false, error: "Compte introuvable" }, 404);
  const { error } = await supabase
    .from("users")
    .update({ role: body.role, updated_at: new Date().toISOString() })
    .eq("discord_id", body.discordId);
  if (error) return json({ ok: false, error: error.message, code: error.code }, 500);
  return json({ ok: true, discordId: body.discordId, role: body.role });
}

async function handleModeration(request: Request, action: "ban" | "unban" | "kick") {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { discordId?: string; reason?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body.discordId) return json({ ok: false, error: "discordId requis" }, 400);
  if (body.discordId === OWNER_DISCORD_ID)
    return json({ ok: false, error: "Impossible de modérer le Fondateur principal" }, 403);
  if (body.discordId === caller.session?.discordId)
    return json({ ok: false, error: "Impossible de vous modérer vous-même" }, 400);

  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);
  const { data: target, error: targetError } = await supabase
    .from("users")
    .select("discord_id, role")
    .eq("discord_id", body.discordId)
    .maybeSingle();
  if (targetError) return json({ ok: false, error: targetError.message }, 500);
  if (!target) return json({ ok: false, error: "Compte introuvable" }, 404);
  const targetRole = resolveEffectiveRole(target.discord_id, target.role);
  if (caller.role === "staff" && targetRole !== "user") {
    return json({ ok: false, error: "L'Équipe support ne peut modérer que les Membres" }, 403);
  }

  const now = new Date().toISOString();
  let payload: Record<string, unknown>;
  if (action === "ban") {
    payload = {
      is_banned: true,
      ban_reason: body.reason?.trim() || "Compte suspendu",
      banned_at: now,
      banned_by: caller.session?.discordId,
      force_logout_at: now,
      updated_at: now,
    };
  } else if (action === "unban") {
    payload = {
      is_banned: false,
      ban_reason: null,
      banned_at: null,
      banned_by: null,
      updated_at: now,
    };
  } else {
    payload = { force_logout_at: now, updated_at: now };
  }
  const { error } = await supabase.from("users").update(payload).eq("discord_id", body.discordId);
  if (error) return json({ ok: false, error: error.message, code: error.code }, 500);
  if (action === "kick") {
    return json({
      ok: true,
      discordId: body.discordId,
      kickedAt: now,
      reason: body.reason?.trim() || null,
    });
  }
  return json({ ok: true, discordId: body.discordId, action });
}

async function handleSiteStatusUpdate(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") return forbidden("Seul le Fondateur peut verrouiller le site");
  let body: {
    isLocked?: boolean;
    reasonType?: "maintenance" | "technical_issue" | "update" | "security" | "custom";
    reasonTitle?: string;
    reasonMessage?: string;
  };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  const allowed = ["maintenance", "technical_issue", "update", "security", "custom"];
  const reasonType =
    body.reasonType && allowed.includes(body.reasonType) ? body.reasonType : "maintenance";
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);
  const { error } = await supabase.from("site_status").upsert(
    {
      id: 1,
      is_locked: body.isLocked === true,
      reason_type: reasonType,
      reason_title: body.reasonTitle?.trim() || "Site en maintenance",
      reason_message: body.reasonMessage?.trim() || "Nocturia est temporairement indisponible.",
      updated_at: new Date().toISOString(),
      updated_by: caller.session?.discordId,
    },
    { onConflict: "id" },
  );
  if (error) return json({ ok: false, error: error.message, code: error.code }, 500);
  return json({ ok: true, isLocked: body.isLocked === true });
}

export async function handleAdminRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== "/api/site/status" && !path.startsWith("/api/admin/")) return null;
  try {
    if (path === "/api/site/status") return await handleSiteStatus(request);
    if (path === "/api/admin/health" && request.method === "GET")
      return await handleHealth(request);
    if (path === "/api/admin/stats" && request.method === "GET") return await handleStats(request);
    if (path === "/api/admin/site-status") {
      if (request.method === "PUT") return await handleSiteStatusUpdate(request);
    }
    if (path === "/api/admin/users" && request.method === "GET") return await handleUsers(request);
    if (path === "/api/admin/user-details" && request.method === "GET")
      return await handleUserDetails(request);
    if (path === "/api/admin/users/role" && request.method === "PUT")
      return await handleSetRole(request);
    if (path === "/api/admin/users/ban" && request.method === "POST")
      return await handleModeration(request, "ban");
    if (path === "/api/admin/users/unban" && request.method === "POST")
      return await handleModeration(request, "unban");
    if (path === "/api/admin/users/kick" && request.method === "POST")
      return await handleModeration(request, "kick");
    return json({ ok: false, error: "Méthode non autorisée" }, 405);
  } catch (error) {
    console.error("[Admin Routes] Erreur inattendue:", error);
    return json({ ok: false, error: "Erreur interne" }, 500);
  }
}
