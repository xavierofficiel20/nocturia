import type {
  AdminBotsStatePayload,
  AnalyticsPayload,
  HealthPayload,
  ModerationBotStatePayload,
  SiteStatusState,
  StatsPayload,
} from "@/components/admin/admin-types";

export type HealthTone = "healthy" | "warning" | "critical" | "maintenance";

export interface SystemHealthSummary {
  score: number;
  tone: HealthTone;
  badge: string;
  title: string;
  subtitle: string;
  onlineServices: number;
  totalServices: number;
  avgLatencyMs: number;
  unreadAlerts: number;
  botsOk: number;
  botsTotal: number;
}

export interface MemoryUsageSummary {
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  externalMb: number;
  heapPct: number;
  rssPct: number;
  tone: "healthy" | "warning" | "critical";
}

export interface TopAnimeBarItem {
  animeId: string;
  title: string;
  value: number;
  secondaryLabel: string;
  pct: number;
}

export interface LanguageBarItem {
  language: string;
  count: number;
  pct: number;
}

export interface BotFleetSummary {
  total: number;
  ok: number;
  warning: number;
  critical: number;
  idle: number;
  scorePct: number;
}

export type SimpleAdminSectionId =
  | "essential"
  | "users"
  | "security"
  | "agents"
  | "analytics"
  | "health"
  | "site"
  | "features"
  | "audit";

export interface SimpleAdminSectionMeta {
  id: SimpleAdminSectionId;
  label: string;
  shortLabel: string;
  description: string;
}

export const SIMPLE_ADMIN_SECTIONS: SimpleAdminSectionMeta[] = [
  {
    id: "essential",
    label: "Essentiel",
    shortLabel: "Essentiel",
    description: "Vue d'ensemble calme, alertes et actions immédiates",
  },
  {
    id: "users",
    label: "Membres & IP",
    shortLabel: "Membres",
    description: "Comptes, rôles, suspensions et bouclier IP",
  },
  {
    id: "security",
    label: "Sécurité & 7 Bots",
    shortLabel: "Sécurité",
    description: "Bots automatiques, alertes et incidents IA",
  },
  {
    id: "agents",
    label: "Agents IA",
    shortLabel: "22 IA",
    description: "Orchestrateur autonome et simulations de crise",
  },
  {
    id: "analytics",
    label: "Statistiques",
    shortLabel: "Stats",
    description: "Courbes d'activité, top animés et rétention",
  },
  {
    id: "health",
    label: "Serveur & API",
    shortLabel: "Serveur",
    description: "État des API, base de données et mémoire",
  },
  {
    id: "site",
    label: "Site & Annonces",
    shortLabel: "Site",
    description: "Maintenance, bandeau public et profils rapides",
  },
  {
    id: "features",
    label: "300 Réglages",
    shortLabel: "Réglages",
    description: "Tous les interrupteurs et réglages de Nocturia",
  },
  {
    id: "audit",
    label: "Journaux & Outils",
    shortLabel: "Journaux",
    description: "Audit, logs HTTP, diff config, Snowflake et exports",
  },
];

export function computeBotFleetSummary(
  botsState: AdminBotsStatePayload | null,
  expectedTotal = 7,
): BotFleetSummary {
  const reports = botsState?.reports ? Object.values(botsState.reports) : [];
  if (reports.length === 0) {
    const ok = botsState?.totals?.okCount ?? 0;
    const warning = botsState?.totals?.warningCount ?? 0;
    const critical = botsState?.totals?.criticalCount ?? 0;
    const counted = ok + warning + critical;
    const total = Math.max(expectedTotal, counted);
    const idle = Math.max(0, total - counted);
    const scorePct =
      counted === 0
        ? 100
        : Math.max(0, Math.min(100, Math.round(((ok + warning * 0.5) / total) * 100)));
    return { total, ok, warning, critical, idle, scorePct };
  }

  let ok = 0;
  let warning = 0;
  let critical = 0;
  let idle = 0;
  for (const r of reports) {
    if (r.status === "ok") ok += 1;
    else if (r.status === "warning") warning += 1;
    else if (r.status === "critical") critical += 1;
    else idle += 1;
  }
  const total = Math.max(expectedTotal, reports.length);
  const missingIdle = Math.max(0, total - reports.length);
  idle += missingIdle;
  const activeCount = ok + warning + critical;
  const scorePct =
    activeCount === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round(((ok + warning * 0.5 + idle) / total) * 100)));

  return { total, ok, warning, critical, idle, scorePct };
}

