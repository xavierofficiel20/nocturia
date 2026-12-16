import { getSessionFromRequest, isSessionKicked } from "./auth.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { buildDiscordAvatarUrl } from "./discord-avatar";
import {
  ADMIN_PRESETS,
  OWNER_DISCORD_ID,
  computeDerivedSiteMetrics,
  computeLatencyPercentiles,
  countAdminFeatures,
  diffFeatureConfigs,
  validateFeaturePatch,
  type AdminFeatureValue,
  type AdminRole,
  type AuditSeverity,
  type ServerAuditEntry,
} from "./admin-features";
import {
  applyConfigPatchToStore,
  applyPresetToStore,
  ensureAdminConfigLoaded,
  getAdminConfigMeta,
  getAdminConfigStorageStatus,
  getAdminFeatureValue,
  getAdminFeatureValues,
  getPublicSiteConfigFromStore,
  resetAdminConfigStateForTests,
} from "./admin-config.server";
import { getAvailableProviders } from "./ai.providers";
import { AI_MODEL, AI_TOOL_COUNT } from "./ai.server";
import {
  clearSiteActivityLogs,
  logSiteActivity,
  readSiteActivityLogs,
  resetSiteLogsForTests,
} from "./site-logger.server";
import {
  applyModerationAlertAction,
  clearModerationSuspensionsForUser,
  getModerationBotState,
  liftAiSuspension,
  manualTimedSuspendFromBot,
  markAllModerationAlertsRead,
  recordManualAdminSuspension,
  resetModerationBotStateForTests,
  runModerationScan,
  sweepExpiredBotSuspensions,
  triggerPassiveModerationCheck,
  unsuspendUserFromModeration,
  updateModerationBotConfig,
  type ModerationAlertActionKind,
} from "./moderation-bot.server";
import {
  HOUR_MS,
  formatDurationLabel,
  formatTimedBanReason,
  parseTimedSuspension,
  type ModerationBotConfig,
} from "./moderation-bot";
import { isValidAdminBotId, type AdminBotId } from "./admin-bots";
import { getAdminBotsState, resetAdminBotsStateForTests, runAdminBots } from "./admin-bots.server";
import {
  getMultiAgentSnapshot,
  pauseAllAgents,
  purgeMultiAgentQueue,
  resumeAllAgents,
  runCollaborativeScenario,
  runCrisisSimulation,
  setSingleAgentPaused,
  startAllAgentsCycle,
  subscribeMultiAgentEvents,
  triggerAgentTask,
  type CollaborativeScenarioId,
} from "./multi-agent.server";
import { isValidCrisisScenarioId } from "./multi-agent-crises";
import { getMultiAgentDefinition } from "./multi-agent-registry";
import {
  liftBanShield,
  listBanShieldRecords,
  registerBanShield,
  resetBanShieldStateForTests,
} from "./ip-ban.server";
import { normalizeIpAddress } from "./ip-ban";

export { OWNER_DISCORD_ID, type AdminRole, type AuditSeverity, type ServerAuditEntry };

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
    .select("discord_id, username, avatar, role, is_banned, force_logout_at")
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
  if (
    caller.dbUser &&
    caller.session.discordId !== OWNER_DISCORD_ID &&
    isSessionKicked(caller.session, caller.dbUser.force_logout_at)
  ) {
    return { caller, response: forbidden("Session révoquée — reconnectez-vous") };
  }
  if (caller.dbUser?.is_banned && caller.session.discordId !== OWNER_DISCORD_ID) {
    return { caller, response: forbidden("Compte suspendu") };
  }
  if (caller.role !== "founder" && caller.role !== "staff") {
    const pathname = new URL(request.url).pathname;
    logSiteActivity({
      category: "admin",
      level: "warning",
      eventType: "admin:unauthorized_probe",
      userId: caller.session.discordId,
      username: caller.session.globalName ?? caller.session.username,
      path: pathname,
      method: request.method,
      statusCode: 403,
      details: `Tentative d'accès admin refusée sur ${pathname}`,
    });
    triggerPassiveModerationCheck(caller.session.discordId);
    return { caller, response: forbidden("Accès administrateur requis") };
  }
  return { caller, response: null };
}

// ============================================================================
// État serveur (cache mémoire + persistance Supabase automatique)
// ============================================================================
type HealthSample = { at: number; latency: number; ok: boolean };
const HEALTH_HISTORY: Record<string, HealthSample[]> = {};
const HEALTH_MAX_SAMPLES = 40;
let healthHydratedFromDb = false;
const SERVER_STARTED_AT = Date.now();

let AUDIT_LOG: ServerAuditEntry[] = [];
const AUDIT_MAX_ENTRIES = 500;

let SITE_STATUS_MEMORY: {
  isLocked: boolean;
  reasonType: "maintenance" | "technical_issue" | "update" | "security" | "custom";
  reasonTitle: string;
  reasonMessage: string;
  updatedAt: string | null;
} = {
  isLocked: false,
  reasonType: "maintenance",
  reasonTitle: "Site en maintenance",
  reasonMessage: "Nocturia est temporairement indisponible.",
  updatedAt: null,
};

export function resetAdminRuntimeStateForTests(): void {
  for (const key of Object.keys(HEALTH_HISTORY)) delete HEALTH_HISTORY[key];
  healthHydratedFromDb = false;
  AUDIT_LOG = [];
  SITE_STATUS_MEMORY = {
    isLocked: false,
    reasonType: "maintenance",
    reasonTitle: "Site en maintenance",
    reasonMessage: "Nocturia est temporairement indisponible.",
    updatedAt: null,
  };
  resetAdminConfigStateForTests();
  resetSiteLogsForTests();
  resetModerationBotStateForTests();
  resetAdminBotsStateForTests();
  resetBanShieldStateForTests();
}

async function ensureHealthHistoryHydrated(): Promise<void> {
  if (healthHydratedFromDb) return;
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return;
  healthHydratedFromDb = true;
  try {
    const { data, error } = await supabase
      .from("service_health_logs")
      .select("service_key, latency_ms, ok, checked_at")
      .order("checked_at", { ascending: false })
      .limit(320);
    if (error || !Array.isArray(data)) return;
    const ordered = [...data].reverse();
    for (const row of ordered) {
      const key = String(row.service_key ?? "");
      if (!key) continue;
      const bucket = HEALTH_HISTORY[key] ?? (HEALTH_HISTORY[key] = []);
      bucket.push({
        at: row.checked_at ? new Date(row.checked_at).getTime() : Date.now(),
        latency: Number(row.latency_ms) || 0,
        ok: Boolean(row.ok),
      });
      if (bucket.length > HEALTH_MAX_SAMPLES) bucket.splice(0, bucket.length - HEALTH_MAX_SAMPLES);
    }
  } catch {
    /* Tolérer absence de table avant migration SQL */
  }
}

function pushAudit(entry: Omit<ServerAuditEntry, "id" | "at">): void {
  const item: ServerAuditEntry = {
    ...entry,
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
  };
  AUDIT_LOG.unshift(item);
  if (AUDIT_LOG.length > AUDIT_MAX_ENTRIES) {
    AUDIT_LOG.length = AUDIT_MAX_ENTRIES;
  }

  logSiteActivity({
    category: "admin",
    level: entry.severity,
    eventType: entry.action,
    userId: entry.actorId,
    username: entry.actorName,
    details: entry.details,
    metadata: {
      actorRole: entry.actorRole,
      target: entry.target ?? undefined,
    },
  });

  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    void (async () => {
      try {
        await supabase.from("admin_audit_logs").insert({
          id: item.id,
          actor_id: item.actorId,
          actor_name: item.actorName,
          actor_role: item.actorRole,
          action: item.action,
          target: item.target,
          details: item.details,
          severity: item.severity,
          created_at: item.at,
        });
      } catch {
        /* Fallback mémoire si la table admin_audit_logs n'est pas encore créée */
      }
    })();
  }
}

function callerActorName(caller: Awaited<ReturnType<typeof requireCaller>>): string {
  return (
    caller.dbUser?.username || caller.session?.username || caller.session?.discordId || "Admin"
  );
}

function recordSamples(
  services: Array<{
    key: string;
    name?: string;
    category?: string;
    latency: number;
    ok: boolean;
    status?: number;
    error?: string;
  }>,
) {
  const at = Date.now();
  const checkedAtIso = new Date(at).toISOString();
  const adminConfig = getAdminFeatureValues();
  const limit = Number(adminConfig["health_history_window"] ?? HEALTH_MAX_SAMPLES);
  const capped = Number.isFinite(limit) ? Math.min(100, Math.max(10, limit)) : HEALTH_MAX_SAMPLES;
  for (const service of services) {
    const bucket = HEALTH_HISTORY[service.key] ?? (HEALTH_HISTORY[service.key] = []);
    bucket.push({ at, latency: service.latency, ok: service.ok });
    if (bucket.length > capped) bucket.splice(0, bucket.length - capped);
  }

  const supabase = getOptionalSupabaseServer();
  if (supabase && services.length > 0) {
    const rows = services.map((service) => ({
      service_key: service.key,
      service_name: service.name ?? service.key,
      category: service.category ?? "Infrastructure",
      ok: service.ok,
      status_code: Number(service.status ?? 0),
      latency_ms: Math.max(0, Math.round(service.latency)),
      error_message: service.error ? String(service.error).slice(0, 300) : null,
      checked_at: checkedAtIso,
    }));
    void (async () => {
      try {
        await supabase.from("service_health_logs").insert(rows);
      } catch {
        /* Fallback mémoire si la table service_health_logs n'est pas encore créée */
      }
    })();
  }
}

