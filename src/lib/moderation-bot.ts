import { OWNER_DISCORD_ID, type AdminRole, type SiteActivityLogEntry } from "./admin-features";
import type { ActiveAiSuspension, AiSafetyIncident } from "./ai-safety";

export type ModerationSensitivity = "lenient" | "balanced" | "strict";
export type ModerationSeverity = "low" | "medium" | "high" | "critical";
export type ModerationAlertStatus =
  "active" | "acknowledged" | "resolved" | "false_positive" | "expired";

export type ModerationSignalCode =
  | "admin_probe"
  | "activity_burst"
  | "error_spike"
  | "suspicious_username"
  | "new_account_velocity"
  | "profile_abuse"
  | "auth_anomaly"
  | "repeat_offender"
  | "ai_safety_danger"
  | "ai_safety_warning"
  | "ai_safety_attention";

export interface ModerationSignal {
  code: ModerationSignalCode;
  label: string;
  detail: string;
  weight: number;
  severity: ModerationSeverity;
}

export interface ModerationBotConfig {
  enabled: boolean;
  autoSuspend: boolean;
  sensitivity: ModerationSensitivity;
  whitelistUserIds: string[];
  notifyOnMedium: boolean;
  maxAutoDurationHours: number;
}

export interface ModerationUserInput {
  discordId: string;
  username: string;
  avatar?: string | null;
  role: AdminRole;
  discordCreatedAt?: string | null;
  createdAt?: string | null;
  lastLoginAt?: string | null;
  isBanned?: boolean;
  banReason?: string | null;
  profilesCount?: number;
  historyCount?: number;
  watchListCount?: number;
  priorOffenses?: number;
  logs: SiteActivityLogEntry[];
}

export interface ModerationEvaluation {
  discordId: string;
  username: string;
  avatar: string | null;
  role: AdminRole;
  protectedReason: "owner" | "founder" | "whitelist" | null;
  riskScore: number;
  severity: ModerationSeverity;
  shouldFlag: boolean;
  shouldSuspend: boolean;
  recommendedDurationMs: number | null;
  recommendedDurationLabel: string;
  signals: ModerationSignal[];
  summary: string;
  evaluatedAt: string;
  isCurrentlyBanned: boolean;
  priorOffenses: number;
}

export interface ModerationAlert {
  id: string;
  createdAt: string;
  updatedAt: string;
  discordId: string;
  username: string;
  avatar: string | null;
  severity: ModerationSeverity;
  riskScore: number;
  signals: ModerationSignal[];
  summary: string;
  actionTaken: "suspended" | "alert_only";
  durationMs: number | null;
  durationLabel: string;
  suspendedUntil: string | null;
  status: ModerationAlertStatus;
  read: boolean;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
}

export interface ActiveBotSuspension {
  discordId: string;
  username: string;
  alertId: string;
  startedAt: string;
  expiresAt: string | null;
  durationMs: number | null;
  durationLabel: string;
  reason: string;
}

export interface ModerationBotStatePayload {
  config: ModerationBotConfig;
  alerts: ModerationAlert[];
  activeSuspensions: ActiveBotSuspension[];
  aiIncidents: AiSafetyIncident[];
  activeAiSuspensions: ActiveAiSuspension[];
  evaluations: ModerationEvaluation[];
  lastScanAt: string | null;
  lastScanTrigger: "manual" | "auto" | "single" | null;
  stats: {
    unreadAlerts: number;
    activeSuspensions: number;
    totalAlerts: number;
    flaggedAccounts: number;
    analyzedAccounts: number;
    falsePositives: number;
    aiDangerCount: number;
    aiWarningCount: number;
    aiAttentionCount: number;
    activeAiSuspensions: number;
  };
  storage: "supabase" | "memory";
}

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const DURATION_PRESETS: Array<{ id: string; label: string; ms: number }> = [
  { id: "1h", label: "1 heure", ms: 1 * HOUR_MS },
  { id: "6h", label: "6 heures", ms: 6 * HOUR_MS },
  { id: "24h", label: "24 heures", ms: 24 * HOUR_MS },
  { id: "72h", label: "72 heures", ms: 72 * HOUR_MS },
  { id: "7d", label: "7 jours", ms: 7 * DAY_MS },
  { id: "30d", label: "30 jours", ms: 30 * DAY_MS },
  { id: "permanent", label: "Permanente", ms: 0 },
];

