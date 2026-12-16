import { OWNER_DISCORD_ID, type AdminRole, type SiteActivityLogEntry } from "./admin-features";
import { loadPersistedModerationBlob, savePersistedModerationBlob } from "./admin-config.server";
import { buildDiscordAvatarUrl } from "./discord-avatar";
import {
  DEFAULT_MODERATION_CONFIG,
  HOUR_MS,
  evaluateUserBehavior,
  formatDurationLabel,
  formatTimedBanReason,
  getProtectedAccountReason,
  isTimedSuspensionExpired,
  parseTimedSuspension,
  sanitizeModerationConfig,
  type ActiveBotSuspension,
  type ModerationAlert,
  type ModerationBotConfig,
  type ModerationBotStatePayload,
  type ModerationEvaluation,
  type ModerationUserInput,
} from "./moderation-bot";
import { logSiteActivity, readSiteActivityLogs } from "./site-logger.server";
import { getOptionalSupabaseServer } from "./supabase.server";
import { liftBanShield, registerBanShield } from "./ip-ban.server";
import {
  AI_WARNING_SUSPENSION_THRESHOLD,
  AI_WARNING_WINDOW_MS,
  AI_WARNING_ESCALATION_DURATION_MS,
  buildAiSafetyNoticeFromAssessment,
  isActiveAiSuspension,
  type ActiveAiSuspension,
  type AiAccessStatusPayload,
  type AiSafetyAssessment,
  type AiSafetyIncident,
  type AiSafetyNotice,
} from "./ai-safety";

interface ModerationPersistedStore {
  config: ModerationBotConfig;
  alerts: ModerationAlert[];
  activeSuspensions: ActiveBotSuspension[];
  aiIncidents: AiSafetyIncident[];
  activeAiSuspensions: ActiveAiSuspension[];
  offenseCounts: Record<string, number>;
  manualUnbanAt: Record<string, string>;
  aiUnbanAt: Record<string, string>;
  lastScanAt: string | null;
  lastScanTrigger: "manual" | "auto" | "single" | null;
}

const MAX_STORED_ALERTS = 150;
const PASSIVE_SCAN_COOLDOWN_MS = 15_000;
const MODERATION_REFRESH_TTL_MS = 2000;
const DISCORD_EPOCH = 1420070400000n;

let hydrated = false;
let lastHydratedAtMs = 0;
let storageMode: "supabase" | "memory" = "memory";
let store: ModerationPersistedStore = createEmptyStore();
let lastEvaluationsCache: ModerationEvaluation[] = [];
const passiveCooldownByUser = new Map<string, number>();

function createEmptyStore(): ModerationPersistedStore {
  return {
    config: { ...DEFAULT_MODERATION_CONFIG, whitelistUserIds: [] },
    alerts: [],
    activeSuspensions: [],
    aiIncidents: [],
    activeAiSuspensions: [],
    offenseCounts: {},
    manualUnbanAt: {},
    aiUnbanAt: {},
    lastScanAt: null,
    lastScanTrigger: null,
  };
}

export function resetModerationBotStateForTests(): void {
  hydrated = false;
  lastHydratedAtMs = 0;
  storageMode = "memory";
  store = createEmptyStore();
  lastEvaluationsCache = [];
  passiveCooldownByUser.clear();
}

function getDiscordCreatedAtIso(discordId: string): string | null {
  try {
    if (!/^\d{5,30}$/.test(discordId)) return null;
    const ms = Number((BigInt(discordId) >> 22n) + DISCORD_EPOCH);
    if (!Number.isFinite(ms) || ms <= 0) return null;
    return new Date(ms).toISOString();
  } catch {
    return null;
  }
}

function resolveRole(discordId: string, rawRole: unknown): AdminRole {
  if (discordId === OWNER_DISCORD_ID) return "founder";
  if (rawRole === "founder" || rawRole === "staff") return rawRole;
  return "user";
}

function hydrateFromBlob(blob: Record<string, unknown> | null): void {
  if (!blob) return;
  const config = sanitizeModerationConfig(
    blob["config"] as Partial<ModerationBotConfig> | undefined,
  );
  const alerts = Array.isArray(blob["alerts"])
    ? (blob["alerts"] as ModerationAlert[]).slice(0, MAX_STORED_ALERTS)
    : [];
  const activeSuspensions = Array.isArray(blob["activeSuspensions"])
    ? (blob["activeSuspensions"] as ActiveBotSuspension[]).slice(0, 200)
    : [];
  const rawOffenses =
    blob["offenseCounts"] &&
    typeof blob["offenseCounts"] === "object" &&
    !Array.isArray(blob["offenseCounts"])
      ? (blob["offenseCounts"] as Record<string, unknown>)
      : {};
  const offenseCounts: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawOffenses)) {
    if (
      /^\d{5,30}$/.test(key) &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    ) {
      offenseCounts[key] = Math.min(100, Math.floor(value));
    }
  }
  const rawManualUnbanAt =
    blob["manualUnbanAt"] &&
    typeof blob["manualUnbanAt"] === "object" &&
    !Array.isArray(blob["manualUnbanAt"])
      ? (blob["manualUnbanAt"] as Record<string, unknown>)
      : {};
  const manualUnbanAt: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawManualUnbanAt)) {
    if (/^\d{5,30}$/.test(key) && typeof value === "string" && Number.isFinite(Date.parse(value))) {
      manualUnbanAt[key] = value;
    }
  }
  const aiIncidents = Array.isArray(blob["aiIncidents"])
    ? (blob["aiIncidents"] as AiSafetyIncident[]).slice(0, MAX_STORED_ALERTS)
    : [];
  const activeAiSuspensions = Array.isArray(blob["activeAiSuspensions"])
    ? (blob["activeAiSuspensions"] as ActiveAiSuspension[]).slice(0, 200)
    : [];
  const rawAiUnbanAt =
    blob["aiUnbanAt"] && typeof blob["aiUnbanAt"] === "object" && !Array.isArray(blob["aiUnbanAt"])
      ? (blob["aiUnbanAt"] as Record<string, unknown>)
      : {};
  const aiUnbanAt: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawAiUnbanAt)) {
    if (key.length > 0 && typeof value === "string" && Number.isFinite(Date.parse(value))) {
      aiUnbanAt[key] = value;
    }
  }
  const lastScanAt = typeof blob["lastScanAt"] === "string" ? blob["lastScanAt"] : null;
  const rawTrigger = blob["lastScanTrigger"];
  const lastScanTrigger =
    rawTrigger === "manual" || rawTrigger === "auto" || rawTrigger === "single" ? rawTrigger : null;

  store = {
    config,
    alerts,
    activeSuspensions,
    aiIncidents,
    activeAiSuspensions,
    offenseCounts,
    manualUnbanAt,
    aiUnbanAt,
    lastScanAt,
    lastScanTrigger,
  };
}

async function ensureHydrated(options?: { force?: boolean }): Promise<void> {
  const nowMs = Date.now();
  if (!options?.force && hydrated && nowMs - lastHydratedAtMs < MODERATION_REFRESH_TTL_MS) {
    return;
  }
  const { blob, storage } = await loadPersistedModerationBlob(
    options?.force !== undefined ? { force: options.force } : undefined,
  );
  storageMode = storage;
  if (blob) {
    hydrateFromBlob(blob);
  } else if (storage === "supabase") {
    store = createEmptyStore();
  }
  hydrated = true;
  lastHydratedAtMs = Date.now();
}