function summarizeService(key: string) {
  const samples = HEALTH_HISTORY[key] ?? [];
  if (!samples.length) {
    return { samples: 0, avg: 0, min: 0, p50: 0, p95: 0, max: 0, uptime: 0 };
  }
  const healthy = samples.filter((sample) => sample.ok);
  const latencies = (healthy.length ? healthy : samples).map((sample) => sample.latency);
  const percentiles = computeLatencyPercentiles(latencies);
  return {
    samples: samples.length,
    avg: percentiles.avg,
    min: percentiles.min,
    p50: percentiles.p50,
    p95: percentiles.p95,
    max: percentiles.max,
    uptime: Math.round((healthy.length / samples.length) * 100),
  };
}

function getServerTelemetry() {
  const mem = process.memoryUsage();
  return {
    uptimeSeconds: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
    node: process.version,
    platform: process.platform,
    memoryMb: Math.round(mem.rss / 1024 / 1024),
    heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
    heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
    externalMb: Math.round(mem.external / 1024 / 1024),
  };
}

async function probe(
  key: string,
  name: string,
  category: string,
  url: string,
  init: RequestInit = {},
  timeoutMs = 6500,
) {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const latency = Date.now() - start;
    const ok = response.status >= 200 && response.status < 500;
    return { key, name, category, ok, status: response.status, latency };
  } catch (error) {
    return {
      key,
      name,
      category,
      ok: false,
      status: 0,
      latency: Date.now() - start,
      error: error instanceof Error ? error.message : "Timeout",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeDatabase() {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) {
    return {
      key: "database",
      name: "Supabase PostgreSQL",
      category: "Base de données",
      ok: false,
      status: 0,
      latency: 0,
      configured: false,
      error: "Non configurée",
    };
  }
  const start = Date.now();
  try {
    const { error } = await supabase
      .from("site_status")
      .select("id", { head: true, count: "exact" });
    const latency = Date.now() - start;
    if (error) {
      return {
        key: "database",
        name: "Supabase PostgreSQL",
        category: "Base de données",
        ok: false,
        status: 500,
        latency,
        configured: true,
        error: error.message,
      };
    }
    return {
      key: "database",
      name: "Supabase PostgreSQL",
      category: "Base de données",
      ok: true,
      status: 200,
      latency,
      configured: true,
    };
  } catch (error) {
    return {
      key: "database",
      name: "Supabase PostgreSQL",
      category: "Base de données",
      ok: false,
      status: 0,
      latency: Date.now() - start,
      configured: true,
      error: error instanceof Error ? error.message : "Erreur DB",
    };
  }
}

const SERVICE_PROBES = [
  {
    key: "anilist",
    name: "AniList GraphQL",
    category: "Catalogue",
    url: "https://graphql.anilist.co",
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: "query { Page(perPage: 1) { media { id } } }" }),
    } as RequestInit,
  },
  {
    key: "discord",
    name: "Discord OAuth2",
    category: "Authentification",
    url: "https://discord.com/api/v10/gateway",
    init: {} as RequestInit,
  },
  {
    key: "heiwastream",
    name: "HeiwaStream",
    category: "Sources vidéo",
    url: "https://heiwastream.fr/",
    init: { method: "HEAD" } as RequestInit,
  },
  {
    key: "jikan",
    name: "Jikan (MyAnimeList)",
    category: "Métadonnées",
    url: "https://api.jikan.moe/v4/top/anime?limit=1",
    init: {} as RequestInit,
  },
  {
    key: "kitsu",
    name: "Kitsu API",
    category: "Métadonnées",
    url: "https://kitsu.io/api/edge/anime?page[limit]=1",
    init: {} as RequestInit,
  },
];

async function handleHealth(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  await ensureAdminConfigLoaded();
  await ensureHealthHistoryHydrated();

  const url = new URL(request.url);
  const targetService = url.searchParams.get("service");
  const adminConfig = getAdminFeatureValues();
  const timeoutMs = Number(adminConfig["health_probe_timeout_ms"] ?? 6500);
  const safeTimeout = Number.isFinite(timeoutMs)
    ? Math.min(15000, Math.max(1000, timeoutMs))
    : 6500;

  const selectedProbes =
    targetService && targetService !== "database"
      ? SERVICE_PROBES.filter((item) => item.key === targetService)
      : SERVICE_PROBES;

  const services = await Promise.all(
    selectedProbes.map((item) =>
      probe(item.key, item.name, item.category, item.url, item.init, safeTimeout),
    ),
  );
  const database =
    !targetService || targetService === "database"
      ? await probeDatabase()
      : {
          key: "database",
          name: "Supabase PostgreSQL",
          category: "Base de données",
          ok: Boolean(HEALTH_HISTORY["database"]?.at(-1)?.ok),
          status: HEALTH_HISTORY["database"]?.at(-1)?.ok ? 200 : 0,
          latency: HEALTH_HISTORY["database"]?.at(-1)?.latency ?? 0,
          configured: Boolean(getOptionalSupabaseServer()),
        };

  recordSamples([
    ...services,
    ...(!targetService || targetService === "database" ? [database] : []),
  ]);

  if (
    adminConfig["audit_capture_health_probes"] !== false &&
    url.searchParams.get("manual") === "1"
  ) {
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName: callerActorName(caller),
      actorRole: caller.role,
      action: targetService ? `probe:${targetService}` : "probe:all",
      target: targetService ?? "infrastructure",
      details: targetService
        ? `Sonde individuelle exécutée sur ${targetService}`
        : `Diagnostic complet (${services.filter((s) => s.ok).length}/${services.length} API en ligne)`,
      severity: services.every((s) => s.ok) ? "success" : "warning",
    });
  }

  return json({
    ok: true,
    checkedAt: new Date().toISOString(),
    services: services.map((service) => ({
      ...service,
      stats: summarizeService(service.key),
      history: (HEALTH_HISTORY[service.key] ?? []).map((sample) => sample.latency),
    })),
    database: {
      ...database,
      stats: summarizeService("database"),
      history: (HEALTH_HISTORY["database"] ?? []).map((sample) => sample.latency),
    },
    server: getServerTelemetry(),
  });
}

async function handleResetHealth(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") {
    return forbidden("Seul le Fondateur peut réinitialiser l'historique des sondes");
  }
  for (const key of Object.keys(HEALTH_HISTORY)) delete HEALTH_HISTORY[key];
  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    try {
      await supabase.from("service_health_logs").delete().neq("service_key", "");
    } catch {
      /* Ignorer si table absente */
    }
  }
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "health:reset",
    target: "health_history",
    details: "Historique de latence des sondes réinitialisé",
    severity: "info",
  });
  return json({ ok: true });
}

async function handleStats(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  const supabase = getOptionalSupabaseServer();
  const server = getServerTelemetry();
  if (!supabase) {
    return json({
      ok: true,
      configured: false,
      counts: {
        users: 0,
        banned: 0,
        active24h: 0,
        active7d: 0,
        new7d: 0,
        new30d: 0,
        staff: 0,
        founders: 0,
        profiles: 0,
        history: 0,
        list: 0,
      },
      derived: computeDerivedSiteMetrics({
        users: 0,
        banned: 0,
        active24h: 0,
        staff: 0,
        profiles: 0,
        history: 0,
        list: 0,
      }),
      server,
    });
  }

  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const since30d = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    usersRes,
    bannedRes,
    active24Res,
    active7dRes,
    new7dRes,
    new30dRes,
    staffRes,
    foundersRes,
    profilesRes,
    historyRes,
    listRes,
  ] = await Promise.all([
    supabase.from("users").select("discord_id", { count: "exact", head: true }),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .eq("is_banned", true),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .gte("last_login_at", since24h),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .gte("last_login_at", since7d),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .gte("created_at", since7d),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .gte("created_at", since30d),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .in("role", ["founder", "staff"]),
    supabase
      .from("users")
      .select("discord_id", { count: "exact", head: true })
      .eq("role", "founder"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("watch_history").select("id", { count: "exact", head: true }),
    supabase.from("watch_list").select("id", { count: "exact", head: true }),
  ]);

  const counts = {
    users: usersRes.count ?? 0,
    banned: bannedRes.count ?? 0,
    active24h: active24Res.count ?? 0,
    active7d: active7dRes.count ?? 0,
    new7d: new7dRes.count ?? 0,
    new30d: new30dRes.count ?? 0,
    staff: staffRes.count ?? 0,
    founders: foundersRes.count ?? 0,
    profiles: profilesRes.count ?? 0,
    history: historyRes.count ?? 0,
    list: listRes.count ?? 0,
  };

  return json({
    ok: true,
    configured: true,
    counts,
    derived: computeDerivedSiteMetrics(counts),
    server,
  });
}