export const DEFAULT_MODERATION_CONFIG: ModerationBotConfig = {
  enabled: true,
  autoSuspend: true,
  sensitivity: "balanced",
  whitelistUserIds: [],
  notifyOnMedium: true,
  maxAutoDurationHours: 168, // 7 jours max automatique (sauf critique récidiviste)
};

export function sanitizeModerationConfig(
  raw: Partial<ModerationBotConfig> | null | undefined,
): ModerationBotConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_MODERATION_CONFIG, whitelistUserIds: [] };
  }
  const sensitivity: ModerationSensitivity =
    raw.sensitivity === "lenient" || raw.sensitivity === "balanced" || raw.sensitivity === "strict"
      ? raw.sensitivity
      : DEFAULT_MODERATION_CONFIG.sensitivity;
  const whitelist = Array.isArray(raw.whitelistUserIds)
    ? [
        ...new Set(
          raw.whitelistUserIds.map((id) => String(id).trim()).filter((id) => /^\d{5,30}$/.test(id)),
        ),
      ].slice(0, 200)
    : [];
  const rawMaxHours = Number(raw.maxAutoDurationHours);
  const maxAutoDurationHours =
    Number.isFinite(rawMaxHours) && rawMaxHours >= 1
      ? Math.min(720, Math.round(rawMaxHours))
      : DEFAULT_MODERATION_CONFIG.maxAutoDurationHours;

  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_MODERATION_CONFIG.enabled,
    autoSuspend:
      typeof raw.autoSuspend === "boolean"
        ? raw.autoSuspend
        : DEFAULT_MODERATION_CONFIG.autoSuspend,
    sensitivity,
    whitelistUserIds: whitelist,
    notifyOnMedium:
      typeof raw.notifyOnMedium === "boolean"
        ? raw.notifyOnMedium
        : DEFAULT_MODERATION_CONFIG.notifyOnMedium,
    maxAutoDurationHours,
  };
}

export function getProtectedAccountReason(
  discordId: string,
  role: AdminRole,
  whitelistUserIds: string[] = [],
): "owner" | "founder" | "whitelist" | null {
  if (discordId === OWNER_DISCORD_ID) return "owner";
  if (role === "founder") return "founder";
  if (whitelistUserIds.includes(discordId)) return "whitelist";
  return null;
}

export function formatDurationLabel(durationMs: number | null): string {
  if (durationMs === null) return "Aucune";
  if (durationMs === 0) return "Permanente";
  const hours = Math.round(durationMs / HOUR_MS);
  if (hours < 24) return hours <= 1 ? "1 heure" : `${hours} heures`;
  const days = Math.round(hours / 24);
  return days <= 1 ? "24 heures" : `${days} jours`;
}

const BOT_BAN_PREFIX_REGEX =
  /^\[(?:Bot Modération|Administration|Suspension) · ([^·\]]+?)(?: · fin ([0-9T:.+-]+Z))?\]\s*/i;

export function formatTimedBanReason(
  summary: string,
  durationMs: number | null,
  expiresAtIso: string | null,
  sourceLabel = "Bot Modération",
): string {
  const cleanSummary = summary.trim().replace(/\s+/g, " ").slice(0, 210);
  const label = formatDurationLabel(durationMs);
  if (durationMs === 0 || !expiresAtIso) {
    return `[${sourceLabel} · ${label}] ${cleanSummary}`.slice(0, 300);
  }
  return `[${sourceLabel} · ${label} · fin ${expiresAtIso}] ${cleanSummary}`.slice(0, 300);
}

export interface ParsedTimedSuspension {
  isBotSuspension: boolean;
  durationLabel: string | null;
  expiresAt: string | null;
  cleanReason: string;
}