async function persistStore(actorName?: string): Promise<void> {
  const status = await savePersistedModerationBlob(
    {
      config: store.config,
      alerts: store.alerts.slice(0, MAX_STORED_ALERTS),
      activeSuspensions: store.activeSuspensions.slice(0, 200),
      aiIncidents: store.aiIncidents.slice(0, MAX_STORED_ALERTS),
      activeAiSuspensions: store.activeAiSuspensions.slice(0, 200),
      offenseCounts: store.offenseCounts,
      manualUnbanAt: store.manualUnbanAt,
      aiUnbanAt: store.aiUnbanAt,
      lastScanAt: store.lastScanAt,
      lastScanTrigger: store.lastScanTrigger,
    },
    actorName,
  );
  storageMode = status.persisted ? "supabase" : "memory";
}

async function applyUserBanInDb(params: {
  discordId: string;
  reason: string;
  actorId: string;
}): Promise<boolean> {
  if (params.discordId === OWNER_DISCORD_ID) return false;
  const supabase = getOptionalSupabaseServer();
  const parsed = parseTimedSuspension(params.reason);
  if (supabase) {
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from("users")
      .update({
        is_banned: true,
        ban_reason: params.reason.slice(0, 300),
        banned_at: nowIso,
        banned_by: params.actorId,
        force_logout_at: nowIso,
        updated_at: nowIso,
      })
      .eq("discord_id", params.discordId)
      .neq("role", "founder");
    if (error) {
      console.error("[Moderation Bot] Échec suspension utilisateur:", error.message);
      return false;
    }
  }
  await registerBanShield({
    discordId: params.discordId,
    reason: parsed.cleanReason || "Suspension automatique",
    bannedBy: params.actorId,
    expiresAt: parsed.expiresAt,
    durationLabel: parsed.durationLabel,
  });
  return true;
}

async function liftUserBanInDb(discordId: string, actorName = "Bot Modération"): Promise<boolean> {
  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from("users")
      .update({
        is_banned: false,
        ban_reason: null,
        banned_at: null,
        banned_by: null,
        force_logout_at: null,
        updated_at: nowIso,
      })
      .eq("discord_id", discordId);
    if (error) {
      console.error("[Moderation Bot] Échec levée suspension:", error.message);
      return false;
    }
  }
  await liftBanShield({ discordId }, actorName);
  return true;
}

export async function recordManualAdminSuspension(params: {
  discordId: string;
  username: string;
  durationMs: number | null;
  startedAt: string;
  expiresAt: string | null;
  durationLabel: string;
  reason: string;
  actorName: string;
}): Promise<void> {
  if (!params.discordId || params.discordId === OWNER_DISCORD_ID) return;
  await ensureHydrated({ force: true });

  store.activeSuspensions = store.activeSuspensions.filter(
    (item) => item.discordId !== params.discordId,
  );
  store.activeSuspensions.unshift({
    discordId: params.discordId,
    username: params.username || params.discordId,
    alertId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    startedAt: params.startedAt,
    expiresAt: params.expiresAt,
    durationMs: params.durationMs,
    durationLabel: params.durationLabel,
    reason: params.reason,
  });
  store.activeSuspensions = store.activeSuspensions.slice(0, 200);

  const cachedEval = lastEvaluationsCache.find((e) => e.discordId === params.discordId);
  if (cachedEval) {
    cachedEval.isCurrentlyBanned = true;
  }

  await persistStore(params.actorName);
}

export async function clearModerationSuspensionsForUser(
  discordId: string,
  actorName: string,
): Promise<boolean> {
  if (!discordId) return false;
  await ensureHydrated({ force: true });

  const nowIso = new Date().toISOString();
  let changed = false;

  const nextSuspensions = store.activeSuspensions.filter((item) => item.discordId !== discordId);
  if (nextSuspensions.length !== store.activeSuspensions.length) {
    store.activeSuspensions = nextSuspensions;
    changed = true;
  }

  const nextAiSuspensions = store.activeAiSuspensions.filter(
    (item) => item.discordId !== discordId,
  );
  if (nextAiSuspensions.length !== store.activeAiSuspensions.length) {
    store.activeAiSuspensions = nextAiSuspensions;
    store.aiUnbanAt[discordId] = nowIso;
    changed = true;
  }

  for (const alert of store.alerts) {
    if (
      alert.discordId === discordId &&
      (alert.status === "active" || alert.status === "acknowledged")
    ) {
      alert.read = true;
      alert.status = "resolved";
      alert.resolvedBy = actorName;
      alert.resolvedAt = nowIso;
      alert.resolutionNote = `Suspension arrêtée manuellement par ${actorName}`;
      alert.updatedAt = nowIso;
      changed = true;
    }
  }

  const cachedEval = lastEvaluationsCache.find((e) => e.discordId === discordId);
  if (cachedEval && cachedEval.isCurrentlyBanned) {
    cachedEval.isCurrentlyBanned = false;
    changed = true;
  }

  if (changed) {
    store.manualUnbanAt[discordId] = nowIso;
    await persistStore(actorName);
  }
  return changed;
}

export async function unsuspendUserFromModeration(params: {
  discordId: string;
  actorName: string;
}): Promise<
  { ok: true; state: ModerationBotStatePayload } | { ok: false; error: string; status: number }
> {
  const discordId = params.discordId.trim();
  if (!/^\d{5,30}$/.test(discordId)) {
    return { ok: false, error: "discordId invalide", status: 400 };
  }
  await ensureHydrated({ force: true });
  const lifted = await liftUserBanInDb(discordId, params.actorName);
  if (!lifted) {
    return {
      ok: false,
      error: "Impossible de lever la suspension en base de données",
      status: 500,
    };
  }
  const cleared = await clearModerationSuspensionsForUser(discordId, params.actorName);
  if (!cleared) {
    store.manualUnbanAt[discordId] = new Date().toISOString();
    await persistStore(params.actorName);
  }
  return { ok: true, state: buildModerationStatePayload() };
}