function buildEmptyTimeline(days: number) {
  const out: Array<{
    date: string;
    label: string;
    signups: number;
    active: number;
    watches: number;
  }> = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
    out.push({ date: iso, label, signups: 0, active: 0, watches: 0 });
  }
  return out;
}

async function handleAnalytics(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const url = new URL(request.url);
  const requestedDays = Number(url.searchParams.get("days") ?? 30);
  const days = [7, 14, 30].includes(requestedDays) ? requestedDays : 30;

  const providers = getAvailableProviders();
  const aiStatus = {
    configuredProviders: providers,
    primaryProvider: providers[0] ?? null,
    activeModel: AI_MODEL,
    toolCount: AI_TOOL_COUNT,
    maxTokensLimit: null as number | null,
    rateLimitPerMin: 40,
  };

  const timeline = buildEmptyTimeline(days);
  const supabase = getOptionalSupabaseServer();

  if (!supabase) {
    return json({
      ok: true,
      configured: false,
      days,
      timeline,
      topWatchedAnime: [],
      topListedAnime: [],
      watchListByStatus: [],
      languageBreakdown: [],
      themeBreakdown: [],
      roleBreakdown: [
        { role: "founder", label: "Fondateurs", count: 0 },
        { role: "staff", label: "Staff", count: 0 },
        { role: "user", label: "Membres", count: 0 },
      ],
      accountHealth: {
        total: 0,
        active24h: 0,
        active7d: 0,
        active30d: 0,
        inactive30d: 0,
        banned: 0,
      },
      engagement: {
        avgProfilesPerUser: 0,
        avgEpisodesPerUser: 0,
        avgListPerUser: 0,
        favoriteRatePct: 0,
        completionRatePct: 0,
        retention7dPct: 0,
        retention30dPct: 0,
      },
      aiStatus,
    });
  }

  const [
    { data: usersRows },
    { data: historyRows },
    { data: listRows },
    { data: settingsRows },
    { count: profilesCount },
  ] = await Promise.all([
    supabase
      .from("users")
      .select("discord_id, role, created_at, last_login_at, is_banned")
      .limit(5000),
    supabase
      .from("watch_history")
      .select("anime_id, title, language, updated_at, profile_id")
      .order("updated_at", { ascending: false })
      .limit(5000),
    supabase
      .from("watch_list")
      .select("anime_id, title, status, is_favorite, updated_at")
      .limit(5000),
    supabase.from("user_settings").select("theme, preferred_language, autoplay").limit(5000),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
  ]);

  const timelineMap = new Map(timeline.map((item) => [item.date, item]));
  const now = Date.now();
  const dayMs = 86_400_000;

  let active24h = 0;
  let active7d = 0;
  let active30d = 0;
  let banned = 0;
  const roleCounts: Record<AdminRole, number> = { founder: 0, staff: 0, user: 0 };

  for (const row of usersRows ?? []) {
    const role = resolveEffectiveRole(row.discord_id, row.role);
    roleCounts[role] += 1;
    if (row.is_banned) banned += 1;

    if (row.created_at) {
      const key = String(row.created_at).slice(0, 10);
      const bucket = timelineMap.get(key);
      if (bucket) bucket.signups += 1;
    }

    if (row.last_login_at) {
      const ts = new Date(row.last_login_at).getTime();
      if (Number.isFinite(ts)) {
        const diff = now - ts;
        if (diff <= dayMs) active24h += 1;
        if (diff <= 7 * dayMs) active7d += 1;
        if (diff <= 30 * dayMs) active30d += 1;
      }
      const key = String(row.last_login_at).slice(0, 10);
      const bucket = timelineMap.get(key);
      if (bucket) bucket.active += 1;
    }
  }

  const watchedMap = new Map<
    string,
    { animeId: string; title: string; views: number; profiles: Set<string> }
  >();
  const languageCounts = new Map<string, number>();

  for (const row of historyRows ?? []) {
    const title = String(row.title ?? "Sans titre").trim() || "Sans titre";
    const key = String(row.anime_id ?? title);
    const existing = watchedMap.get(key) ?? {
      animeId: key,
      title,
      views: 0,
      profiles: new Set<string>(),
    };
    existing.views += 1;
    if (row.profile_id) existing.profiles.add(String(row.profile_id));
    watchedMap.set(key, existing);

    const lang = String(row.language ?? "").toUpperCase();
    if (lang === "VOSTFR" || lang === "VF") {
      languageCounts.set(lang, (languageCounts.get(lang) ?? 0) + 1);
    }

    if (row.updated_at) {
      const dateKey = String(row.updated_at).slice(0, 10);
      const bucket = timelineMap.get(dateKey);
      if (bucket) bucket.watches += 1;
    }
  }

  const listedMap = new Map<
    string,
    { animeId: string; title: string; total: number; favorites: number }
  >();
  const statusCounts = new Map<string, number>();
  let totalFavorites = 0;
  let totalCompleted = 0;

  for (const row of listRows ?? []) {
    const title = String(row.title ?? "Sans titre").trim() || "Sans titre";
    const key = String(row.anime_id ?? title);
    const existing = listedMap.get(key) ?? { animeId: key, title, total: 0, favorites: 0 };
    existing.total += 1;
    if (row.is_favorite) {
      existing.favorites += 1;
      totalFavorites += 1;
    }
    listedMap.set(key, existing);

    const status = String(row.status ?? "other").toLowerCase();
    statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    if (status === "completed" || status === "termine" || status === "terminé") {
      totalCompleted += 1;
    }
  }

  const themeCounts = new Map<string, number>();
  for (const row of settingsRows ?? []) {
    const theme = String(row.theme ?? "violet").toLowerCase();
    themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1);
    const lang = String(row.preferred_language ?? "").toUpperCase();
    if (lang === "VOSTFR" || lang === "VF") {
      languageCounts.set(lang, (languageCounts.get(lang) ?? 0) + 1);
    }
  }

  const totalUsers = (usersRows ?? []).length;
  const totalHistory = (historyRows ?? []).length;
  const totalList = (listRows ?? []).length;
  const safeUsers = Math.max(1, totalUsers);
  const safeList = Math.max(1, totalList);
  const round1 = (value: number) => Math.round(value * 10) / 10;

  const statusLabels: Record<string, string> = {
    watching: "En cours",
    completed: "Terminés",
    plan_to_watch: "À voir",
    paused: "En pause",
    dropped: "Abandonnés",
  };

  return json({
    ok: true,
    configured: true,
    days,
    timeline,
    topWatchedAnime: [...watchedMap.values()]
      .sort((a, b) => b.views - a.views)
      .slice(0, 12)
      .map((item) => ({
        animeId: item.animeId,
        title: item.title,
        views: item.views,
        uniqueProfiles: item.profiles.size,
      })),
    topListedAnime: [...listedMap.values()].sort((a, b) => b.total - a.total).slice(0, 12),
    watchListByStatus: [...statusCounts.entries()]
      .map(([status, count]) => ({
        status,
        label: statusLabels[status] ?? status,
        count,
      }))
      .sort((a, b) => b.count - a.count),
    languageBreakdown: [...languageCounts.entries()]
      .map(([language, count]) => ({ language, count }))
      .sort((a, b) => b.count - a.count),
    themeBreakdown: [...themeCounts.entries()]
      .map(([theme, count]) => ({ theme, count }))
      .sort((a, b) => b.count - a.count),
    roleBreakdown: [
      { role: "founder", label: "Fondateurs", count: roleCounts.founder },
      { role: "staff", label: "Staff", count: roleCounts.staff },
      { role: "user", label: "Membres", count: roleCounts.user },
    ],
    accountHealth: {
      total: totalUsers,
      active24h,
      active7d,
      active30d,
      inactive30d: Math.max(0, totalUsers - active30d),
      banned,
    },
    engagement: {
      avgProfilesPerUser: totalUsers > 0 ? round1((profilesCount ?? 0) / safeUsers) : 0,
      avgEpisodesPerUser: totalUsers > 0 ? round1(totalHistory / safeUsers) : 0,
      avgListPerUser: totalUsers > 0 ? round1(totalList / safeUsers) : 0,
      favoriteRatePct: totalList > 0 ? round1((totalFavorites / safeList) * 100) : 0,
      completionRatePct: totalList > 0 ? round1((totalCompleted / safeList) * 100) : 0,
      retention7dPct: totalUsers > 0 ? round1((active7d / safeUsers) * 100) : 0,
      retention30dPct: totalUsers > 0 ? round1((active30d / safeUsers) * 100) : 0,
    },
    aiStatus,
  });
}

