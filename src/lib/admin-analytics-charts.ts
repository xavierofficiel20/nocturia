/* ============================================================================
   Nocturia Admin — Moteur pur de préparation des graphiques analytiques
   - Transformations déterministes et testables pour tous les graphiques
     (moyenne mobile, cumulatif, radar 6 axes, entonnoir de rétention,
      rythme hebdomadaire, fidélité par animé, benchmark latence API P95).
   ============================================================================ */

import type {
  AdminUserRow,
  AnalyticsPayload,
  HealthPayload,
  SiteActivityLogEntry,
  StatsPayload,
} from "@/components/admin/admin-types";

export interface EnrichedTimelinePoint {
  date: string;
  label: string;
  watches: number;
  active: number;
  signups: number;
  watchesMovingAvg: number;
  activeMovingAvg: number;
  cumulativeWatches: number;
  cumulativeSignups: number;
  watchesPerActive: number;
}

export interface TimelineInsights {
  points: EnrichedTimelinePoint[];
  totalWatches: number;
  totalSignups: number;
  avgDailyWatches: number;
  avgDailyActive: number;
  peakDayLabel: string | null;
  peakDayWatches: number;
  trendPct: number;
}

export function computeTimelineInsights(
  timeline: AnalyticsPayload["timeline"] | undefined,
): TimelineInsights {
  const rows = Array.isArray(timeline) ? timeline : [];
  if (rows.length === 0) {
    return {
      points: [],
      totalWatches: 0,
      totalSignups: 0,
      avgDailyWatches: 0,
      avgDailyActive: 0,
      peakDayLabel: null,
      peakDayWatches: 0,
      trendPct: 0,
    };
  }

  let runningWatches = 0;
  let runningSignups = 0;
  let totalActive = 0;
  let peakDayLabel: string | null = null;
  let peakDayWatches = -1;

  const points: EnrichedTimelinePoint[] = rows.map((row, idx) => {
    const watches = Math.max(0, Number(row.watches) || 0);
    const active = Math.max(0, Number(row.active) || 0);
    const signups = Math.max(0, Number(row.signups) || 0);

    runningWatches += watches;
    runningSignups += signups;
    totalActive += active;

    if (watches > peakDayWatches) {
      peakDayWatches = watches;
      peakDayLabel = row.label;
    }

    const windowStart = Math.max(0, idx - 2);
    const slice = rows.slice(windowStart, idx + 1);
    const watchesMovingAvg = Math.round(
      slice.reduce((acc, item) => acc + Math.max(0, Number(item.watches) || 0), 0) / slice.length,
    );
    const activeMovingAvg = Math.round(
      slice.reduce((acc, item) => acc + Math.max(0, Number(item.active) || 0), 0) / slice.length,
    );
    const watchesPerActive = active > 0 ? Number((watches / active).toFixed(1)) : 0;

    return {
      date: row.date,
      label: row.label,
      watches,
      active,
      signups,
      watchesMovingAvg,
      activeMovingAvg,
      cumulativeWatches: runningWatches,
      cumulativeSignups: runningSignups,
      watchesPerActive,
    };
  });

  // Compare second half vs first half for directional trend %
  let trendPct = 0;
  if (points.length >= 2) {
    const mid = Math.floor(points.length / 2);
    const firstAvg = points.slice(0, mid).reduce((acc, p) => acc + p.watches, 0) / Math.max(1, mid);
    const secondAvg =
      points.slice(mid).reduce((acc, p) => acc + p.watches, 0) / Math.max(1, points.length - mid);
    if (firstAvg > 0) {
      trendPct = Math.round(((secondAvg - firstAvg) / firstAvg) * 100);
    } else if (secondAvg > 0) {
      trendPct = 100;
    }
  }

  return {
    points,
    totalWatches: runningWatches,
    totalSignups: runningSignups,
    avgDailyWatches: Math.round(runningWatches / points.length),
    avgDailyActive: Math.round(totalActive / points.length),
    peakDayLabel,
    peakDayWatches: Math.max(0, peakDayWatches),
    trendPct,
  };
}

export interface RadarAxisPoint {
  axis: string;
  score: number;
  target: number;
  detail: string;
}