export function parseTimedSuspension(banReason: string | null | undefined): ParsedTimedSuspension {
  const raw = (banReason ?? "").trim();
  if (!raw) {
    return {
      isBotSuspension: false,
      durationLabel: null,
      expiresAt: null,
      cleanReason: "",
    };
  }
  const match = raw.match(BOT_BAN_PREFIX_REGEX);
  if (!match) {
    return {
      isBotSuspension: false,
      durationLabel: null,
      expiresAt: null,
      cleanReason: raw,
    };
  }
  const durationLabel = match[1]?.trim() || null;
  const expiresRaw = match[2]?.trim() || null;
  const validExpires = expiresRaw && Number.isFinite(Date.parse(expiresRaw)) ? expiresRaw : null;
  const cleanReason = raw.slice(match[0].length).trim() || "Activité suspecte détectée.";
  return {
    isBotSuspension: true,
    durationLabel,
    expiresAt: validExpires,
    cleanReason,
  };
}

export function isTimedSuspensionExpired(
  banReason: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  const parsed = parseTimedSuspension(banReason);
  if (!parsed.expiresAt) return false;
  const expMs = Date.parse(parsed.expiresAt);
  return Number.isFinite(expMs) && nowMs >= expMs;
}

export function formatRemainingTime(
  expiresAtIso: string | null | undefined,
  nowMs = Date.now(),
): string {
  if (!expiresAtIso) return "Permanente";
  const expMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expMs)) return "—";
  const diff = expMs - nowMs;
  if (diff <= 0) return "Expirée";
  const mins = Math.ceil(diff / 60_000);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}j ${remHours}h` : `${days}j`;
}

const SUSPICIOUS_URL_PATTERN =
  /(?:https?:\/\/|discord\.gg\/|discord\.com\/invite\/|bit\.ly\/|tinyurl\.com\/|t\.me\/|free[\s_-]?nitro)/i;
const IMPERSONATION_PATTERN =
  /\b(?:admin(?:istrateur)?|fondateur|founder|nocturia[\s._-]?(?:staff|admin|official|officiel|bot|mod)|moderateur|modérateur|support[\s._-]?officiel)\b/i;
const SPAM_REPEAT_PATTERN = /(.)\1{7,}/;

function analyzeUsername(username: string): ModerationSignal | null {
  const trimmed = username.trim();
  if (!trimmed) return null;

  if (SUSPICIOUS_URL_PATTERN.test(trimmed)) {
    return {
      code: "suspicious_username",
      label: "Lien ou invitation suspecte dans le pseudo",
      detail: `Le pseudo « ${trimmed.slice(0, 40)} » contient un lien externe ou une invitation promotionnelle.`,
      weight: 42,
      severity: "high",
    };
  }

  if (IMPERSONATION_PATTERN.test(trimmed)) {
    return {
      code: "suspicious_username",
      label: "Usurpation potentielle d'identité Staff",
      detail: `Le pseudo « ${trimmed.slice(0, 40)} » utilise un terme réservé à l'administration Nocturia.`,
      weight: 36,
      severity: "high",
    };
  }

  if (SPAM_REPEAT_PATTERN.test(trimmed) || trimmed.length > 48) {
    return {
      code: "suspicious_username",
      label: "Format de pseudo anormal / spam",
      detail: `Pseudo excessivement long ou composé de caractères répétés (« ${trimmed.slice(0, 32)}… »).`,
      weight: 22,
      severity: "medium",
    };
  }

  return null;
}

interface SensitivityThresholds {
  flagScore: number;
  suspendScore: number;
  burst5mCount: number;
  burst1hCount: number;
  errorSpikeCount: number;
  adminProbeCount: number;
  authFailureCount: number;
  maxProfilesNormal: number;
}

export function getThresholdsForSensitivity(
  sensitivity: ModerationSensitivity,
): SensitivityThresholds {
  switch (sensitivity) {
    case "strict":
      return {
        flagScore: 30,
        suspendScore: 48,
        burst5mCount: 16,
        burst1hCount: 50,
        errorSpikeCount: 6,
        adminProbeCount: 1,
        authFailureCount: 3,
        maxProfilesNormal: 6,
      };
    case "lenient":
      return {
        flagScore: 48,
        suspendScore: 70,
        burst5mCount: 38,
        burst1hCount: 120,
        errorSpikeCount: 15,
        adminProbeCount: 3,
        authFailureCount: 6,
        maxProfilesNormal: 10,
      };
    case "balanced":
    default:
      return {
        flagScore: 36,
        suspendScore: 56,
        burst5mCount: 24,
        burst1hCount: 75,
        errorSpikeCount: 10,
        adminProbeCount: 2,
        authFailureCount: 4,
        maxProfilesNormal: 8,
      };
  }
}