async function handleConfigGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  await ensureAdminConfigLoaded();
  const values = getAdminFeatureValues();
  const meta = getAdminConfigMeta();
  const storage = getAdminConfigStorageStatus();
  const diffs = diffFeatureConfigs(values);
  return json({
    ok: true,
    totalFeatures: countAdminFeatures(),
    values,
    modifiedCount: diffs.length,
    preset: meta.preset,
    updatedAt: meta.updatedAt,
    updatedBy: meta.updatedBy,
    storage: storage.storage,
    persisted: storage.persisted,
    storageError: storage.error,
  });
}

async function handleConfigPut(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  await ensureAdminConfigLoaded();

  let body: { patch?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body.patch || typeof body.patch !== "object" || Array.isArray(body.patch)) {
    return json({ ok: false, error: "Champ patch invalide" }, 400);
  }

  const isFounder = caller.role === "founder";
  const { validPatch, rejected } = validateFeaturePatch(body.patch, isFounder);
  const appliedKeys = Object.keys(validPatch);

  if (appliedKeys.length === 0 && rejected.length > 0) {
    const hasForbidden = rejected.some((item) => item.reason.includes("Fondateur"));
    return json(
      { ok: false, error: rejected[0]?.reason ?? "Aucune modification valide", rejected },
      hasForbidden ? 403 : 400,
    );
  }

  const result = await applyConfigPatchToStore(
    validPatch as Record<string, AdminFeatureValue>,
    callerActorName(caller),
  );

  if (result.values["audit_capture_config_changes"] !== false && appliedKeys.length > 0) {
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName: callerActorName(caller),
      actorRole: caller.role,
      action: "config:update",
      target: appliedKeys.slice(0, 3).join(", "),
      details: `${appliedKeys.length} paramètre(s) mis à jour${rejected.length ? ` (${rejected.length} ignoré(s))` : ""}`,
      severity: result.storage.persisted ? "info" : "warning",
    });
  }

  return json({
    ok: true,
    values: result.values,
    appliedCount: appliedKeys.length,
    rejected,
    modifiedCount: result.modifiedCount,
    preset: result.meta.preset,
    updatedAt: result.meta.updatedAt,
    updatedBy: result.meta.updatedBy,
    storage: result.storage.storage,
    persisted: result.storage.persisted,
    storageError: result.storage.error,
  });
}

async function handleConfigPreset(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") {
    return forbidden("Seul le Fondateur peut appliquer un preset global");
  }
  await ensureAdminConfigLoaded();

  let body: { presetId?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  const presetId = String(body.presetId ?? "");
  const isValidPreset =
    presetId === "defaults" || ADMIN_PRESETS.some((item) => item.id === presetId);
  if (!isValidPreset) {
    return json({ ok: false, error: "Preset inconnu" }, 400);
  }

  const result = await applyPresetToStore(presetId, callerActorName(caller));

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: `config:preset:${presetId}`,
    target: presetId,
    details:
      presetId === "defaults"
        ? "Réinitialisation des 300 réglages aux valeurs d'origine"
        : `Preset opérationnel appliqué : ${presetId}`,
    severity: "success",
  });

  return json({
    ok: true,
    values: result.values,
    preset: result.meta.preset,
    modifiedCount: result.modifiedCount,
    updatedAt: result.meta.updatedAt,
    updatedBy: result.meta.updatedBy,
    storage: result.storage.storage,
    persisted: result.storage.persisted,
    storageError: result.storage.error,
  });
}