export function computePlatformRadarData(
  analytics: AnalyticsPayload | null,
  stats: StatsPayload | null,
  health: HealthPayload | null,
): RadarAxisPoint[] {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const eng = analytics?.engagement;

  const allServices = health ? [health.database, ...health.services] : [];
  const apiUptime =
    allServices.length > 0
      ? Math.round(
          allServices.reduce((acc, s) => acc + (s.ok ? (s.stats?.uptime ?? 100) : 0), 0) /
            allServices.length,
        )
      : 100;

  const active24hPct = stats?.derived.active24hRatePct ?? 0;
  const retention7d = eng?.retention7dPct ?? 0;
  const retention30d = eng?.retention30dPct ?? 0;
  const completion = eng?.completionRatePct ?? 0;
  const favorites = eng?.favoriteRatePct ?? 0;

  return [
    {
      axis: "Rétention 7 j",
      score: clamp(retention7d),
      target: 60,
      detail: `${retention7d}% de retour hebdo`,
    },
    {
      axis: "Rétention 30 j",
      score: clamp(retention30d),
      target: 75,
      detail: `${retention30d}% de fidélité mensuelle`,
    },
    {
      axis: "Complétion",
      score: clamp(completion),
      target: 65,
      detail: `${completion}% d'animés terminés`,
    },
    {
      axis: "Favoris",
      score: clamp(favorites * 2),
      target: 65,
      detail: `${favorites}% d'animés en favoris (normalisé)`,
    },
    {
      axis: "Activité 24 h",
      score: clamp(active24hPct * 2.5),
      target: 60,
      detail: `${active24hPct}% des inscrits actifs aujourd'hui`,
    },
    {
      axis: "Santé API",
      score: clamp(apiUptime),
      target: 95,
      detail: `${apiUptime}% de disponibilité moyenne`,
    },
  ];
}

export interface FunnelStage {
  id: string;
  label: string;
  count: number;
  pctOfTotal: number;
  stepConversionPct: number;
  color: string;
}

export function computeAccountFunnel(
  analytics: AnalyticsPayload | null,
  stats: StatsPayload | null,
): FunnelStage[] {
  const acc = analytics?.accountHealth;
  const total = Math.max(0, acc?.total ?? stats?.counts.users ?? 0);
  const active30d = Math.min(total, Math.max(0, acc?.active30d ?? stats?.counts.active7d ?? 0));
  const active7d = Math.min(active30d, Math.max(0, acc?.active7d ?? stats?.counts.active7d ?? 0));
  const active24h = Math.min(active7d, Math.max(0, acc?.active24h ?? stats?.counts.active24h ?? 0));

  const pctOf = (value: number, base: number) =>
    base > 0 ? Math.min(100, Math.round((value / base) * 100)) : 0;

  return [
    {
      id: "total",
      label: "Comptes inscrits",
      count: total,
      pctOfTotal: total > 0 ? 100 : 0,
      stepConversionPct: 100,
      color: "#8b5cf6",
    },
    {
      id: "active30d",
      label: "Actifs sur 30 jours",
      count: active30d,
      pctOfTotal: pctOf(active30d, total),
      stepConversionPct: pctOf(active30d, total),
      color: "#6366f1",
    },
    {
      id: "active7d",
      label: "Actifs cette semaine",
      count: active7d,
      pctOfTotal: pctOf(active7d, total),
      stepConversionPct: pctOf(active7d, active30d),
      color: "#38bdf8",
    },
    {
      id: "active24h",
      label: "Actifs aujourd'hui",
      count: active24h,
      pctOfTotal: pctOf(active24h, total),
      stepConversionPct: pctOf(active24h, active7d),
      color: "#34d399",
    },
  ];
}

export interface WeekdayActivityPoint {
  day: string;
  avgWatches: number;
  avgActive: number;
  samples: number;
}

const WEEKDAY_LABELS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] as const;