export function computeSystemHealthScore(params: {
  siteStatus: SiteStatusState;
  health: HealthPayload | null;
  moderation: ModerationBotStatePayload | null;
  botsState: AdminBotsStatePayload | null;
}): SystemHealthSummary {
  const { siteStatus, health, moderation, botsState } = params;
  const allServices = health ? [health.database, ...health.services] : [];
  const totalServices = allServices.length;
  const onlineServices = allServices.filter((s) => s.ok).length;
  const offlineCount = Math.max(0, totalServices - onlineServices);
  const avgLatencyMs =
    totalServices > 0
      ? Math.round(allServices.reduce((sum, s) => sum + (s.latency || 0), 0) / totalServices)
      : 0;

  const activeAlerts = (moderation?.alerts ?? []).filter((a) => a.status === "active");
  const unreadAlerts = moderation?.stats?.unreadAlerts ?? activeAlerts.length;
  const fleet = computeBotFleetSummary(botsState, 7);

  let score = 100;
  if (totalServices > 0 && offlineCount > 0) {
    score -= Math.min(45, Math.round((offlineCount / totalServices) * 55));
  }
  if (unreadAlerts > 0) {
    score -= Math.min(30, unreadAlerts * 8);
  }
  if (fleet.critical > 0) {
    score -= Math.min(25, fleet.critical * 12);
  } else if (fleet.warning > 0) {
    score -= Math.min(12, fleet.warning * 4);
  }
  if (avgLatencyMs > 1200) {
    score -= 10;
  } else if (avgLatencyMs > 600) {
    score -= 4;
  }
  score = Math.max(12, Math.min(100, score));

  if (siteStatus.isLocked) {
    return {
      score,
      tone: "maintenance",
      badge: "Maintenance active",
      title: "Le site est actuellement fermé aux visiteurs",
      subtitle:
        siteStatus.reasonMessage ||
        "Seuls les administrateurs peuvent naviguer sur Nocturia tant que le verrouillage est actif.",
      onlineServices,
      totalServices,
      avgLatencyMs,
      unreadAlerts,
      botsOk: fleet.ok,
      botsTotal: fleet.total,
    };
  }

  if (unreadAlerts > 0 || fleet.critical > 0) {
    return {
      score,
      tone: "critical",
      badge:
        unreadAlerts > 0
          ? `${unreadAlerts} alerte${unreadAlerts > 1 ? "s" : ""} à vérifier`
          : `${fleet.critical} point${fleet.critical > 1 ? "s" : ""} critique${fleet.critical > 1 ? "s" : ""}`,
      title: "Une vérification rapide est recommandée",
      subtitle:
        unreadAlerts > 0
          ? "Le bot de protection a signalé un ou plusieurs comptes à contrôler ci-dessous."
          : "Un ou plusieurs bots de contrôle signalent une anomalie à examiner.",
      onlineServices,
      totalServices,
      avgLatencyMs,
      unreadAlerts,
      botsOk: fleet.ok,
      botsTotal: fleet.total,
    };
  }

  if (totalServices > 0 && offlineCount > 0) {
    return {
      score,
      tone: "warning",
      badge: `${onlineServices}/${totalServices} services actifs`,
      title: "Le site est ouvert, un service externe répond lentement",
      subtitle:
        "La navigation reste disponible, mais une source externe ou la base de données signale un ralentissement.",
      onlineServices,
      totalServices,
      avgLatencyMs,
      unreadAlerts,
      botsOk: fleet.ok,
      botsTotal: fleet.total,
    };
  }

  return {
    score,
    tone: "healthy",
    badge: "Opérationnel",
    title: "Tout fonctionne parfaitement",
    subtitle:
      "Nocturia est ouvert au public, les services répondent normalement et aucune alerte n'est en attente.",
    onlineServices,
    totalServices,
    avgLatencyMs,
    unreadAlerts,
    botsOk: fleet.ok,
    botsTotal: fleet.total,
  };
}

export function computeMemoryUsage(
  stats: StatsPayload | null,
  health: HealthPayload | null,
  warnMb = 512,
): MemoryUsageSummary {
  const srv = stats?.server ?? health?.server;
  const rssMb = Math.max(0, Math.round(srv?.memoryMb ?? 0));
  const heapUsedMb = Math.max(0, Math.round(srv?.heapUsedMb ?? 0));
  const heapTotalMb = Math.max(0, Math.round(srv?.heapTotalMb ?? 0));
  const externalMb = Math.max(0, Math.round(srv?.externalMb ?? 0));
  const safeWarn = Math.max(128, warnMb);
  const heapPct = heapTotalMb > 0 ? Math.min(100, Math.round((heapUsedMb / heapTotalMb) * 100)) : 0;
  const rssPct = Math.min(100, Math.round((rssMb / safeWarn) * 100));
  const tone: MemoryUsageSummary["tone"] =
    heapPct >= 88 || rssPct >= 95
      ? "critical"
      : heapPct >= 72 || rssPct >= 75
        ? "warning"
        : "healthy";

  return { rssMb, heapUsedMb, heapTotalMb, externalMb, heapPct, rssPct, tone };
}

export function computeTopAnimeBars(
  items: AnalyticsPayload["topWatchedAnime"] | undefined,
  limit = 5,
): TopAnimeBarItem[] {
  if (!items || items.length === 0) return [];
  const sliced = items.slice(0, limit);
  const maxVal = Math.max(1, ...sliced.map((a) => a.views));
  return sliced.map((a) => ({
    animeId: a.animeId,
    title: a.title,
    value: a.views,
    secondaryLabel: `${a.uniqueProfiles} profil${a.uniqueProfiles > 1 ? "s" : ""}`,
    pct: Math.max(8, Math.round((a.views / maxVal) * 100)),
  }));
}

export function computeLanguageDistribution(
  items: AnalyticsPayload["languageBreakdown"] | undefined,
): LanguageBarItem[] {
  if (!items || items.length === 0) return [];
  const total = items.reduce((acc, item) => acc + Math.max(0, item.count), 0);
  if (total <= 0) return items.map((i) => ({ language: i.language, count: i.count, pct: 0 }));
  return items.map((item) => ({
    language: item.language,
    count: item.count,
    pct: Math.round((Math.max(0, item.count) / total) * 100),
  }));
}