async function handleAuditGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const url = new URL(request.url);
  const severity = url.searchParams.get("severity") ?? "all";
  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const limit = Math.min(500, Math.max(10, Number(url.searchParams.get("limit") ?? 200) || 200));

  let sourceEntries: ServerAuditEntry[] = AUDIT_LOG;
  let totalCount = AUDIT_LOG.length;
  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    try {
      const { data, count, error } = await supabase
        .from("admin_audit_logs")
        .select(
          "id, actor_id, actor_name, actor_role, action, target, details, severity, created_at",
          {
            count: "exact",
          },
        )
        .order("created_at", { ascending: false })
        .limit(500);
      if (!error && Array.isArray(data)) {
        sourceEntries = data.map((row) => ({
          id: String(row.id),
          at: String(row.created_at ?? new Date().toISOString()),
          actorId: String(row.actor_id ?? "unknown"),
          actorName: String(row.actor_name ?? "Admin"),
          actorRole: resolveEffectiveRole(String(row.actor_id ?? ""), row.actor_role),
          action: String(row.action ?? "admin:action"),
          target: row.target ? String(row.target) : null,
          details: String(row.details ?? ""),
          severity:
            row.severity === "success" || row.severity === "warning" || row.severity === "error"
              ? row.severity
              : "info",
        }));
        totalCount = count ?? sourceEntries.length;
      }
    } catch {
      /* Fallback mémoire */
    }
  }

  const filtered = sourceEntries
    .filter((entry) => {
      if (severity !== "all" && entry.severity !== severity) return false;
      if (query) {
        const text =
          `${entry.actorName} ${entry.actorId} ${entry.action} ${entry.target ?? ""} ${entry.details}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    })
    .slice(0, limit);

  return json({ ok: true, entries: filtered, total: totalCount });
}

async function handleAuditClear(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") {
    return forbidden("Seul le Fondateur peut vider le journal d'audit");
  }
  let previousCount = AUDIT_LOG.length;
  AUDIT_LOG = [];
  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    try {
      const { count } = await supabase
        .from("admin_audit_logs")
        .select("id", { count: "exact", head: true });
      if (typeof count === "number") previousCount = count;
      await supabase.from("admin_audit_logs").delete().neq("id", "");
    } catch {
      /* Ignorer si table absente */
    }
  }
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "audit:clear",
    target: "audit_log",
    details: `Journal purgé (${previousCount} entrée(s) supprimée(s))`,
    severity: "warning",
  });
  return json({ ok: true, cleared: previousCount });
}

async function handleSiteLogsGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const url = new URL(request.url);
  const result = await readSiteActivityLogs({
    category: url.searchParams.get("category"),
    level: url.searchParams.get("level"),
    q: url.searchParams.get("q"),
    limit: Number(url.searchParams.get("limit") ?? 250),
  });
  return json({ ok: true, ...result });
}

async function handleSiteLogsClear(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") {
    return forbidden("Seul le Fondateur peut vider les journaux du site");
  }
  const cleared = await clearSiteActivityLogs();
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "logs:clear",
    target: "site_activity_logs",
    details: `Journaux du site purgés (${cleared} entrée(s) supprimée(s))`,
    severity: "warning",
  });
  return json({ ok: true, cleared });
}

async function handleSiteStatus(request: Request) {
  if (request.method === "GET") {
    const siteConfig = await getPublicSiteConfigFromStore();
    const supabase = getOptionalSupabaseServer();
    if (!supabase) {
      return json({
        ok: true,
        ...SITE_STATUS_MEMORY,
        siteConfig,
      });
    }
    try {
      const { data, error } = await supabase
        .from("site_status")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (error) {
        console.error("[Admin Routes] Erreur lecture site_status:", error.message);
        return json({
          ok: true,
          ...SITE_STATUS_MEMORY,
          siteConfig,
        });
      }
      return json({
        ok: true,
        isLocked: data ? Boolean(data.is_locked) : SITE_STATUS_MEMORY.isLocked,
        reasonType: data?.reason_type ?? SITE_STATUS_MEMORY.reasonType,
        reasonTitle: data?.reason_title ?? SITE_STATUS_MEMORY.reasonTitle,
        reasonMessage: data?.reason_message ?? SITE_STATUS_MEMORY.reasonMessage,
        updatedAt: data?.updated_at ?? SITE_STATUS_MEMORY.updatedAt,
        siteConfig,
      });
    } catch (error) {
      console.error("[Admin Routes] Erreur inattendue site_status:", error);
      return json({
        ok: true,
        ...SITE_STATUS_MEMORY,
        siteConfig,
      });
    }
  }
  return json({ ok: false, error: "Méthode non autorisée" }, 405);
}

async function handleSiteConfig(request: Request) {
  if (request.method !== "GET") {
    return json({ ok: false, error: "Méthode non autorisée" }, 405);
  }
  const siteConfig = await getPublicSiteConfigFromStore();
  return json({ ok: true, siteConfig });
}

async function handleUsers(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  await sweepExpiredBotSuspensions();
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
        .select("id, name", { count: "exact" })
        .eq("user_id", user.discord_id);
      const accountProfileIds = (profileRows ?? []).map((profile) => profile.id);
      let historyCount = 0;
      let watchListCount = 0;
      let lastWatched: unknown = null;

      if (accountProfileIds.length) {
        const [{ count: historyTotal }, { count: listTotal }, { data: history }] =
          await Promise.all([
            supabase
              .from("watch_history")
              .select("id", { count: "exact", head: true })
              .in("profile_id", accountProfileIds),
            supabase
              .from("watch_list")
              .select("id", { count: "exact", head: true })
              .in("profile_id", accountProfileIds),
            supabase
              .from("watch_history")
              .select("*")
              .in("profile_id", accountProfileIds)
              .order("updated_at", { ascending: false })
              .limit(1),
          ]);
        historyCount = historyTotal ?? 0;
        watchListCount = listTotal ?? 0;
        if (history?.[0]) {
          const profile = (profileRows ?? []).find((item) => item.id === history[0].profile_id);
          lastWatched = {
            ...history[0],
            profileName: profile?.name ?? null,
          };
        }
      }

      const role = resolveEffectiveRole(user.discord_id, user.role);
      const parsedBan = user.is_banned ? parseTimedSuspension(user.ban_reason) : null;
      return {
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
        banCleanReason: parsedBan ? parsedBan.cleanReason || null : null,
        banDurationLabel: parsedBan ? parsedBan.durationLabel : null,
        banExpiresAt: parsedBan ? parsedBan.expiresAt : null,
        bannedAt: user.banned_at,
        profilesCount: profilesCount ?? 0,
        historyCount,
        watchListCount,
        lastWatched,
      };
    }),
  );
  return json({ ok: true, users: list });
}

async function handleUserDetails(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  const discordId = new URL(request.url).searchParams.get("discordId");
  if (!discordId || !/^\d{5,30}$/.test(discordId)) {
    return json({ ok: false, error: "discordId invalide ou manquant" }, 400);
  }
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

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", discordId)
    .order("created_at", { ascending: true });
  const profileIds = (profiles ?? []).map((p) => p.id);

  const [{ data: settings }, { data: watchHistory }, { data: watchList }] = await Promise.all([
    supabase
      .from("user_settings")
      .select("theme, preferred_language, autoplay")
      .eq("user_id", discordId)
      .maybeSingle(),
    profileIds.length
      ? supabase
          .from("watch_history")
          .select("*")
          .in("profile_id", profileIds)
          .order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    profileIds.length
      ? supabase
          .from("watch_list")
          .select("*")
          .in("profile_id", profileIds)
          .order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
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

  if (getAdminFeatureValue("mod_audit_every_inspection") === true) {
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName: callerActorName(caller),
      actorRole: caller.role,
      action: "user:inspect",
      target: discordId,
      details: `Inspection détaillée de ${user.username}`,
      severity: "info",
    });
  }

  return json({
    ok: true,
    user: {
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
      banCleanReason: user.is_banned
        ? parseTimedSuspension(user.ban_reason).cleanReason || null
        : null,
      banDurationLabel: user.is_banned ? parseTimedSuspension(user.ban_reason).durationLabel : null,
      banExpiresAt: user.is_banned ? parseTimedSuspension(user.ban_reason).expiresAt : null,
      bannedAt: user.banned_at,
    },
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
    .select("discord_id, username")
    .eq("discord_id", body.discordId)
    .maybeSingle();
  if (targetError) return json({ ok: false, error: targetError.message }, 500);
  if (!target) return json({ ok: false, error: "Compte introuvable" }, 404);
  const { error } = await supabase
    .from("users")
    .update({ role: body.role, updated_at: new Date().toISOString() })
    .eq("discord_id", body.discordId);
  if (error) return json({ ok: false, error: error.message, code: error.code }, 500);

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "user:role",
    target: body.discordId,
    details: `Rôle de ${target.username ?? body.discordId} changé en ${body.role}`,
    severity: "warning",
  });

  return json({ ok: true, discordId: body.discordId, role: body.role });
}

async function handleModeration(request: Request, action: "ban" | "unban" | "kick") {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { discordId?: string; reason?: string; durationMs?: number | null };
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
    .select("discord_id, username, role")
    .eq("discord_id", body.discordId)
    .maybeSingle();
  if (targetError) return json({ ok: false, error: targetError.message }, 500);
  if (!target) return json({ ok: false, error: "Compte introuvable" }, 404);
  const targetRole = resolveEffectiveRole(target.discord_id, target.role);
  if (caller.role === "staff" && targetRole !== "user") {
    return json({ ok: false, error: "L'Équipe support ne peut modérer que les Membres" }, 403);
  }

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const safeReason = (body.reason ?? "").trim().slice(0, 300);
  const cleanBanReason =
    safeReason || String(getAdminFeatureValue("mod_default_ban_reason") || "Compte suspendu");
  const durationMs =
    typeof body.durationMs === "number" && Number.isFinite(body.durationMs) && body.durationMs > 0
      ? Math.min(365 * 24 * HOUR_MS, Math.round(body.durationMs))
      : 0;
  const expiresAt = durationMs > 0 ? new Date(nowMs + durationMs).toISOString() : null;
  const durationLabel = formatDurationLabel(durationMs);

  let payload: Record<string, unknown>;
  if (action === "ban") {
    const storedBanReason = formatTimedBanReason(
      cleanBanReason,
      durationMs,
      expiresAt,
      "Administration",
    );
    payload = {
      is_banned: true,
      ban_reason: storedBanReason,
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
      force_logout_at: null,
      updated_at: now,
    };
  } else {
    payload = { force_logout_at: now, updated_at: now };
  }
  const { error } = await supabase.from("users").update(payload).eq("discord_id", body.discordId);
  if (error) return json({ ok: false, error: error.message, code: error.code }, 500);

  const actorName = callerActorName(caller);
  if (action === "ban") {
    await registerBanShield({
      discordId: body.discordId,
      username: target.username,
      reason: cleanBanReason,
      bannedBy: actorName,
      startedAt: now,
      expiresAt,
      durationLabel,
    });
    await recordManualAdminSuspension({
      discordId: body.discordId,
      username: target.username ?? body.discordId,
      durationMs,
      startedAt: now,
      expiresAt,
      durationLabel,
      reason: cleanBanReason,
      actorName,
    });
  } else if (action === "unban") {
    await liftBanShield({ discordId: body.discordId }, actorName);
    await clearModerationSuspensionsForUser(body.discordId, actorName);
  }

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName,
    actorRole: caller.role,
    action: `user:${action}`,
    target: body.discordId,
    details: `${action.toUpperCase()} sur ${target.username ?? body.discordId}${action === "ban" ? ` (${durationLabel})` : ""}${safeReason ? ` — ${safeReason}` : ""}`,
    severity: action === "ban" ? "error" : action === "kick" ? "warning" : "success",
  });

  if (action === "kick") {
    return json({
      ok: true,
      discordId: body.discordId,
      kickedAt: now,
      reason: safeReason || null,
    });
  }
  return json({ ok: true, discordId: body.discordId, action, expiresAt, durationLabel });
}

async function handleBulkAction(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;

  let body: {
    action?: "ban" | "unban" | "kick" | "role";
    discordIds?: string[];
    reason?: string;
    durationMs?: number | null;
    role?: AdminRole;
  };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }

  const allowedActions = ["ban", "unban", "kick", "role"];
  if (!body.action || !allowedActions.includes(body.action)) {
    return json({ ok: false, error: "Action groupée invalide" }, 400);
  }
  if (!Array.isArray(body.discordIds) || body.discordIds.length === 0) {
    return json({ ok: false, error: "Aucun compte sélectionné" }, 400);
  }
  if (body.discordIds.length > 50) {
    return json({ ok: false, error: "Maximum 50 comptes par lot" }, 400);
  }
  if (body.action === "role" && caller.role !== "founder") {
    return forbidden("Seul le Fondateur peut modifier des rôles en lot");
  }
  if (caller.role === "staff" && getAdminFeatureValue("rbac_staff_can_bulk_moderate") !== true) {
    return forbidden("Les actions groupées sont actuellement réservées au Fondateur");
  }
  if (body.action === "role") {
    if (!body.role || !["founder", "staff", "user"].includes(body.role)) {
      return json({ ok: false, error: "Rôle cible invalide" }, 400);
    }
    if (body.role === "founder" && caller.session?.discordId !== OWNER_DISCORD_ID) {
      return forbidden("Seul le Fondateur principal peut nommer un Fondateur");
    }
  }

  const supabase = getOptionalSupabaseServer();
  if (!supabase) return json({ ok: false, error: "Base de données non configurée" }, 503);

  const uniqueIds = [...new Set(body.discordIds.map((id) => String(id).trim()).filter(Boolean))];
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const safeReason = (body.reason ?? "").trim().slice(0, 300);
  const cleanBulkReason = safeReason || "Suspension groupée";
  const durationMs =
    typeof body.durationMs === "number" && Number.isFinite(body.durationMs) && body.durationMs > 0
      ? Math.min(365 * 24 * HOUR_MS, Math.round(body.durationMs))
      : 0;
  const expiresAt = durationMs > 0 ? new Date(nowMs + durationMs).toISOString() : null;
  const durationLabel = formatDurationLabel(durationMs);
  const actorName = callerActorName(caller);
  const results: Array<{ discordId: string; ok: boolean; error?: string }> = [];

  for (const discordId of uniqueIds) {
    if (discordId === OWNER_DISCORD_ID) {
      results.push({ discordId, ok: false, error: "Compte Propriétaire protégé" });
      continue;
    }
    if (discordId === caller.session?.discordId) {
      results.push({ discordId, ok: false, error: "Auto-action interdite" });
      continue;
    }

    const { data: target, error: targetError } = await supabase
      .from("users")
      .select("discord_id, username, role")
      .eq("discord_id", discordId)
      .maybeSingle();

    if (targetError || !target) {
      results.push({ discordId, ok: false, error: "Compte introuvable" });
      continue;
    }

    const targetRole = resolveEffectiveRole(target.discord_id, target.role);
    if (caller.role === "staff" && targetRole !== "user") {
      results.push({ discordId, ok: false, error: "Permissions insuffisantes" });
      continue;
    }

    let payload: Record<string, unknown>;
    if (body.action === "role") {
      payload = { role: body.role, updated_at: now };
    } else if (body.action === "ban") {
      payload = {
        is_banned: true,
        ban_reason: formatTimedBanReason(cleanBulkReason, durationMs, expiresAt, "Administration"),
        banned_at: now,
        banned_by: caller.session?.discordId,
        force_logout_at: now,
        updated_at: now,
      };
    } else if (body.action === "unban") {
      payload = {
        is_banned: false,
        ban_reason: null,
        banned_at: null,
        banned_by: null,
        force_logout_at: null,
        updated_at: now,
      };
    } else {
      payload = { force_logout_at: now, updated_at: now };
    }

    const { error } = await supabase.from("users").update(payload).eq("discord_id", discordId);
    if (error) {
      results.push({ discordId, ok: false, error: error.message });
    } else {
      if (body.action === "ban") {
        await registerBanShield({
          discordId,
          username: target.username,
          reason: cleanBulkReason,
          bannedBy: actorName,
          startedAt: now,
          expiresAt,
          durationLabel,
        });
        await recordManualAdminSuspension({
          discordId,
          username: target.username ?? discordId,
          durationMs,
          startedAt: now,
          expiresAt,
          durationLabel,
          reason: cleanBulkReason,
          actorName,
        });
      } else if (body.action === "unban") {
        await liftBanShield({ discordId }, actorName);
        await clearModerationSuspensionsForUser(discordId, actorName);
      }
      results.push({ discordId, ok: true });
    }
  }

  const succeeded = results.filter((item) => item.ok).length;
  const failed = results.length - succeeded;

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName,
    actorRole: caller.role,
    action: `bulk:${body.action}`,
    target: `${uniqueIds.length} comptes`,
    details: `Action groupée ${body.action} : ${succeeded} réussi(s), ${failed} ignoré(s)`,
    severity: failed > 0 ? "warning" : "success",
  });

  return json({ ok: true, action: body.action, succeeded, failed, results });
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
  const allowed = ["maintenance", "technical_issue", "update", "security", "custom"] as const;
  const reasonType =
    body.reasonType && (allowed as readonly string[]).includes(body.reasonType)
      ? body.reasonType
      : "maintenance";
  const title = body.reasonTitle?.trim().slice(0, 140) || "Site en maintenance";
  const message =
    body.reasonMessage?.trim().slice(0, 600) || "Nocturia est temporairement indisponible.";
  const updatedAt = new Date().toISOString();

  SITE_STATUS_MEMORY = {
    isLocked: body.isLocked === true,
    reasonType,
    reasonTitle: title,
    reasonMessage: message,
    updatedAt,
  };

  const supabase = getOptionalSupabaseServer();
  let storage: "supabase" | "memory" = "memory";
  if (supabase) {
    const { error } = await supabase.from("site_status").upsert(
      {
        id: 1,
        is_locked: body.isLocked === true,
        reason_type: reasonType,
        reason_title: title,
        reason_message: message,
        updated_at: updatedAt,
        updated_by: caller.session?.discordId,
      },
      { onConflict: "id" },
    );
    if (error) return json({ ok: false, error: error.message, code: error.code }, 500);
    storage = "supabase";
  }

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: body.isLocked ? "site:lock" : "site:unlock",
    target: "site_status",
    details: body.isLocked
      ? `Site verrouillé (${reasonType}) — ${title}`
      : "Site rouvert au public",
    severity: body.isLocked ? "warning" : "success",
  });

  return json({
    ok: true,
    isLocked: body.isLocked === true,
    siteStatus: SITE_STATUS_MEMORY,
    storage,
  });
}

async function handleModerationGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  const state = await getModerationBotState();
  return json({ ok: true, ...state });
}

async function handleModerationScan(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { discordId?: string } = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text) as { discordId?: string };
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  const singleId = body.discordId ? String(body.discordId).trim() : undefined;
  if (singleId && !/^\d{5,30}$/.test(singleId)) {
    return json({ ok: false, error: "discordId invalide" }, 400);
  }
  const { summary, state } = await runModerationScan({
    trigger: singleId ? "single" : "manual",
    ...(singleId ? { discordId: singleId } : {}),
    actorName: callerActorName(caller),
  });
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: singleId ? "moderation:scan_user" : "moderation:scan_all",
    target: singleId ?? `${summary.scannedCount} comptes`,
    details: `Analyse bot : ${summary.scannedCount} compte(s) inspecté(s), ${summary.flaggedCount} signalement(s), ${summary.suspendedCount} suspension(s) auto`,
    severity: summary.suspendedCount > 0 ? "warning" : "info",
  });
  return json({ ok: true, summary, ...state });
}

async function handleModerationConfigPatch(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  if (caller.role !== "founder") {
    return forbidden("Seul le Fondateur peut modifier la politique du bot de modération");
  }
  let body: Partial<ModerationBotConfig>;
  try {
    body = (await request.json()) as Partial<ModerationBotConfig>;
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ ok: false, error: "Payload de configuration invalide" }, 400);
  }
  const state = await updateModerationBotConfig(body, callerActorName(caller));
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "moderation:config",
    target: "moderation_bot",
    details: `Bot ${state.config.enabled ? "activé" : "désactivé"} · Suspension auto ${state.config.autoSuspend ? "ON" : "OFF"} · Sensibilité ${state.config.sensitivity}`,
    severity: "info",
  });
  return json({ ok: true, ...state });
}

async function handleModerationAlertsReadAll(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  const { updated, state } = await markAllModerationAlertsRead(callerActorName(caller));
  return json({ ok: true, updated, ...state });
}

async function handleModerationAlertAction(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: {
    alertId?: string;
    action?: ModerationAlertActionKind;
    durationMs?: number;
    note?: string;
    addToWhitelist?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  const allowedActions: ModerationAlertActionKind[] = [
    "acknowledge",
    "resolve",
    "unsuspend",
    "false_positive",
    "extend",
  ];
  if (!body.alertId || !body.action || !allowedActions.includes(body.action)) {
    return json({ ok: false, error: "Paramètres d'action d'alerte invalides" }, 400);
  }
  const result = await applyModerationAlertAction({
    alertId: String(body.alertId),
    action: body.action,
    actorName: callerActorName(caller),
    actorId: caller.session?.discordId ?? "unknown",
    ...(body.durationMs !== undefined ? { durationMs: body.durationMs } : {}),
    ...(body.note !== undefined ? { note: body.note } : {}),
    addToWhitelist: body.addToWhitelist === true && caller.role === "founder",
  });
  if (!result.ok) {
    return json({ ok: false, error: result.error }, result.status);
  }
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: `moderation:alert_${body.action}`,
    target: result.alert.discordId,
    details: `Alerte ${result.alert.username} : ${body.action}${body.action === "extend" ? ` (${result.alert.durationLabel})` : ""}`,
    severity: body.action === "extend" ? "warning" : "success",
  });
  return json({ ok: true, alert: result.alert, ...result.state });
}

async function handleModerationTimedSuspend(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { discordId?: string; durationMs?: number; reason?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body.discordId || typeof body.durationMs !== "number") {
    return json({ ok: false, error: "discordId et durationMs requis" }, 400);
  }
  const result = await manualTimedSuspendFromBot({
    discordId: String(body.discordId).trim(),
    durationMs: body.durationMs,
    ...(body.reason !== undefined ? { reason: body.reason } : {}),
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
  });
  if (!result.ok) {
    return json({ ok: false, error: result.error }, result.status);
  }
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "moderation:timed_suspend",
    target: result.alert.discordId,
    details: `Suspension temporaire (${result.alert.durationLabel}) sur ${result.alert.username} — ${result.alert.summary}`,
    severity: "error",
  });
  return json({ ok: true, alert: result.alert, ...result.state });
}

async function handleModerationUnsuspend(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { discordId?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body.discordId) {
    return json({ ok: false, error: "discordId requis" }, 400);
  }
  const result = await unsuspendUserFromModeration({
    discordId: String(body.discordId).trim(),
    actorName: callerActorName(caller),
  });
  if (!result.ok) {
    return json({ ok: false, error: result.error }, result.status);
  }
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "moderation:unsuspend",
    target: String(body.discordId).trim(),
    details: `Suspension arrêtée manuellement pour ${String(body.discordId).trim()}`,
    severity: "success",
  });
  return json({ ok: true, ...result.state });
}

async function handleModerationAiUnsuspend(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { suspensionId?: string; discordId?: string; ip?: string; clientKey?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }
  if (!body.suspensionId && !body.discordId && !body.ip && !body.clientKey) {
    return json({ ok: false, error: "Identifiant de suspension IA requis" }, 400);
  }
  const actorName = callerActorName(caller);
  const result = await liftAiSuspension({
    suspensionId: body.suspensionId ?? null,
    discordId: body.discordId ?? null,
    ip: body.ip ?? null,
    clientKey: body.clientKey ?? null,
    actorName,
  });
  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName,
    actorRole: caller.role,
    action: "moderation:ai_unsuspend",
    target: String(body.discordId || body.ip || body.suspensionId || "ai"),
    details: `Accès IA réactivé manuellement (${result.liftedCount} suspension(s) levée(s))`,
    severity: "success",
  });
  return json({ ok: true, liftedCount: result.liftedCount, ...result.state });
}

async function handleAdminBotsGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  const state = await getAdminBotsState();
  return json({ ok: true, ...state });
}

async function handleAdminBotsRun(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;
  let body: { botId?: unknown } = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text) as { botId?: unknown };
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }

  const rawBotId = body.botId ?? "all";
  let target: "all" | AdminBotId;
  if (rawBotId === "all") {
    target = "all";
  } else if (isValidAdminBotId(rawBotId)) {
    target = rawBotId;
  } else {
    return json({ ok: false, error: "Identifiant de bot inconnu" }, 400);
  }

  const { ranBotIds, state } = await runAdminBots({
    botId: target,
    actorName: callerActorName(caller),
    requestOrigin: new URL(request.url).origin,
  });

  const criticalBots = ranBotIds.filter(
    (id) => state.reports[id]?.status === "critical" || state.reports[id]?.status === "error",
  ).length;
  const warningBots = ranBotIds.filter((id) => state.reports[id]?.status === "warning").length;

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: target === "all" ? "bots:run_all" : `bots:run_${target}`,
    target: target === "all" ? "7 bots" : target,
    details:
      target === "all"
        ? `Exécution des 7 bots : ${state.totals.okCount} OK, ${state.totals.warningCount} vigilance(s), ${state.totals.criticalCount} critique(s)`
        : `Bot ${target} exécuté : ${state.reports[target]?.summary ?? "terminé"}`,
    severity: criticalBots > 0 ? "error" : warningBots > 0 ? "warning" : "info",
  });

  return json({ ok: true, ranBotIds, ...state });
}

async function handleBansGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  const data = await listBanShieldRecords();
  return json({ ok: true, ...data });
}

async function handleBanIpPost(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;

  let body: {
    ip?: string;
    discordId?: string;
    reason?: string;
    durationHours?: number | null;
  };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }

  const normalizedIp = body.ip ? normalizeIpAddress(body.ip) : null;
  const discordId = body.discordId?.trim() || null;
  if (!normalizedIp && !discordId) {
    return json({ ok: false, error: "Adresse IP valide ou identifiant Discord requis" }, 400);
  }
  if (discordId === OWNER_DISCORD_ID) {
    return forbidden("Le compte Fondateur principal est protégé");
  }
  if (discordId && caller.role !== "founder") {
    const supabaseCheck = getOptionalSupabaseServer();
    if (supabaseCheck) {
      const { data: targetUser } = await supabaseCheck
        .from("users")
        .select("role")
        .eq("discord_id", discordId)
        .maybeSingle();
      const targetRole = resolveEffectiveRole(discordId, targetUser?.role);
      if (targetRole === "founder" || targetRole === "staff") {
        return forbidden("Seul un Fondateur peut sanctionner un membre du Staff ou un Fondateur");
      }
    }
  }

  const hours =
    typeof body.durationHours === "number" &&
    Number.isFinite(body.durationHours) &&
    body.durationHours > 0
      ? Math.min(24 * 365, body.durationHours)
      : null;
  const nowMs = Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const expiresAt = hours ? new Date(nowMs + hours * 3_600_000).toISOString() : null;
  const durationLabel = hours ? `${hours} heure${hours > 1 ? "s" : ""}` : "Permanente";
  const reason =
    (body.reason ?? "").trim().slice(0, 300) || "Bannissement réseau / anti-contournement";

  const { record } = await registerBanShield({
    discordId,
    ips: normalizedIp ? [normalizedIp] : [],
    reason,
    bannedBy: callerActorName(caller),
    startedAt,
    expiresAt,
    durationLabel,
  });

  if (discordId) {
    const durationMs = hours ? hours * HOUR_MS : 0;
    const formattedReason = formatTimedBanReason(reason, durationMs, expiresAt, "Administration");
    const supabase = getOptionalSupabaseServer();
    if (supabase) {
      await supabase
        .from("users")
        .update({
          is_banned: true,
          ban_reason: formattedReason,
          banned_at: startedAt,
          banned_by: caller.session?.discordId ?? "admin",
          force_logout_at: startedAt,
          updated_at: startedAt,
        })
        .eq("discord_id", discordId)
        .neq("role", "founder");
    }
    await recordManualAdminSuspension({
      discordId,
      username: record?.username ?? discordId,
      durationMs,
      startedAt,
      expiresAt,
      durationLabel,
      reason,
      actorName: callerActorName(caller),
    });
  }

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName: callerActorName(caller),
    actorRole: caller.role,
    action: "security:ip_ban",
    target: normalizedIp ?? discordId ?? "unknown",
    details: `Bannissement IP/Empreinte (${durationLabel}) — ${reason}`,
    severity: "error",
  });

  const data = await listBanShieldRecords();
  return json({ ok: true, record, ...data });
}

async function handleBanLiftPost(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;

  let body: { recordId?: string; discordId?: string; ip?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }

  if (!body.recordId && !body.discordId && !body.ip) {
    return json({ ok: false, error: "Identifiant de règle, discordId ou IP requis" }, 400);
  }

  // If recordId has an attached discordId, unban the Supabase user too
  const before = await listBanShieldRecords();
  const targetRecord = body.recordId
    ? before.records.find((r) => r.id === body.recordId)
    : body.discordId
      ? before.records.find((r) => r.discordId === body.discordId)
      : undefined;

  const { removedCount, removedRecords } = await liftBanShield(
    {
      ...(body.recordId !== undefined ? { recordId: body.recordId } : {}),
      ...(body.discordId !== undefined ? { discordId: body.discordId } : {}),
      ...(body.ip !== undefined ? { ip: body.ip } : {}),
    },
    callerActorName(caller),
  );

  const discordIdsToUnban = new Set<string>();
  if (body.discordId?.trim()) discordIdsToUnban.add(body.discordId.trim());
  if (targetRecord?.discordId) discordIdsToUnban.add(targetRecord.discordId);
  for (const rec of removedRecords) {
    if (rec.discordId) discordIdsToUnban.add(rec.discordId);
  }

  const supabase = getOptionalSupabaseServer();
  const actorName = callerActorName(caller);
  for (const uid of discordIdsToUnban) {
    if (uid === OWNER_DISCORD_ID) continue;
    if (supabase) {
      const { error } = await supabase
        .from("users")
        .update({
          is_banned: false,
          ban_reason: null,
          banned_at: null,
          banned_by: null,
          force_logout_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("discord_id", uid);
      if (error) {
        return json({ ok: false, error: error.message, code: error.code }, 500);
      }
    }
    await clearModerationSuspensionsForUser(uid, actorName);
  }

  pushAudit({
    actorId: caller.session?.discordId ?? "unknown",
    actorName,
    actorRole: caller.role,
    action: "security:ip_unban",
    target: [...discordIdsToUnban][0] ?? body.ip ?? body.recordId ?? "rule",
    details: `Levée du bannissement réseau/empreinte (${removedCount} règle(s))`,
    severity: "success",
  });

  const data = await listBanShieldRecords();
  return json({ ok: true, removedCount, ...data });
}

async function handleMultiAgentStateGet(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;
  return json({ ok: true, snapshot: getMultiAgentSnapshot() });
}

async function handleMultiAgentStream(request: Request) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
        }
      };

      send({ type: "snapshot", snapshot: getMultiAgentSnapshot() });

      const unsubscribe = subscribeMultiAgentEvents((event) => {
        send(event);
      });

      const heartbeat = setInterval(() => {
        send({ type: "heartbeat", at: new Date().toISOString() });
      }, 15_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* Stream already closed */
        }
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

async function handleMultiAgentControlPost(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;

  let body: { action?: string; scenarioId?: string; crisisId?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }

  const actorName = callerActorName(caller);
  const action = String(body.action ?? "");

  if (action === "start_all") {
    const result = await startAllAgentsCycle(actorName);
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: "agents:start_all",
      target: `${result.scheduled} agents`,
      details: `Cycle multi-agents lancé (${result.scheduled} agents, plafond 40 RPM)`,
      severity: "info",
    });
    return json({ ok: true, scheduled: result.scheduled, snapshot: getMultiAgentSnapshot() });
  }

  if (action === "pause_all") {
    const snapshot = pauseAllAgents();
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: "agents:pause_all",
      target: "multi_agents",
      details: "Pause globale activée sur les 22 agents IA",
      severity: "warning",
    });
    return json({ ok: true, snapshot });
  }

  if (action === "resume_all") {
    const snapshot = resumeAllAgents();
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: "agents:resume_all",
      target: "multi_agents",
      details: "Reprise globale des 22 agents IA",
      severity: "success",
    });
    return json({ ok: true, snapshot });
  }

  if (action === "purge_queue") {
    const { purged, snapshot } = purgeMultiAgentQueue();
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: "agents:purge_queue",
      target: "rpm_queue",
      details: `File d'attente 40 RPM purgée (${purged} tâche(s) annulée(s))`,
      severity: "warning",
    });
    return json({ ok: true, purged, snapshot });
  }

  if (action === "run_scenario") {
    const allowedScenarios: CollaborativeScenarioId[] = [
      "veille_to_gateway",
      "supervisor_debate",
      "security_bubble_audit",
    ];
    const scenarioId = body.scenarioId as CollaborativeScenarioId;
    if (!allowedScenarios.includes(scenarioId)) {
      return json({ ok: false, error: "Scénario collaboratif inconnu" }, 400);
    }
    const result = await runCollaborativeScenario(scenarioId, actorName);
    if (!result.ok) return json({ ok: false, error: result.error }, 409);
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: `agents:scenario_${scenarioId}`,
      target: scenarioId,
      details: `Scénario collaboratif exécuté (${result.stepsRun} étape(s))`,
      severity: "info",
    });
    return json({ ok: true, stepsRun: result.stepsRun, snapshot: getMultiAgentSnapshot() });
  }

  if (action === "run_crisis") {
    const crisisId = String(body.crisisId ?? "");
    if (!isValidCrisisScenarioId(crisisId)) {
      return json({ ok: false, error: "Simulation de crise inconnue" }, 400);
    }
    const result = await runCrisisSimulation(crisisId, actorName, { sync: false });
    if (!result.ok) return json({ ok: false, error: result.error }, 409);
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: `agents:crisis_${crisisId}`,
      target: crisisId,
      details: `Simulation de crise autonome lancée : ${result.crisisRun.title} (${result.crisisRun.totalSteps} étapes)`,
      severity: result.crisisRun.severity === "critical" ? "warning" : "info",
    });
    return json({ ok: true, crisisRun: result.crisisRun, snapshot: getMultiAgentSnapshot() });
  }

  return json({ ok: false, error: "Action de contrôle multi-agents invalide" }, 400);
}