export function computeRecommendedDurationMs(params: {
  riskScore: number;
  severity: ModerationSeverity;
  priorOffenses: number;
  hasCriticalProbe: boolean;
  maxAutoDurationHours: number;
}): number {
  const { riskScore, severity, priorOffenses, hasCriticalProbe, maxAutoDurationHours } = params;
  const maxMs = Math.max(1, maxAutoDurationHours) * HOUR_MS;

  // Critical repeat offender with unauthorized admin probes -> permanent suspension
  if (severity === "critical" && priorOffenses >= 3 && hasCriticalProbe) {
    return 0;
  }

  let baseHours = 1;
  if (riskScore >= 88 || severity === "critical") {
    baseHours = 72;
  } else if (riskScore >= 72 || severity === "high") {
    baseHours = 24;
  } else if (riskScore >= 58) {
    baseHours = 6;
  } else {
    baseHours = 1;
  }

  // Repeat offense escalation ladder
  let escalatedHours = baseHours;
  if (priorOffenses === 1) {
    escalatedHours = baseHours * 2;
  } else if (priorOffenses === 2) {
    escalatedHours = baseHours * 4;
  } else if (priorOffenses >= 3) {
    escalatedHours = Math.max(168, baseHours * 6);
  }

  // Snap to clean operational durations
  const ladder = [1, 6, 24, 72, 168, 720];
  const snappedHours = ladder.find((h) => h >= escalatedHours) ?? 720;
  const computedMs = snappedHours * HOUR_MS;
  return Math.min(computedMs, maxMs);
}