export async function sweepExpiredBotSuspensions(): Promise<number> {
  await ensureHydrated({ force: true });
  const nowMs = Date.now();
  let liftedCount = 0;

  const remaining: ActiveBotSuspension[] = [];
  for (const item of store.activeSuspensions) {
    if (
      item.expiresAt &&
      Number.isFinite(Date.parse(item.expiresAt)) &&
      nowMs >= Date.parse(item.expiresAt)
    ) {
      await liftUserBanInDb(item.discordId);
      liftedCount += 1;
      const matchingAlert = store.alerts.find((a) => a.id === item.alertId);
      if (matchingAlert && matchingAlert.status !== "false_positive") {
        matchingAlert.status = "expired";
        matchingAlert.updatedAt = new Date(nowMs).toISOString();
      }
      logSiteActivity({
        category: "admin",
        level: "info",
        eventType: "moderation:auto_unban",
        userId: item.discordId,
        username: item.username,
        path: "/api/admin/moderation",
        method: "SYSTEM",
        statusCode: 200,
        details: `Fin automatique de la suspension (${item.durationLabel}) pour ${item.username}`,
      });
    } else {
      remaining.push(item);
    }
  }
  store.activeSuspensions = remaining;

  const remainingAi: ActiveAiSuspension[] = [];
  for (const aiItem of store.activeAiSuspensions) {
    if (!isActiveAiSuspension(aiItem, nowMs)) {
      liftedCount += 1;
      if (aiItem.alertId) {
        const matchingAlert = store.alerts.find((a) => a.id === aiItem.alertId);
        if (matchingAlert && matchingAlert.status === "active") {
          matchingAlert.status = "expired";
          matchingAlert.updatedAt = new Date(nowMs).toISOString();
        }
      }
      logSiteActivity({
        category: "ai",
        level: "info",
        eventType: "moderation:ai_auto_unban",
        userId: aiItem.discordId,
        username: aiItem.username,
        path: "/api/ai/chat",
        method: "SYSTEM",
        statusCode: 200,
        details: `Fin automatique de la suspension IA (${aiItem.durationLabel}) pour ${aiItem.username}`,
      });
    } else {
      remainingAi.push(aiItem);
    }
  }
  store.activeAiSuspensions = remainingAi;

  // Also check Supabase directly in case a cold start missed an activeSuspension record
  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    try {
      const { data: bannedUsers } = await supabase
        .from("users")
        .select("discord_id, username, ban_reason")
        .eq("is_banned", true)
        .limit(200);
      for (const row of bannedUsers ?? []) {
        if (isTimedSuspensionExpired(row.ban_reason, nowMs)) {
          await liftUserBanInDb(row.discord_id);
          liftedCount += 1;
          logSiteActivity({
            category: "admin",
            level: "info",
            eventType: "moderation:auto_unban",
            userId: row.discord_id,
            username: row.username,
            path: "/api/admin/moderation",
            method: "SYSTEM",
            statusCode: 200,
            details: `Suspension temporaire expirée levée automatiquement pour ${row.username ?? row.discord_id}`,
          });
        }
      }
    } catch {
      /* Ignorer si indisponible */
    }
  }

  if (liftedCount > 0) {
    await persistStore("Bot Modération");
  }
  return liftedCount;
}

async function fetchUsersForAnalysis(
  logs: SiteActivityLogEntry[],
  singleDiscordId?: string,
): Promise<ModerationUserInput[]> {
  const supabase = getOptionalSupabaseServer();
  const activeSuspendedIds = new Set(store.activeSuspensions.map((s) => s.discordId));

  if (supabase) {
    let query = supabase
      .from("users")
      .select(
        "discord_id, username, avatar, role, created_at, last_login_at, is_banned, ban_reason",
      )
      .limit(300);
    if (singleDiscordId) {
      query = query.eq("discord_id", singleDiscordId);
    }
    const { data: usersRows, error } = await query;
    if (!error && Array.isArray(usersRows)) {
      const userIds = usersRows.map((u) => u.discord_id);
      const profileCounts = new Map<string, number>();

      if (userIds.length > 0) {
        const { data: profilesRows } = await supabase
          .from("profiles")
          .select("user_id")
          .in("user_id", userIds)
          .limit(2000);
        for (const p of profilesRows ?? []) {
          const uid = String(p.user_id ?? "");
          if (uid) profileCounts.set(uid, (profileCounts.get(uid) ?? 0) + 1);
        }
      }

      return usersRows.map((row) => ({
        discordId: row.discord_id,
        username: row.username ?? row.discord_id,
        avatar: buildDiscordAvatarUrl(row.discord_id, row.avatar, 128),
        role: resolveRole(row.discord_id, row.role),
        discordCreatedAt: getDiscordCreatedAtIso(row.discord_id),
        createdAt: row.created_at ?? null,
        lastLoginAt: row.last_login_at ?? null,
        isBanned: Boolean(row.is_banned) || activeSuspendedIds.has(row.discord_id),
        banReason: row.ban_reason ?? null,
        profilesCount: profileCounts.get(row.discord_id) ?? 0,
        priorOffenses: store.offenseCounts[row.discord_id] ?? 0,
        logs,
      }));
    }
  }

  // Fallback when Supabase isn't configured: synthesize candidate users from recent site logs
  const byId = new Map<string, ModerationUserInput>();
  for (const log of logs) {
    if (!log.userId || !/^\d{5,30}$/.test(log.userId)) continue;
    if (singleDiscordId && log.userId !== singleDiscordId) continue;
    if (!byId.has(log.userId)) {
      byId.set(log.userId, {
        discordId: log.userId,
        username: log.username ?? `Utilisateur ${log.userId.slice(-4)}`,
        avatar: null,
        role: resolveRole(log.userId, "user"),
        discordCreatedAt: getDiscordCreatedAtIso(log.userId),
        createdAt: log.createdAt,
        lastLoginAt: log.createdAt,
        isBanned: activeSuspendedIds.has(log.userId),
        banReason: store.activeSuspensions.find((s) => s.discordId === log.userId)?.reason ?? null,
        profilesCount: 1,
        priorOffenses: store.offenseCounts[log.userId] ?? 0,
        logs,
      });
    }
  }

  return [...byId.values()];
}

export function buildModerationStatePayload(): ModerationBotStatePayload {
  const nowMs = Date.now();
  const unreadAlerts = store.alerts.filter((a) => !a.read).length;
  const flaggedAccounts = lastEvaluationsCache.filter(
    (e) => e.shouldFlag || e.riskScore >= 30,
  ).length;
  const falsePositives = store.alerts.filter((a) => a.status === "false_positive").length;
  const activeAiSuspensions = store.activeAiSuspensions.filter((s) =>
    isActiveAiSuspension(s, nowMs),
  );
  const aiDangerCount = store.aiIncidents.filter((i) => i.level === "danger").length;
  const aiWarningCount = store.aiIncidents.filter((i) => i.level === "warning").length;
  const aiAttentionCount = store.aiIncidents.filter((i) => i.level === "attention").length;

  return {
    config: store.config,
    alerts: store.alerts,
    activeSuspensions: store.activeSuspensions,
    aiIncidents: store.aiIncidents,
    activeAiSuspensions,
    evaluations: lastEvaluationsCache,
    lastScanAt: store.lastScanAt,
    lastScanTrigger: store.lastScanTrigger,
    stats: {
      unreadAlerts,
      activeSuspensions: store.activeSuspensions.length,
      totalAlerts: store.alerts.length,
      flaggedAccounts,
      analyzedAccounts: lastEvaluationsCache.length,
      falsePositives,
      aiDangerCount,
      aiWarningCount,
      aiAttentionCount,
      activeAiSuspensions: activeAiSuspensions.length,
    },
    storage: storageMode,
  };
}