async function handleMultiAgentNodePost(request: Request) {
  const { caller, response } = await requireAdmin(request);
  if (response) return response;

  let body: { agentId?: string; action?: string; customTask?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Body JSON invalide" }, 400);
  }

  const agentId = String(body.agentId ?? "").trim();
  const def = getMultiAgentDefinition(agentId);
  if (!def) {
    return json({ ok: false, error: "Identifiant d'agent inconnu" }, 400);
  }

  const actorName = callerActorName(caller);
  const action = String(body.action ?? "");

  if (action === "pause" || action === "resume") {
    const res = setSingleAgentPaused(agentId, action === "pause");
    if (!res.ok) return json({ ok: false, error: res.error }, 400);
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: `agents:node_${action}`,
      target: agentId,
      details: `${def.name} ${action === "pause" ? "mis en pause" : "réactivé"}`,
      severity: "info",
    });
    return json({ ok: true, state: res.state, snapshot: getMultiAgentSnapshot() });
  }

  if (action === "trigger" || action === "debate") {
    const safeTask =
      typeof body.customTask === "string" ? body.customTask.trim().slice(0, 240) : undefined;
    const res = await triggerAgentTask({
      agentId,
      actorName,
      ...(safeTask ? { customTask: safeTask } : {}),
      priority: action === "debate" ? "critical" : "high",
      forceDebate: action === "debate",
      allowChainedHandoff: action === "trigger",
    });
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    pushAudit({
      actorId: caller.session?.discordId ?? "unknown",
      actorName,
      actorRole: caller.role,
      action: action === "debate" ? "agents:node_debate" : "agents:node_trigger",
      target: agentId,
      details: `${def.name} exécuté${action === "debate" ? " (débat Superviseur)" : ""}`,
      severity: "info",
    });
    return json({ ok: true, message: res.message, snapshot: getMultiAgentSnapshot() });
  }

  return json({ ok: false, error: "Action d'agent invalide" }, 400);
}

