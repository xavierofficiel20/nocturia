import type {
  AdminFeatureValue,
  AdminRole,
  AuditSeverity,
  ServerAuditEntry,
  SiteActivityLogEntry,
  SiteLogCategory,
  SiteLogLevel,
} from "@/lib/admin-features";

import type {
  ActiveBotSuspension,
  ModerationAlert,
  ModerationAlertStatus,
  ModerationBotConfig,
  ModerationBotStatePayload,
  ModerationEvaluation,
  ModerationSensitivity,
  ModerationSeverity,
} from "@/lib/moderation-bot";

import type {
  AdminBotDefinition,
  AdminBotFinding,
  AdminBotId,
  AdminBotReport,
  AdminBotsStatePayload,
  AdminBotStatus,
} from "@/lib/admin-bots";

import type { BanShieldRecord } from "@/lib/ip-ban";

export type AdminUiMode = "simple" | "expert";

export type AdminWorkspaceId =
  | "command"
  | "overview"
  | "analytics"
  | "users"
  | "moderation"
  | "agents"
  | "health"
  | "site"
  | "features"
  | "audit";

export type {
  ActiveBotSuspension,
  AdminBotDefinition,
  AdminBotFinding,
  AdminBotId,
  AdminBotReport,
  AdminBotsStatePayload,
  AdminBotStatus,
  BanShieldRecord,
  ModerationAlert,
  ModerationAlertStatus,
  ModerationBotConfig,
  ModerationBotStatePayload,
  ModerationEvaluation,
  ModerationSensitivity,
  ModerationSeverity,
};

export type ReasonType = "maintenance" | "technical_issue" | "update" | "security" | "custom";

export interface AdminUserRow {
  discordId: string;
  username: string;
  avatar: string | null;
  role: AdminRole;
  isOwner?: boolean;
  discordCreatedAt: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  isBanned: boolean;
  banReason: string | null;
  banCleanReason?: string | null;
  banDurationLabel?: string | null;
  banExpiresAt?: string | null;
  bannedAt: string | null;
  profilesCount: number;
  historyCount: number;
  watchListCount: number;
  lastWatched: {
    title?: string;
    season?: number;
    episode?: number;
    profileName?: string | null;
    updated_at?: string;
  } | null;
}

export interface AdminUserDetails {
  user: AdminUserRow;
  profiles: Array<Record<string, unknown>>;
  watchHistory: Array<Record<string, unknown>>;
  watchList: Array<Record<string, unknown>>;
  lastWatched: Record<string, unknown> | null;
  settings: {
    theme?: string | null;
    preferred_language?: string | null;
    autoplay?: boolean | null;
  } | null;
}

export interface HealthService {
  key: string;
  name: string;
  category: string;
  ok: boolean;
  status: number;
  latency: number;
  configured?: boolean;
  error?: string;
  stats: {
    samples: number;
    avg: number;
    min: number;
    p50: number;
    p95: number;
    max: number;
    uptime: number;
  };
  history: number[];
}

export interface HealthPayload {
  ok: boolean;
  checkedAt: string;
  services: HealthService[];
  database: HealthService;
  server: {
    uptimeSeconds: number;
    node: string;
    platform: string;
    memoryMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
  };
}

export interface StatsPayload {
  ok: boolean;
  configured: boolean;
  counts: {
    users: number;
    banned: number;
    active24h: number;
    active7d: number;
    new7d: number;
    new30d: number;
    staff: number;
    founders: number;
    profiles: number;
    history: number;
    list: number;
  };
  derived: {
    active24hRatePct: number;
    banRatePct: number;
    staffRatioPct: number;
    avgProfilesPerUser: number;
    avgEpisodesPerUser: number;
    avgListPerUser: number;
  };
  server: {
    uptimeSeconds: number;
    node: string;
    platform: string;
    memoryMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
  };
}

export interface AnalyticsPayload {
  ok: boolean;
  configured: boolean;
  days: number;
  timeline: Array<{
    date: string;
    label: string;
    signups: number;
    active: number;
    watches: number;
  }>;
  topWatchedAnime: Array<{
    animeId: string;
    title: string;
    views: number;
    uniqueProfiles: number;
  }>;
  topListedAnime: Array<{
    animeId: string;
    title: string;
    total: number;
    favorites: number;
  }>;
  watchListByStatus: Array<{
    status: string;
    label: string;
    count: number;
  }>;
  languageBreakdown: Array<{
    language: string;
    count: number;
  }>;
  themeBreakdown: Array<{
    theme: string;
    count: number;
  }>;
  roleBreakdown: Array<{
    role: string;
    label: string;
    count: number;
  }>;
  accountHealth: {
    total: number;
    active24h: number;
    active7d: number;
    active30d: number;
    inactive30d: number;
    banned: number;
  };
  engagement: {
    avgProfilesPerUser: number;
    avgEpisodesPerUser: number;
    avgListPerUser: number;
    favoriteRatePct: number;
    completionRatePct: number;
    retention7dPct: number;
    retention30dPct: number;
  };
  aiStatus: {
    configuredProviders: string[];
    primaryProvider: string | null;
    activeModel: string;
    toolCount: number;
    maxTokensLimit: number | null;
    rateLimitPerMin: number;
  };
}

export interface SiteStatusState {
  isLocked: boolean;
  reasonType: ReasonType;
  reasonTitle: string;
  reasonMessage: string;
  updatedAt?: string | null;
}

export interface AdminConfigState {
  totalFeatures: number;
  values: Record<string, AdminFeatureValue>;
  modifiedCount: number;
  preset: string;
  updatedAt: string | null;
  updatedBy: string | null;
  storage?: "supabase" | "memory";
  persisted?: boolean;
  storageError?: string | null;
}

export type AuditEntry = ServerAuditEntry;
export type { AdminRole, AuditSeverity, SiteActivityLogEntry, SiteLogCategory, SiteLogLevel };

export const REASON_LABELS: Record<ReasonType, string> = {
  maintenance: "Maintenance",
  technical_issue: "Problème technique",
  update: "Mise à jour",
  security: "Sécurité",
  custom: "Information",
};

export const WORKSPACE_LABELS: Record<AdminWorkspaceId, string> = {
  command: "Poste de Commandement NOC",
  overview: "Vue d'ensemble",
  analytics: "Analytique complète",
  users: "Utilisateurs & RBAC",
  moderation: "Centre des 7 Bots",
  agents: "Orchestrateur IA (22 Agents)",
  health: "Santé API & Serveur",
  site: "Site & Annonces",
  features: "Centre 300 Fonctions",
  audit: "Audit & Outils",
};

export function formatNum(value: number | undefined | null, compact = false): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  if (compact && Math.abs(num) >= 1000) {
    return new Intl.NumberFormat("fr-FR", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(num);
  }
  return new Intl.NumberFormat("fr-FR").format(num);
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return withTime
    ? d.toLocaleString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : d.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return "Jamais";
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return "—";
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `Il y a ${diffDays} j`;
  return formatDate(value);
}

export function formatUptime(seconds: number | undefined): string {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}j ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins} min`;
}

export function roleLabel(role: AdminRole | undefined): string {
  if (role === "founder") return "Fondateur";
  if (role === "staff") return "Staff";
  return "Membre";
}