export async function getModerationBotState(): Promise<ModerationBotStatePayload> {
  await ensureHydrated({ force: true });
  await sweepExpiredBotSuspensions();

  // If no evaluations cached yet in this process, compute a read-only snapshot without mutating bans
  if (lastEvaluationsCache.length === 0) {
    const { logs } = await readSiteActivityLogs({ limit: 500 });
    const candidates = await fetchUsersForAnalysis(logs);
    lastEvaluationsCache = candidates
      .map((u) => {
        const unbanCutoffIso = store.manualUnbanAt[u.discordId];
        const unbanCutoffMs = unbanCutoffIso ? Date.parse(unbanCutoffIso) : NaN;
        const filtered = Number.isFinite(unbanCutoffMs)
          ? {
              ...u,
              logs: u.logs.filter((l) => {
                const ms = Date.parse(l.createdAt);
                return Number.isFinite(ms) && ms > unbanCutoffMs;
              }),
            }
          : u;
        return evaluateUserBehavior(filtered, store.config);
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  } else {
    const activeSuspendedIds = new Set(store.activeSuspensions.map((s) => s.discordId));
    const supabase = getOptionalSupabaseServer();
    let dbBannedIds: Set<string> | null = null;
    if (supabase) {
      try {
        const { data: bannedRows, error } = await supabase
          .from("users")
          .select("discord_id, ban_reason")
          .eq("is_banned", true)
          .limit(300);
        if (!error && Array.isArray(bannedRows)) {
          dbBannedIds = new Set(
            bannedRows
              .filter((r) => !isTimedSuspensionExpired(r.ban_reason))
              .map((r) => r.discord_id),
          );
        }
      } catch {
        /* Ignorer si indisponible */
      }
    }
    lastEvaluationsCache = lastEvaluationsCache.map((ev) => ({
      ...ev,
      isCurrentlyBanned: dbBannedIds
        ? dbBannedIds.has(ev.discordId) || activeSuspendedIds.has(ev.discordId)
        : activeSuspendedIds.has(ev.discordId),
    }));
  }

  return buildModerationStatePayload();
}

export interface ModerationScanSummary {
  scannedCount: number;
  flaggedCount: number;
  suspendedCount: number;
  newAlertsCount: number;
  expiredLiftedCount: number;
}

export async function runModerationScan(options: {
  trigger: "manual" | "auto" | "single";
  discordId?: string;
  actorName?: string;
}): Promise<{ summary: ModerationScanSummary; state: ModerationBotStatePayload }> {
  await ensureHydrated({ force: true });
  const expiredLiftedCount = await sweepExpiredBotSuspensions();

  const { logs } = await readSiteActivityLogs({ limit: 500 });
  const candidates = await fetchUsersForAnalysis(logs, options.discordId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let flaggedCount = 0;
  let suspendedCount = 0;
  let newAlertsCount = 0;
  const evaluations: ModerationEvaluation[] = [];

  for (const candidate of candidates) {
    const unbanCutoffIso = store.manualUnbanAt[candidate.discordId];
    const unbanCutoffMs = unbanCutoffIso ? Date.parse(unbanCutoffIso) : NaN;
    const candidateForEval = Number.isFinite(unbanCutoffMs)
      ? {
          ...candidate,
          logs: candidate.logs.filter((l) => {
            const logMs = Date.parse(l.createdAt);
            return Number.isFinite(logMs) && logMs > unbanCutoffMs;
          }),
        }
      : candidate;

    const evaluation = evaluateUserBehavior(candidateForEval, store.config, nowMs);
    evaluations.push(evaluation);

    if (!evaluation.shouldFlag) continue;
    flaggedCount += 1;

    // Avoid duplicate spam alerts for the same user within 30 min unless escalation occurred
    const recentAlert = store.alerts.find(
      (a) =>
        a.discordId === evaluation.discordId &&
        a.status === "active" &&
        nowMs - Date.parse(a.createdAt) < 30 * 60 * 1000,
    );

    const needsAction =
      !recentAlert ||
      (evaluation.shouldSuspend && recentAlert.actionTaken === "alert_only") ||
      evaluation.riskScore >= recentAlert.riskScore + 18;

    if (!needsAction) continue;

    let actionTaken: "suspended" | "alert_only" = "alert_only";
    let durationMs: number | null = evaluation.recommendedDurationMs;
    let suspendedUntil: string | null = null;

    const protectedReason = getProtectedAccountReason(
      candidate.discordId,
      candidate.role,
      store.config.whitelistUserIds,
    );

    if (evaluation.shouldSuspend && !protectedReason && !candidate.isBanned) {
      const effectiveDuration = durationMs ?? 6 * HOUR_MS;
      durationMs = effectiveDuration;
      suspendedUntil =
        effectiveDuration > 0 ? new Date(nowMs + effectiveDuration).toISOString() : null;
      const formattedReason = formatTimedBanReason(
        evaluation.summary,
        effectiveDuration,
        suspendedUntil,
      );
      const banned = await applyUserBanInDb({
        discordId: candidate.discordId,
        reason: formattedReason,
        actorId: "nocturia_mod_bot",
      });
      if (banned) {
        actionTaken = "suspended";
        suspendedCount += 1;
        store.offenseCounts[candidate.discordId] =
          (store.offenseCounts[candidate.discordId] ?? 0) + 1;
        evaluation.isCurrentlyBanned = true;
      }
    }

    const alertId = `mod_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
    const durationLabel = formatDurationLabel(durationMs);

    const alert: ModerationAlert = {
      id: alertId,
      createdAt: nowIso,
      updatedAt: nowIso,
      discordId: candidate.discordId,
      username: candidate.username,
      avatar: candidate.avatar ?? null,
      severity: evaluation.severity,
      riskScore: evaluation.riskScore,
      signals: evaluation.signals,
      summary: evaluation.summary,
      actionTaken,
      durationMs,
      durationLabel,
      suspendedUntil,
      status: "active",
      read: false,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
    };

    store.alerts.unshift(alert);
    if (store.alerts.length > MAX_STORED_ALERTS) {
      store.alerts.length = MAX_STORED_ALERTS;
    }
    newAlertsCount += 1;

    if (actionTaken === "suspended") {
      store.activeSuspensions = store.activeSuspensions.filter(
        (s) => s.discordId !== candidate.discordId,
      );
      store.activeSuspensions.unshift({
        discordId: candidate.discordId,
        username: candidate.username,
        alertId,
        startedAt: nowIso,
        expiresAt: suspendedUntil,
        durationMs,
        durationLabel,
        reason: evaluation.summary,
      });
    }

    logSiteActivity({
      category: "admin",
      level: actionTaken === "suspended" ? "error" : "warning",
      eventType: actionTaken === "suspended" ? "moderation:bot_suspend" : "moderation:bot_alert",
      userId: candidate.discordId,
      username: candidate.username,
      path: "/api/admin/moderation/scan",
      method: "POST",
      statusCode: 200,
      details:
        actionTaken === "suspended"
          ? `Bot Modération : ${candidate.username} suspendu (${durationLabel}, score ${evaluation.riskScore}/100) — ${evaluation.summary}`
          : `Bot Modération : alerte sur ${candidate.username} (score ${evaluation.riskScore}/100) — ${evaluation.summary}`,
      metadata: {
        riskScore: evaluation.riskScore,
        severity: evaluation.severity,
        durationLabel,
      },
    });
  }

  evaluations.sort((a, b) => b.riskScore - a.riskScore);

  if (options.discordId) {
    const merged = lastEvaluationsCache.filter((item) => item.discordId !== options.discordId);
    lastEvaluationsCache = [...evaluations, ...merged].sort((a, b) => b.riskScore - a.riskScore);
  } else {
    lastEvaluationsCache = evaluations;
  }

  store.lastScanAt = nowIso;
  store.lastScanTrigger = options.trigger;
  await persistStore(options.actorName ?? "Bot Modération");

  return {
    summary: {
      scannedCount: candidates.length,
      flaggedCount,
      suspendedCount,
      newAlertsCount,
      expiredLiftedCount,
    },
    state: buildModerationStatePayload(),
  };
}

/**
 * Passive, throttled real-time hook triggered on suspicious events (e.g., 403 admin probes).
 * Never throws and never blocks the caller response.
 */
export function triggerPassiveModerationCheck(discordId: string | null | undefined): void {
  if (!discordId || !/^\d{5,30}$/.test(discordId) || discordId === OWNER_DISCORD_ID) return;
  const now = Date.now();
  const last = passiveCooldownByUser.get(discordId) ?? 0;
  if (now - last < PASSIVE_SCAN_COOLDOWN_MS) return;
  passiveCooldownByUser.set(discordId, now);

  void (async () => {
    try {
      await ensureHydrated();
      if (!store.config.enabled) return;
      await runModerationScan({
        trigger: "auto",
        discordId,
        actorName: "Bot Modération (temps réel)",
      });
    } catch {
      /* Ne jamais faire échouer le flux principal */
    }
  })();
}

export async function updateModerationBotConfig(
  patch: Partial<ModerationBotConfig>,
  actorName: string,
): Promise<ModerationBotStatePayload> {
  await ensureHydrated({ force: true });
  store.config = sanitizeModerationConfig({
    ...store.config,
    ...patch,
  });

  // Recompute cached evaluations immediately so UI reflects the new sensitivity / whitelist
  if (lastEvaluationsCache.length > 0) {
    const { logs } = await readSiteActivityLogs({ limit: 500 });
    const candidates = await fetchUsersForAnalysis(logs);
    lastEvaluationsCache = candidates
      .map((u) => evaluateUserBehavior(u, store.config))
      .sort((a, b) => b.riskScore - a.riskScore);
  }

  await persistStore(actorName);
  return buildModerationStatePayload();
}

export async function markAllModerationAlertsRead(
  actorName: string,
): Promise<{ updated: number; state: ModerationBotStatePayload }> {
  await ensureHydrated({ force: true });
  let updated = 0;
  for (const alert of store.alerts) {
    if (!alert.read) {
      alert.read = true;
      updated += 1;
    }
  }
  if (updated > 0) {
    await persistStore(actorName);
  }
  return { updated, state: buildModerationStatePayload() };
}

export type ModerationAlertActionKind =
  "acknowledge" | "resolve" | "unsuspend" | "false_positive" | "extend";

export async function applyModerationAlertAction(params: {
  alertId: string;
  action: ModerationAlertActionKind;
  actorName: string;
  actorId: string;
  durationMs?: number;
  note?: string;
  addToWhitelist?: boolean;
}): Promise<
  | { ok: true; alert: ModerationAlert; state: ModerationBotStatePayload }
  | { ok: false; error: string; status: number }
> {
  await ensureHydrated({ force: true });
  const alert = store.alerts.find((item) => item.id === params.alertId);
  if (!alert) {
    return { ok: false, error: "Alerte introuvable", status: 404 };
  }

  const nowIso = new Date().toISOString();
  const safeNote = (params.note ?? "").trim().slice(0, 240) || null;

  if (params.action === "acknowledge") {
    alert.read = true;
    if (alert.status === "active") alert.status = "acknowledged";
    alert.updatedAt = nowIso;
  } else if (params.action === "resolve") {
    alert.read = true;
    alert.status = "resolved";
    alert.resolvedBy = params.actorName;
    alert.resolvedAt = nowIso;
    alert.resolutionNote = safeNote;
    alert.updatedAt = nowIso;
  } else if (params.action === "unsuspend" || params.action === "false_positive") {
    const lifted = await liftUserBanInDb(alert.discordId, params.actorName);
    if (!lifted) {
      return { ok: false, error: "Impossible de lever la suspension en base", status: 500 };
    }
    store.activeSuspensions = store.activeSuspensions.filter(
      (item) => item.discordId !== alert.discordId,
    );
    store.activeAiSuspensions = store.activeAiSuspensions.filter(
      (item) =>
        item.discordId !== alert.discordId &&
        item.key !== alert.discordId &&
        item.key !== `uid:${alert.discordId}` &&
        item.alertId !== alert.id,
    );
    if (alert.discordId) {
      store.aiUnbanAt[alert.discordId] = nowIso;
      store.aiUnbanAt[`uid:${alert.discordId}`] = nowIso;
    }
    const targetStatus = params.action === "false_positive" ? "false_positive" : "resolved";
    const resolvedNote =
      safeNote ??
      (params.action === "false_positive"
        ? "Marqué comme faux positif par l'équipe"
        : `Suspension arrêtée manuellement par ${params.actorName}`);

    alert.read = true;
    alert.status = targetStatus;
    alert.resolvedBy = params.actorName;
    alert.resolvedAt = nowIso;
    alert.resolutionNote = resolvedNote;
    alert.updatedAt = nowIso;

    // Résoudre aussi toute autre alerte active en doublon pour ce même utilisateur
    for (const other of store.alerts) {
      if (
        other.id !== alert.id &&
        other.discordId === alert.discordId &&
        (other.status === "active" || other.status === "acknowledged")
      ) {
        other.read = true;
        other.status = targetStatus;
        other.resolvedBy = params.actorName;
        other.resolvedAt = nowIso;
        other.resolutionNote = resolvedNote;
        other.updatedAt = nowIso;
      }
    }

    if (params.action === "false_positive") {
      const currentOffenses = store.offenseCounts[alert.discordId] ?? 0;
      store.offenseCounts[alert.discordId] = Math.max(0, currentOffenses - 1);
      if (params.addToWhitelist && !store.config.whitelistUserIds.includes(alert.discordId)) {
        store.config = sanitizeModerationConfig({
          ...store.config,
          whitelistUserIds: [...store.config.whitelistUserIds, alert.discordId],
        });
      }
    }

    store.manualUnbanAt[alert.discordId] = nowIso;

    const cachedEval = lastEvaluationsCache.find((e) => e.discordId === alert.discordId);
    if (cachedEval) cachedEval.isCurrentlyBanned = false;
  } else if (params.action === "extend") {
    if (alert.discordId === OWNER_DISCORD_ID) {
      return { ok: false, error: "Compte Propriétaire protégé", status: 403 };
    }
    const durationMs =
      typeof params.durationMs === "number" &&
      Number.isFinite(params.durationMs) &&
      params.durationMs >= 0
        ? Math.min(365 * 24 * HOUR_MS, Math.round(params.durationMs))
        : 24 * HOUR_MS;
    const expiresAt = durationMs > 0 ? new Date(Date.now() + durationMs).toISOString() : null;
    const label = formatDurationLabel(durationMs);
    const formattedReason = formatTimedBanReason(alert.summary, durationMs, expiresAt);

    const applied = await applyUserBanInDb({
      discordId: alert.discordId,
      reason: formattedReason,
      actorId: params.actorId,
    });
    if (!applied) {
      return { ok: false, error: "Impossible de mettre à jour la suspension en base", status: 500 };
    }

    alert.actionTaken = "suspended";
    alert.durationMs = durationMs;
    alert.durationLabel = label;
    alert.suspendedUntil = expiresAt;
    alert.status = "active";
    alert.read = true;
    alert.updatedAt = nowIso;

    store.activeSuspensions = store.activeSuspensions.filter(
      (item) => item.discordId !== alert.discordId,
    );
    store.activeSuspensions.unshift({
      discordId: alert.discordId,
      username: alert.username,
      alertId: alert.id,
      startedAt: nowIso,
      expiresAt,
      durationMs,
      durationLabel: label,
      reason: alert.summary,
    });
  }

  await persistStore(params.actorName);
  return { ok: true, alert, state: buildModerationStatePayload() };
}

export async function manualTimedSuspendFromBot(params: {
  discordId: string;
  durationMs: number;
  reason?: string;
  actorId: string;
  actorName: string;
  actorRole?: AdminRole;
}): Promise<
  | { ok: true; alert: ModerationAlert; state: ModerationBotStatePayload }
  | { ok: false; error: string; status: number }
> {
  await ensureHydrated({ force: true });
  if (!/^\d{5,30}$/.test(params.discordId)) {
    return { ok: false, error: "discordId invalide", status: 400 };
  }
  if (params.discordId === OWNER_DISCORD_ID || params.discordId === params.actorId) {
    return { ok: false, error: "Ce compte ne peut pas être suspendu", status: 403 };
  }

  let username = params.discordId;
  let avatar: string | null = null;
  let role: AdminRole = "user";

  const supabase = getOptionalSupabaseServer();
  if (supabase) {
    const { data: target } = await supabase
      .from("users")
      .select("discord_id, username, avatar, role")
      .eq("discord_id", params.discordId)
      .maybeSingle();
    if (!target) {
      return { ok: false, error: "Compte introuvable", status: 404 };
    }
    role = resolveRole(target.discord_id, target.role);
    if (role === "founder") {
      return {
        ok: false,
        error: "Impossible de suspendre un compte Fondateur via le bot",
        status: 403,
      };
    }
    if (role === "staff" && params.actorRole && params.actorRole !== "founder") {
      return {
        ok: false,
        error: "Seul un Fondateur ou le bot automatique peut suspendre un compte Staff",
        status: 403,
      };
    }
    username = target.username ?? target.discord_id;
    avatar = buildDiscordAvatarUrl(target.discord_id, target.avatar, 128);
  } else {
    const cached = lastEvaluationsCache.find((e) => e.discordId === params.discordId);
    if (cached) {
      if (cached.role === "founder") {
        return { ok: false, error: "Compte Fondateur protégé", status: 403 };
      }
      if (cached.role === "staff" && params.actorRole && params.actorRole !== "founder") {
        return {
          ok: false,
          error: "Seul un Fondateur ou le bot automatique peut suspendre un compte Staff",
          status: 403,
        };
      }
      username = cached.username;
      avatar = cached.avatar;
    }
  }

  const durationMs =
    Number.isFinite(params.durationMs) && params.durationMs >= 0
      ? Math.min(365 * 24 * HOUR_MS, Math.round(params.durationMs))
      : 24 * HOUR_MS;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = durationMs > 0 ? new Date(nowMs + durationMs).toISOString() : null;
  const durationLabel = formatDurationLabel(durationMs);
  const summary =
    (params.reason ?? "").trim().slice(0, 200) ||
    "Suspension temporaire décidée depuis le centre de modération.";
  const formattedReason = formatTimedBanReason(summary, durationMs, expiresAt);

  const applied = await applyUserBanInDb({
    discordId: params.discordId,
    reason: formattedReason,
    actorId: params.actorId,
  });
  if (!applied) {
    return { ok: false, error: "Échec de la suspension en base de données", status: 500 };
  }

  const alertId = `mod_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
  const cachedEval = lastEvaluationsCache.find((e) => e.discordId === params.discordId);
  const alert: ModerationAlert = {
    id: alertId,
    createdAt: nowIso,
    updatedAt: nowIso,
    discordId: params.discordId,
    username,
    avatar,
    severity: cachedEval?.severity ?? "high",
    riskScore: cachedEval?.riskScore ?? 65,
    signals: cachedEval?.signals ?? [],
    summary,
    actionTaken: "suspended",
    durationMs,
    durationLabel,
    suspendedUntil: expiresAt,
    status: "active",
    read: true,
    resolvedBy: null,
    resolvedAt: null,
    resolutionNote: `Appliquée manuellement par ${params.actorName}`,
  };

  store.alerts.unshift(alert);
  if (store.alerts.length > MAX_STORED_ALERTS) {
    store.alerts.length = MAX_STORED_ALERTS;
  }
  store.offenseCounts[params.discordId] = (store.offenseCounts[params.discordId] ?? 0) + 1;
  store.activeSuspensions = store.activeSuspensions.filter(
    (item) => item.discordId !== params.discordId,
  );
  store.activeSuspensions.unshift({
    discordId: params.discordId,
    username,
    alertId,
    startedAt: nowIso,
    expiresAt,
    durationMs,
    durationLabel,
    reason: summary,
  });

  if (cachedEval) {
    cachedEval.isCurrentlyBanned = true;
    cachedEval.priorOffenses = store.offenseCounts[params.discordId] ?? cachedEval.priorOffenses;
  }

  await persistStore(params.actorName);
  return { ok: true, alert, state: buildModerationStatePayload() };
}

function buildAiIdentityKeys(params: {
  userId?: string | null;
  clientKey?: string | null;
  ip?: string | null;
}): string[] {
  const keys: string[] = [];
  const uid = params.userId?.trim();
  const ip = params.ip?.trim();
  const ck = params.clientKey?.trim() || ip || uid || "anon";
  if (uid) keys.push(`uid:${uid}`);
  if (ip) keys.push(`ip:${ip}`);
  if (ck) keys.push(`ck:${ck}`);
  return [...new Set(keys)];
}

function matchesAiIdentity(
  item: {
    discordId?: string | null;
    ip?: string | null;
    key?: string | null;
    clientKey?: string | null;
  },
  params: { userId?: string | null; clientKey?: string | null; ip?: string | null },
): boolean {
  const uid = params.userId?.trim() || null;
  const ip = params.ip?.trim() || null;
  const ck = params.clientKey?.trim() || ip || uid || "anon";
  if (uid && item.discordId && item.discordId === uid) return true;
  if (ip && item.ip && item.ip === ip) return true;
  const keys = buildAiIdentityKeys({ userId: uid, clientKey: ck, ip });
  if (item.key && (keys.includes(item.key) || item.key === uid || item.key === ck)) {
    return true;
  }
  if (item.clientKey && ck && item.clientKey === ck) return true;
  return false;
}

function countRecentAiWarnings(
  params: { userId?: string | null; clientKey?: string | null; ip?: string | null },
  nowMs = Date.now(),
): number {
  let cutoffMs = nowMs - AI_WARNING_WINDOW_MS;
  const keys = buildAiIdentityKeys(params);
  for (const k of keys) {
    const unbanIso = store.aiUnbanAt[k];
    if (unbanIso) {
      const ms = Date.parse(unbanIso);
      if (Number.isFinite(ms) && ms > cutoffMs) cutoffMs = ms;
    }
  }
  if (params.userId && store.aiUnbanAt[params.userId]) {
    const ms = Date.parse(store.aiUnbanAt[params.userId]!);
    if (Number.isFinite(ms) && ms > cutoffMs) cutoffMs = ms;
  }
  return store.aiIncidents.filter((inc) => {
    if (inc.level !== "warning") return false;
    if (
      !matchesAiIdentity({ discordId: inc.userId, ip: inc.ip, clientKey: inc.clientKey }, params)
    ) {
      return false;
    }
    const ts = Date.parse(inc.createdAt);
    return Number.isFinite(ts) && ts > cutoffMs;
  }).length;
}

function formatAiDurationFr(ms: number): string {
  if (ms <= 0) return "Permanente";
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${mins} minute${mins > 1 ? "s" : ""}`;
  return formatDurationLabel(ms);
}

export async function checkAiAccessStatus(params: {
  userId?: string | null;
  clientKey?: string | null;
  ip?: string | null;
  role?: AdminRole | null;
}): Promise<AiAccessStatusPayload> {
  await ensureHydrated({ force: true });
  const nowMs = Date.now();
  const hasExpired = store.activeAiSuspensions.some((s) => !isActiveAiSuspension(s, nowMs));
  if (hasExpired) {
    await sweepExpiredBotSuspensions();
  }

  const protectedReason = params.userId
    ? getProtectedAccountReason(params.userId, params.role ?? "user", store.config.whitelistUserIds)
    : null;
  const recentWarningsCount = countRecentAiWarnings(params, nowMs);
  const totalIncidentsCount = store.aiIncidents.filter((inc) =>
    matchesAiIdentity({ discordId: inc.userId, ip: inc.ip, clientKey: inc.clientKey }, params),
  ).length;

  if (protectedReason === "owner" || protectedReason === "founder") {
    return {
      suspended: false,
      suspension: null,
      recentWarningsCount,
      warningThreshold: AI_WARNING_SUSPENSION_THRESHOLD,
      totalIncidentsCount,
    };
  }

  const active =
    store.activeAiSuspensions.find(
      (s) =>
        isActiveAiSuspension(s, nowMs) &&
        matchesAiIdentity({ discordId: s.discordId, ip: s.ip, key: s.key }, params),
    ) ?? null;

  return {
    suspended: Boolean(active),
    suspension: active,
    recentWarningsCount,
    warningThreshold: AI_WARNING_SUSPENSION_THRESHOLD,
    totalIncidentsCount,
  };
}

export async function recordAiSafetyIncident(params: {
  assessment: AiSafetyAssessment;
  userId?: string | null;
  username?: string | null;
  role?: AdminRole | null;
  clientKey: string;
  ip?: string | null;
}): Promise<{
  incident: AiSafetyIncident;
  notice: AiSafetyNotice;
  accessStatus: AiAccessStatusPayload;
}> {
  await ensureHydrated({ force: true });
  const { assessment } = params;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const userId = params.userId?.trim() || null;
  const ip = params.ip?.trim() || null;
  const clientKey = params.clientKey.trim() || ip || userId || "anon";
  const displayUsername =
    params.username?.trim() ||
    (userId ? `Utilisateur ${userId.slice(-4)}` : ip ? `Invité (${ip})` : "Invité");

  const level = assessment.level ?? "attention";
  const color = assessment.color ?? "yellow";
  const ruleId = assessment.ruleId ?? "AI-ATT-03";
  const category = assessment.category ?? "sensitive_themes";
  const ruleTitle = assessment.ruleTitle ?? "Règle de sécurité IA";

  const protectedReason = userId
    ? getProtectedAccountReason(userId, params.role ?? "user", store.config.whitelistUserIds)
    : null;
  const isFounderProtected = protectedReason === "owner" || protectedReason === "founder";

  const priorDangerCount = store.aiIncidents.filter(
    (inc) =>
      inc.level === "danger" &&
      matchesAiIdentity(
        { discordId: inc.userId, ip: inc.ip, clientKey },
        { userId, clientKey, ip },
      ),
  ).length;

  const eventType =
    level === "danger"
      ? "ai:safety_danger"
      : level === "warning"
        ? "ai:safety_warning"
        : "ai:safety_attention";

  logSiteActivity({
    category: "ai",
    level: level === "danger" ? "error" : "warning",
    eventType,
    userId,
    username: displayUsername,
    path: "/api/ai/chat",
    method: "POST",
    statusCode: assessment.shouldBlockRequest ? 403 : 200,
    details: `[${assessment.levelLabel} · ${ruleId}] ${ruleTitle} — « ${assessment.redactedPreview.slice(0, 120)} »`,
    metadata: {
      ruleId,
      level,
      color,
      category,
      ip: ip ?? undefined,
    },
  });

  const incidentId = `ai_inc_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
  const alertId = `mod_ai_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

  const incident: AiSafetyIncident = {
    id: incidentId,
    createdAt: nowIso,
    level,
    color,
    levelLabel: assessment.levelLabel,
    ruleId,
    category,
    ruleTitle,
    userId,
    username: displayUsername,
    clientKey,
    ip,
    excerpt: assessment.redactedPreview,
    actionTaken: "attention_flagged",
    aiSuspended: false,
    durationLabel: null,
    suspendedUntil: null,
    alertId,
  };

  store.aiIncidents.unshift(incident);
  if (store.aiIncidents.length > MAX_STORED_ALERTS) {
    store.aiIncidents.length = MAX_STORED_ALERTS;
  }

  const recentWarningsCount = countRecentAiWarnings({ userId, clientKey, ip }, nowMs);
  const warningEscalated =
    level === "warning" && recentWarningsCount >= AI_WARNING_SUSPENSION_THRESHOLD;

  let shouldSuspendNow = false;
  let suspensionDurationMs = 0;
  let durationLabel: string | null = null;
  let suspendedUntil: string | null = null;

  if (!isFounderProtected) {
    if (level === "danger" && assessment.shouldSuspendAi) {
      shouldSuspendNow = true;
      suspensionDurationMs = assessment.recommendedSuspensionMs;
      if (priorDangerCount >= 2) {
        suspensionDurationMs = Math.max(suspensionDurationMs, 24 * HOUR_MS);
      } else if (priorDangerCount === 1) {
        suspensionDurationMs = Math.max(suspensionDurationMs, 6 * HOUR_MS);
      }
      durationLabel = formatAiDurationFr(suspensionDurationMs);
      suspendedUntil =
        suspensionDurationMs > 0 ? new Date(nowMs + suspensionDurationMs).toISOString() : null;
    } else if (warningEscalated) {
      shouldSuspendNow = true;
      suspensionDurationMs = AI_WARNING_ESCALATION_DURATION_MS;
      durationLabel = formatAiDurationFr(suspensionDurationMs);
      suspendedUntil = new Date(nowMs + suspensionDurationMs).toISOString();
    }
  }

  incident.actionTaken = isFounderProtected
    ? "founder_preview"
    : shouldSuspendNow
      ? "ai_suspended"
      : assessment.shouldBlockRequest
        ? "blocked_warned"
        : "attention_flagged";
  incident.aiSuspended = shouldSuspendNow;
  incident.durationLabel = durationLabel;
  incident.suspendedUntil = suspendedUntil;

  const signalCode =
    level === "danger"
      ? "ai_safety_danger"
      : level === "warning"
        ? "ai_safety_warning"
        : "ai_safety_attention";
  const alertSeverity =
    level === "danger"
      ? "critical"
      : warningEscalated
        ? "high"
        : level === "warning"
          ? "medium"
          : "low";
  const riskScore =
    level === "danger"
      ? Math.max(82, assessment.severityWeight)
      : warningEscalated
        ? 68
        : level === "warning"
          ? 42
          : 18;

  const alertTargetId = userId ?? `guest_${clientKey.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 24)}`;
  const alert: ModerationAlert = {
    id: alertId,
    createdAt: nowIso,
    updatedAt: nowIso,
    discordId: alertTargetId,
    username: displayUsername,
    avatar: null,
    severity: alertSeverity,
    riskScore,
    signals: [
      {
        code: signalCode,
        label: `IA · ${assessment.levelLabel} (${ruleId}) — ${ruleTitle}`,
        detail: `Extrait : « ${assessment.redactedPreview.slice(0, 140)} »`,
        weight: assessment.severityWeight,
        severity: alertSeverity,
      },
    ],
    summary: `[IA ${assessment.levelLabel} · ${ruleId}] ${ruleTitle}`,
    actionTaken: shouldSuspendNow ? "suspended" : "alert_only",
    durationMs: shouldSuspendNow ? suspensionDurationMs : null,
    durationLabel: durationLabel ?? "Alerte préventive",
    suspendedUntil,
    status: "active",
    read: false,
    resolvedBy: null,
    resolvedAt: null,
    resolutionNote: isFounderProtected
      ? "Compte Fondateur protégé — alerte transmise à titre informatif"
      : null,
  };

  store.alerts.unshift(alert);
  if (store.alerts.length > MAX_STORED_ALERTS) {
    store.alerts.length = MAX_STORED_ALERTS;
  }

  let activeSuspension: ActiveAiSuspension | null = null;
  if (shouldSuspendNow) {
    const primaryKey = userId ? `uid:${userId}` : ip ? `ip:${ip}` : `ck:${clientKey}`;
    store.activeAiSuspensions = store.activeAiSuspensions.filter(
      (s) =>
        !matchesAiIdentity(
          { discordId: s.discordId, ip: s.ip, key: s.key },
          { userId, clientKey, ip },
        ),
    );
    activeSuspension = {
      id: `ai_susp_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      key: primaryKey,
      discordId: userId,
      username: displayUsername,
      ip,
      ruleId,
      category,
      level,
      reason: ruleTitle,
      preventionMessage: warningEscalated
        ? `Vous avez cumulé ${recentWarningsCount}/${AI_WARNING_SUSPENSION_THRESHOLD} avertissements en moins de 24h. Votre accès à l'assistant IA est suspendu (${durationLabel}).`
        : (assessment.preventionMessage ?? ruleTitle),
      startedAt: nowIso,
      expiresAt: suspendedUntil,
      durationMs: suspensionDurationMs,
      durationLabel: durationLabel ?? "1 heure",
      incidentId,
      alertId,
    };
    store.activeAiSuspensions.unshift(activeSuspension);
    if (store.activeAiSuspensions.length > 200) {
      store.activeAiSuspensions.length = 200;
    }

    if (userId && /^\d{5,30}$/.test(userId)) {
      triggerPassiveModerationCheck(userId);
    }
  }

  await persistStore("Bot Modération IA");

  const rawNotice = buildAiSafetyNoticeFromAssessment(assessment, {
    aiSuspended: shouldSuspendNow,
    suspendedUntil,
    durationLabel,
    ...(level === "warning"
      ? {
          warningCount: recentWarningsCount,
          warningThreshold: AI_WARNING_SUSPENSION_THRESHOLD,
        }
      : {}),
    founderBypass: isFounderProtected,
  })!;

  const notice: AiSafetyNotice = warningEscalated
    ? {
        ...rawNotice,
        preventionTitle: "Avertissement répété · Accès IA suspendu temporairement",
        preventionMessage: `Seuil atteint (${recentWarningsCount}/${AI_WARNING_SUSPENSION_THRESHOLD} avertissements). Par mesure de protection, votre accès à l'assistant IA est suspendu pendant ${durationLabel}.`,
      }
    : rawNotice;

  const totalIncidentsCount = store.aiIncidents.filter((inc) =>
    matchesAiIdentity(
      { discordId: inc.userId, ip: inc.ip, clientKey: inc.clientKey },
      { userId, clientKey, ip },
    ),
  ).length;

  return {
    incident,
    notice,
    accessStatus: {
      suspended: shouldSuspendNow,
      suspension: activeSuspension,
      recentWarningsCount,
      warningThreshold: AI_WARNING_SUSPENSION_THRESHOLD,
      totalIncidentsCount,
    },
  };
}

export async function liftAiSuspension(params: {
  suspensionId?: string | null;
  discordId?: string | null;
  clientKey?: string | null;
  ip?: string | null;
  actorName: string;
}): Promise<{ ok: true; liftedCount: number; state: ModerationBotStatePayload }> {
  await ensureHydrated({ force: true });
  const nowIso = new Date().toISOString();
  const matchedSuspensions: ActiveAiSuspension[] = [];
  const remaining: ActiveAiSuspension[] = [];

  for (const item of store.activeAiSuspensions) {
    const matchById = Boolean(params.suspensionId && item.id === params.suspensionId);
    const matchByIdentity =
      Boolean(params.discordId || params.clientKey || params.ip) &&
      matchesAiIdentity(
        { discordId: item.discordId, ip: item.ip, key: item.key },
        {
          userId: params.discordId ?? null,
          clientKey: params.clientKey ?? null,
          ip: params.ip ?? null,
        },
      );
    if (matchById || matchByIdentity) {
      matchedSuspensions.push(item);
    } else {
      remaining.push(item);
    }
  }
  store.activeAiSuspensions = remaining;

  const keysToReset = new Set<string>(
    buildAiIdentityKeys({
      userId: params.discordId ?? null,
      clientKey: params.clientKey ?? null,
      ip: params.ip ?? null,
    }),
  );
  if (params.discordId) keysToReset.add(params.discordId);

  const matchedAlertIds = new Set<string>();
  const matchedUserIds = new Set<string>();

  for (const susp of matchedSuspensions) {
    keysToReset.add(susp.key);
    if (susp.discordId) {
      keysToReset.add(`uid:${susp.discordId}`);
      keysToReset.add(susp.discordId);
      matchedUserIds.add(susp.discordId);
    }
    if (susp.ip) keysToReset.add(`ip:${susp.ip}`);
    if (susp.alertId) matchedAlertIds.add(susp.alertId);
  }

  for (const key of keysToReset) {
    store.aiUnbanAt[key] = nowIso;
  }

  for (const alert of store.alerts) {
    const matchesAlert =
      matchedAlertIds.has(alert.id) ||
      (params.discordId && alert.discordId === params.discordId) ||
      matchedUserIds.has(alert.discordId);
    if (matchesAlert && (alert.status === "active" || alert.status === "acknowledged")) {
      alert.read = true;
      alert.status = "resolved";
      alert.resolvedBy = params.actorName;
      alert.resolvedAt = nowIso;
      alert.resolutionNote = `Accès IA réactivé manuellement par ${params.actorName}`;
      alert.updatedAt = nowIso;
    }
  }

  logSiteActivity({
    category: "admin",
    level: "info",
    eventType: "moderation:ai_unsuspend",
    userId: params.discordId ?? matchedSuspensions[0]?.discordId ?? null,
    username: matchedSuspensions[0]?.username ?? params.actorName,
    path: "/api/admin/moderation/ai-unsuspend",
    method: "POST",
    statusCode: 200,
    details: `Accès IA réactivé par ${params.actorName} (${matchedSuspensions.length} suspension(s) levée(s))`,
  });

  await persistStore(params.actorName);
  return {
    ok: true,
    liftedCount: matchedSuspensions.length,
    state: buildModerationStatePayload(),
  };
}

export { parseTimedSuspension };