export function computeWeekdayActivity(
  timeline: AnalyticsPayload["timeline"] | undefined,
): WeekdayActivityPoint[] {
  const buckets = WEEKDAY_LABELS.map((day) => ({
    day,
    watchesSum: 0,
    activeSum: 0,
    samples: 0,
  }));

  for (const row of timeline ?? []) {
    const parsed = new Date(`${row.date}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) continue;
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const idx = (parsed.getUTCDay() + 6) % 7;
    const bucket = buckets[idx];
    if (!bucket) continue;
    bucket.watchesSum += Math.max(0, Number(row.watches) || 0);
    bucket.activeSum += Math.max(0, Number(row.active) || 0);
    bucket.samples += 1;
  }

  return buckets.map((b) => ({
    day: b.day,
    avgWatches: b.samples > 0 ? Math.round(b.watchesSum / b.samples) : 0,
    avgActive: b.samples > 0 ? Math.round(b.activeSum / b.samples) : 0,
    samples: b.samples,
  }));
}

export interface HourlyActivityPoint {
  slot: string;
  events: number;
  logins: number;
}

export function computeHourlyActivity(
  siteLogs: SiteActivityLogEntry[] | undefined,
  users: AdminUserRow[] | undefined,
): HourlyActivityPoint[] {
  const slots = Array.from({ length: 12 }, (_, idx) => ({
    slot: `${String(idx * 2).padStart(2, "0")}h`,
    events: 0,
    logins: 0,
  }));

  for (const log of siteLogs ?? []) {
    const ts = new Date(log.createdAt);
    if (Number.isNaN(ts.getTime())) continue;
    const bucket = slots[Math.floor(ts.getHours() / 2)];
    if (bucket) bucket.events += 1;
  }

  for (const u of users ?? []) {
    if (!u.lastLoginAt) continue;
    const ts = new Date(u.lastLoginAt);
    if (Number.isNaN(ts.getTime())) continue;
    const bucket = slots[Math.floor(ts.getHours() / 2)];
    if (bucket) bucket.logins += 1;
  }

  return slots;
}

export interface AnimeLoyaltyPoint {
  animeId: string;
  title: string;
  shortTitle: string;
  views: number;
  uniqueProfiles: number;
  episodesPerViewer: number;
}

export function computeAnimeLoyaltyScatter(
  topWatched: AnalyticsPayload["topWatchedAnime"] | undefined,
  limit = 10,
): AnimeLoyaltyPoint[] {
  return (topWatched ?? []).slice(0, limit).map((item) => {
    const views = Math.max(0, Number(item.views) || 0);
    const uniqueProfiles = Math.max(1, Number(item.uniqueProfiles) || 0);
    return {
      animeId: item.animeId,
      title: item.title,
      shortTitle: item.title.length > 18 ? `${item.title.slice(0, 17)}…` : item.title,
      views,
      uniqueProfiles,
      episodesPerViewer: Number((views / uniqueProfiles).toFixed(1)),
    };
  });
}

export interface ListedAnimeComparisonPoint {
  animeId: string;
  title: string;
  shortTitle: string;
  total: number;
  favorites: number;
  favoriteRatioPct: number;
}

export function computeListedAnimeComparison(
  topListed: AnalyticsPayload["topListedAnime"] | undefined,
  limit = 8,
): ListedAnimeComparisonPoint[] {
  return (topListed ?? []).slice(0, limit).map((item) => {
    const total = Math.max(0, Number(item.total) || 0);
    const favorites = Math.min(total, Math.max(0, Number(item.favorites) || 0));
    return {
      animeId: item.animeId,
      title: item.title,
      shortTitle: item.title.length > 18 ? `${item.title.slice(0, 17)}…` : item.title,
      total,
      favorites,
      favoriteRatioPct: total > 0 ? Math.round((favorites / total) * 100) : 0,
    };
  });
}

export interface ApiLatencyBenchmarkPoint {
  key: string;
  name: string;
  shortName: string;
  current: number;
  avg: number;
  p95: number;
  uptime: number;
  ok: boolean;
}

export function computeApiLatencyBenchmark(
  health: HealthPayload | null,
): ApiLatencyBenchmarkPoint[] {
  if (!health) return [];
  const list = [health.database, ...health.services];
  return list.map((svc) => ({
    key: svc.key,
    name: svc.name,
    shortName: svc.name.split(" ")[0] ?? svc.name,
    current: Math.max(0, Math.round(svc.latency ?? 0)),
    avg: Math.max(0, Math.round(svc.stats?.avg ?? svc.latency ?? 0)),
    p95: Math.max(0, Math.round(svc.stats?.p95 ?? svc.latency ?? 0)),
    uptime: svc.stats?.uptime ?? (svc.ok ? 100 : 0),
    ok: svc.ok,
  }));
}

export type BreakdownDimension = "status" | "language" | "theme" | "role";

export interface BreakdownSlice {
  id: string;
  label: string;
  value: number;
  pct: number;
}

export function computeBreakdownDonut(
  analytics: AnalyticsPayload | null,
  dimension: BreakdownDimension,
): BreakdownSlice[] {
  if (!analytics) return [];

  let raw: Array<{ id: string; label: string; value: number }> = [];
  if (dimension === "status") {
    raw = (analytics.watchListByStatus ?? []).map((i) => ({
      id: i.status,
      label: i.label,
      value: Math.max(0, i.count),
    }));
  } else if (dimension === "language") {
    raw = (analytics.languageBreakdown ?? []).map((i) => ({
      id: i.language,
      label: i.language,
      value: Math.max(0, i.count),
    }));
  } else if (dimension === "theme") {
    raw = (analytics.themeBreakdown ?? []).slice(0, 6).map((i) => ({
      id: i.theme,
      label: i.theme.charAt(0).toUpperCase() + i.theme.slice(1),
      value: Math.max(0, i.count),
    }));
  } else {
    raw = (analytics.roleBreakdown ?? []).map((i) => ({
      id: i.role,
      label: i.label,
      value: Math.max(0, i.count),
    }));
  }

  const total = raw.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return [];

  return raw
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((item) => ({
      ...item,
      pct: Math.round((item.value / total) * 100),
    }));
}