export async function handleAdminRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== "/api/site/status" && path !== "/api/site/config" && !path.startsWith("/api/admin/"))
    return null;
  try {
    if (path === "/api/site/status") return await handleSiteStatus(request);
    if (path === "/api/site/config") return await handleSiteConfig(request);
    if (path === "/api/admin/health") {
      if (request.method === "GET") return await handleHealth(request);
      if (request.method === "DELETE") return await handleResetHealth(request);
    }
    if (path === "/api/admin/stats" && request.method === "GET") return await handleStats(request);
    if (path === "/api/admin/analytics" && request.method === "GET")
      return await handleAnalytics(request);
    if (path === "/api/admin/config") {
      if (request.method === "GET") return await handleConfigGet(request);
      if (request.method === "PUT") return await handleConfigPut(request);
    }
    if (path === "/api/admin/config/preset" && request.method === "POST")
      return await handleConfigPreset(request);
    if (path === "/api/admin/audit") {
      if (request.method === "GET") return await handleAuditGet(request);
      if (request.method === "DELETE") return await handleAuditClear(request);
    }
    if (path === "/api/admin/logs") {
      if (request.method === "GET") return await handleSiteLogsGet(request);
      if (request.method === "DELETE") return await handleSiteLogsClear(request);
    }
    if (path === "/api/admin/moderation" && request.method === "GET")
      return await handleModerationGet(request);
    if (path === "/api/admin/moderation/scan" && request.method === "POST")
      return await handleModerationScan(request);
    if (path === "/api/admin/moderation/config" && request.method === "PATCH")
      return await handleModerationConfigPatch(request);
    if (path === "/api/admin/moderation/alerts/read-all" && request.method === "POST")
      return await handleModerationAlertsReadAll(request);
    if (path === "/api/admin/moderation/alerts/action" && request.method === "POST")
      return await handleModerationAlertAction(request);
    if (path === "/api/admin/moderation/suspend" && request.method === "POST")
      return await handleModerationTimedSuspend(request);
    if (path === "/api/admin/moderation/unsuspend" && request.method === "POST")
      return await handleModerationUnsuspend(request);
    if (path === "/api/admin/moderation/ai-unsuspend" && request.method === "POST")
      return await handleModerationAiUnsuspend(request);
    if (path === "/api/admin/bots" && request.method === "GET")
      return await handleAdminBotsGet(request);
    if (path === "/api/admin/bots/run" && request.method === "POST")
      return await handleAdminBotsRun(request);
    if (path === "/api/admin/bulk" && request.method === "POST")
      return await handleBulkAction(request);
    if (path === "/api/admin/site-status" && request.method === "PUT")
      return await handleSiteStatusUpdate(request);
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
    if (path === "/api/admin/bans" && request.method === "GET") return await handleBansGet(request);
    if (path === "/api/admin/bans" && request.method === "POST")
      return await handleBanIpPost(request);
    if (path === "/api/admin/bans/lift" && request.method === "POST")
      return await handleBanLiftPost(request);
    if (path === "/api/admin/agents/state" && request.method === "GET")
      return await handleMultiAgentStateGet(request);
    if (path === "/api/admin/agents/stream" && request.method === "GET")
      return await handleMultiAgentStream(request);
    if (path === "/api/admin/agents/control" && request.method === "POST")
      return await handleMultiAgentControlPost(request);
    if (path === "/api/admin/agents/node" && request.method === "POST")
      return await handleMultiAgentNodePost(request);
    return json({ ok: false, error: "Méthode non autorisée" }, 405);
  } catch (error) {
    console.error("[Admin Routes] Erreur inattendue:", error);
    return json({ ok: false, error: "Erreur interne" }, 500);
  }
}