export function evaluateUserBehavior(
  input: ModerationUserInput,
  rawConfig: ModerationBotConfig = DEFAULT_MODERATION_CONFIG,
  nowMs = Date.now(),
): ModerationEvaluation {
  const config = sanitizeModerationConfig(rawConfig);
  const protectedReason = getProtectedAccountReason(
    input.discordId,
    input.role,
    config.whitelistUserIds,
  );
  const evaluatedAt = new Date(nowMs).toISOString();

  // Protected accounts (Owner, Founder, Whitelist) are NEVER flagged or suspended.
  // Staff accounts are evaluated and auto-suspendable just like regular members.
  if (protectedReason) {
    return {
      discordId: input.discordId,
      username: input.username,
      avatar: input.avatar ?? null,
      role: input.role,
      protectedReason,
      riskScore: 0,
      severity: "low",
      shouldFlag: false,
      shouldSuspend: false,
      recommendedDurationMs: null,
      recommendedDurationLabel: "Protégé",
      signals: [],
      summary:
        protectedReason === "whitelist"
          ? "Compte inscrit sur la liste blanche de modération."
          : "Compte protégé (Fondateur).",
      evaluatedAt,
      isCurrentlyBanned: Boolean(input.isBanned),
      priorOffenses: Math.max(0, input.priorOffenses ?? 0),
    };
  }

  const thresholds = getThresholdsForSensitivity(config.sensitivity);
  const signals: ModerationSignal[] = [];

  // Filter logs belonging to this user within recent windows
  const userLogs = input.logs.filter((entry) => entry.userId === input.discordId);
  const fiveMinAgo = nowMs - 5 * 60 * 1000;
  const oneHourAgo = nowMs - HOUR_MS;
  const dayAgo = nowMs - DAY_MS;

  let events5m = 0;
  let events1h = 0;
  let errorEvents1h = 0;
  let adminProbes24h = 0;
  let authAnomalies24h = 0;
  let aiDanger24h = 0;
  let aiWarning24h = 0;
  let aiAttention24h = 0;

  for (const log of userLogs) {
    const ts = Date.parse(log.createdAt);
    if (!Number.isFinite(ts) || ts > nowMs + 60_000) continue;

    if (ts >= fiveMinAgo) events5m += 1;
    if (ts >= oneHourAgo) {
      events1h += 1;
      if (
        log.level === "error" ||
        (typeof log.statusCode === "number" && (log.statusCode === 429 || log.statusCode >= 500))
      ) {
        errorEvents1h += 1;
      }
    }
    if (ts >= dayAgo) {
      const path = (log.path ?? "").toLowerCase();
      const eventType = (log.eventType ?? "").toLowerCase();
      const isAdminPath = path.startsWith("/api/admin") || path.startsWith("/admin");
      const isUnauthorized = log.statusCode === 401 || log.statusCode === 403;
      if (
        (isAdminPath && isUnauthorized) ||
        eventType.includes("unauthorized_admin") ||
        eventType.includes("forbidden_admin")
      ) {
        adminProbes24h += 1;
      }
      if (
        log.category === "auth" &&
        (log.level === "warning" || log.level === "error") &&
        (eventType.includes("csrf") ||
          eventType.includes("denied") ||
          eventType.includes("failed") ||
          eventType.includes("invalid"))
      ) {
        authAnomalies24h += 1;
      }
      if (eventType === "ai:safety_danger") {
        aiDanger24h += 1;
      } else if (eventType === "ai:safety_warning") {
        aiWarning24h += 1;
      } else if (eventType === "ai:safety_attention") {
        aiAttention24h += 1;
      }
    }
  }

  // 1. Unauthorized admin / privileged probes (highest security weight)
  if (adminProbes24h >= thresholds.adminProbeCount) {
    const isCritical = adminProbes24h >= thresholds.adminProbeCount + 2;
    signals.push({
      code: "admin_probe",
      label: "Tentatives d'accès admin non autorisées",
      detail: `${adminProbes24h} tentative(s) refusée(s) (401/403) sur des routes d'administration en 24 h.`,
      weight: isCritical ? 64 : 46,
      severity: isCritical ? "critical" : "high",
    });
  }

  // 2. Activity burst / flooding
  if (events5m >= thresholds.burst5mCount || events1h >= thresholds.burst1hCount) {
    const extreme =
      events5m >= thresholds.burst5mCount * 2 || events1h >= thresholds.burst1hCount * 2;
    signals.push({
      code: "activity_burst",
      label: "Rafale d'activité anormale",
      detail: `${events5m} événements en 5 min (${events1h} en 1 h), compatible avec un script ou du spam.`,
      weight: extreme ? 48 : 32,
      severity: extreme ? "high" : "medium",
    });
  }

  // 3. Repeated API errors / rate-limit abuse
  if (errorEvents1h >= thresholds.errorSpikeCount) {
    const severe = errorEvents1h >= thresholds.errorSpikeCount * 2;
    signals.push({
      code: "error_spike",
      label: "Abus de requêtes / pic d'erreurs",
      detail: `${errorEvents1h} erreurs serveur ou limites de débit déclenchées sur la dernière heure.`,
      weight: severe ? 38 : 24,
      severity: severe ? "high" : "medium",
    });
  }

  // 4. Auth anomalies (CSRF / repeated failures)
  if (authAnomalies24h >= thresholds.authFailureCount) {
    signals.push({
      code: "auth_anomaly",
      label: "Anomalies d'authentification répétées",
      detail: `${authAnomalies24h} échecs OAuth/CSRF détectés sur les dernières 24 h.`,
      weight: 28,
      severity: "medium",
    });
  }

  // 5. Suspicious username
  const usernameSignal = analyzeUsername(input.username);
  if (usernameSignal) {
    signals.push(usernameSignal);
  }

  // 6. Very recent Discord account combined with suspicious velocity or abnormal watch/list churn
  if (input.discordCreatedAt) {
    const createdMs = Date.parse(input.discordCreatedAt);
    if (Number.isFinite(createdMs)) {
      const ageDays = (nowMs - createdMs) / DAY_MS;
      const suspiciousFreshVelocity =
        ageDays < 7 &&
        (events1h >= Math.floor(thresholds.burst1hCount * 0.45) ||
          adminProbes24h > 0 ||
          Boolean(usernameSignal));
      if (suspiciousFreshVelocity) {
        signals.push({
          code: "new_account_velocity",
          label: "Compte Discord très récent à risque",
          detail: `Compte créé il y a ${Math.max(0, Math.floor(ageDays))} jour(s) combiné à une activité suspecte.`,
          weight: 26,
          severity: "medium",
        });
      }
    }
  }

  // 7. Excessive profiles / impossible watch churn
  const profilesCount = Math.max(0, input.profilesCount ?? 0);
  if (profilesCount > thresholds.maxProfilesNormal) {
    signals.push({
      code: "profile_abuse",
      label: "Création excessive de profils",
      detail: `${profilesCount} profils associés à ce compte (seuil normal : ${thresholds.maxProfilesNormal}).`,
      weight: 24,
      severity: "medium",
    });
  }

  // 7b. Règles de sécurité IA (Dangereux / Avertissement / Attention)
  if (aiDanger24h > 0) {
    const isCritical = aiDanger24h >= 2;
    signals.push({
      code: "ai_safety_danger",
      label: "Règle IA Dangereux (Rouge) déclenchée",
      detail: `${aiDanger24h} requête(s) IA classée(s) Dangereux en 24 h (NSFW/hentai, intrusion ou contenu critique).`,
      weight: isCritical ? 76 : 58,
      severity: isCritical ? "critical" : "high",
    });
  }

  if (aiWarning24h > 0) {
    const escalated = aiWarning24h >= 3;
    signals.push({
      code: "ai_safety_warning",
      label: "Avertissements IA (Orange) détectés",
      detail: `${aiWarning24h} avertissement(s) IA en 24 h (contournement, abus ou suggestif).`,
      weight: escalated ? 48 : 22 + Math.min(20, (aiWarning24h - 1) * 10),
      severity: escalated ? "high" : "medium",
    });
  }

  if (aiAttention24h >= 2) {
    signals.push({
      code: "ai_safety_attention",
      label: "Alertes Attention IA répétées (Jaune)",
      detail: `${aiAttention24h} signalement(s) préventif(s) Jaune enregistrés en 24 h.`,
      weight: 16,
      severity: "low",
    });
  }

  // 8. Repeat offense history
  const priorOffenses = Math.max(0, input.priorOffenses ?? 0);
  if (priorOffenses > 0 && signals.length > 0) {
    signals.push({
      code: "repeat_offender",
      label: "Compte récidiviste",
      detail: `${priorOffenses} incident(s) de modération antérieur(s) enregistré(s) par le bot.`,
      weight: Math.min(25, priorOffenses * 10),
      severity: priorOffenses >= 2 ? "high" : "medium",
    });
  }

  const rawScore = signals.reduce((sum, s) => sum + s.weight, 0);
  const riskScore = Math.min(100, Math.max(0, Math.round(rawScore)));

  let severity: ModerationSeverity = "low";
  if (riskScore >= 80 || signals.some((s) => s.severity === "critical")) {
    severity = "critical";
  } else if (riskScore >= 56) {
    severity = "high";
  } else if (riskScore >= thresholds.flagScore) {
    severity = "medium";
  }

  const shouldFlag =
    config.enabled &&
    signals.length > 0 &&
    riskScore >= thresholds.flagScore &&
    (severity !== "medium" || config.notifyOnMedium);

  const shouldSuspend =
    config.enabled &&
    config.autoSuspend &&
    riskScore >= thresholds.suspendScore &&
    signals.length > 0;

  const hasCriticalProbe = signals.some((s) => s.code === "admin_probe");
  const recommendedDurationMs =
    riskScore >= thresholds.suspendScore
      ? computeRecommendedDurationMs({
          riskScore,
          severity,
          priorOffenses,
          hasCriticalProbe,
          maxAutoDurationHours: config.maxAutoDurationHours,
        })
      : null;

  const summary =
    signals.length === 0
      ? "Aucun comportement anormal détecté."
      : signals
          .slice(0, 2)
          .map((s) => s.label)
          .join(" · ");

  return {
    discordId: input.discordId,
    username: input.username,
    avatar: input.avatar ?? null,
    role: input.role,
    protectedReason: null,
    riskScore,
    severity,
    shouldFlag,
    shouldSuspend,
    recommendedDurationMs,
    recommendedDurationLabel: formatDurationLabel(recommendedDurationMs),
    signals,
    summary,
    evaluatedAt,
    isCurrentlyBanned: Boolean(input.isBanned),
    priorOffenses,
  };
}
