import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Download, RefreshCw } from "lucide-react";
import {
  computeAccountFunnel,
  computeAnimeLoyaltyScatter,
  computeApiLatencyBenchmark,
  computeBreakdownDonut,
  computeHourlyActivity,
  computeListedAnimeComparison,
  computePlatformRadarData,
  computeTimelineInsights,
  computeWeekdayActivity,
  type BreakdownDimension,
} from "@/lib/admin-analytics-charts";
import type { AdminFeatureValue } from "@/lib/admin-features";
import {
  formatNum,
  type AdminUserRow,
  type AnalyticsPayload,
  type HealthPayload,
  type SiteActivityLogEntry,
  type StatsPayload,
} from "./admin-types";
import { HorizontalMeter } from "./AdminVisualPrimitives";

interface AdminAnalyticsSectionProps {
  analytics: AnalyticsPayload | null;
  stats: StatsPayload | null;
  health?: HealthPayload | null;
  users?: AdminUserRow[];
  siteLogs?: SiteActivityLogEntry[];
  days: number;
  loading: boolean;
  featureValues: Record<string, AdminFeatureValue>;
  onChangeDays: (days: number) => void;
  onRefresh: () => void;
  onRunAction: (actionKind: string, label?: string) => void;
}

type TimelineViewMode = "composed" | "area" | "bar" | "cumulative";
type SeriesKey = "watches" | "active" | "signups" | "movingAvg";

const CHART_COLORS = ["#8b5cf6", "#38bdf8", "#34d399", "#f59e0b", "#f43f5e", "#a78bfa"];

const TOOLTIP_STYLE = {
  backgroundColor: "#0c0e15",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "#f4f4f5",
};

export function AdminAnalyticsSection({
  analytics,
  stats,
  health = null,
  users = [],
  siteLogs = [],
  days,
  loading,
  featureValues,
  onChangeDays,
  onRefresh,
  onRunAction,
}: AdminAnalyticsSectionProps) {
  const defaultMode = String(featureValues["analytics_chart_mode"] ?? "composed");
  const showGrid = featureValues["analytics_show_gridlines"] !== false;
  const topLimit = Math.min(25, Math.max(5, Number(featureValues["analytics_top_limit"] ?? 10)));

  const [timelineMode, setTimelineMode] = useState<TimelineViewMode>(
    defaultMode === "bar" ? "bar" : defaultMode === "area" ? "area" : "composed",
  );
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    watches: true,
    active: true,
    signups: true,
    movingAvg: true,
  });
  const [showAvgLine, setShowAvgLine] = useState(true);
  const [showRadarTarget, setShowRadarTarget] = useState(true);
  const [animeVizMode, setAnimeVizMode] = useState<"ranking" | "scatter">("ranking");
  const [listedVizMode, setListedVizMode] = useState<"chart" | "table">("chart");
  const [listedSortBy, setListedSortBy] = useState<"total" | "favorites" | "ratio">("total");
  const [rhythmMode, setRhythmMode] = useState<"weekday" | "hourly">("weekday");
  const [breakdownDim, setBreakdownDim] = useState<BreakdownDimension>("status");

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.watches && !next.active && !next.signups && !next.movingAvg) {
        return prev;
      }
      return next;
    });
  };

  const timelineInsights = useMemo(
    () => computeTimelineInsights(analytics?.timeline),
    [analytics?.timeline],
  );
  const radarData = useMemo(
    () => computePlatformRadarData(analytics, stats, health),
    [analytics, stats, health],
  );
  const funnelStages = useMemo(() => computeAccountFunnel(analytics, stats), [analytics, stats]);
  const animeLoyalty = useMemo(
    () => computeAnimeLoyaltyScatter(analytics?.topWatchedAnime, Math.min(10, topLimit)),
    [analytics?.topWatchedAnime, topLimit],
  );
  const listedComparison = useMemo(() => {
    const base = computeListedAnimeComparison(analytics?.topListedAnime, Math.min(8, topLimit));
    return [...base].sort((a, b) => {
      if (listedSortBy === "favorites") return b.favorites - a.favorites;
      if (listedSortBy === "ratio") return b.favoriteRatioPct - a.favoriteRatioPct;
      return b.total - a.total;
    });
  }, [analytics?.topListedAnime, topLimit, listedSortBy]);
  const weekdayData = useMemo(
    () => computeWeekdayActivity(analytics?.timeline),
    [analytics?.timeline],
  );
  const hourlyData = useMemo(() => computeHourlyActivity(siteLogs, users), [siteLogs, users]);
  const donutData = useMemo(
    () => computeBreakdownDonut(analytics, breakdownDim),
    [analytics, breakdownDim],
  );
  const donutTotal = useMemo(
    () => donutData.reduce((acc, item) => acc + item.value, 0),
    [donutData],
  );
  const apiBenchmarks = useMemo(() => computeApiLatencyBenchmark(health), [health]);

  const engagementCards = [
    {
      label: "Rétention 7 jours",
      value: `${analytics?.engagement.retention7dPct ?? 0} %`,
      sub: `${formatNum(analytics?.accountHealth.active7d)} membres actifs`,
      pct: analytics?.engagement.retention7dPct ?? 0,
      tone: "primary" as const,
    },
    {
      label: "Rétention 30 jours",
      value: `${analytics?.engagement.retention30dPct ?? 0} %`,
      sub: `${formatNum(analytics?.accountHealth.inactive30d)} inactifs > 30 j`,
      pct: analytics?.engagement.retention30dPct ?? 0,
      tone: "emerald" as const,
    },
    {
      label: "Taux de complétion",
      value: `${analytics?.engagement.completionRatePct ?? 0} %`,
      sub: "Animés marqués Terminés",
      pct: analytics?.engagement.completionRatePct ?? 0,
      tone: "sky" as const,
    },
    {
      label: "Taux de favoris",
      value: `${analytics?.engagement.favoriteRatePct ?? 0} %`,
      sub: "Part d'animés en favoris",
      pct: Math.min(100, (analytics?.engagement.favoriteRatePct ?? 0) * 2),
      tone: "amber" as const,
    },
    {
      label: "Profils / compte",
      value: String(analytics?.engagement.avgProfilesPerUser ?? 0),
      sub: `${formatNum(stats?.counts.profiles)} profils au total`,
      pct: Math.min(100, Math.round(((analytics?.engagement.avgProfilesPerUser ?? 0) / 4) * 100)),
      tone: "primary" as const,
    },
    {
      label: "Épisodes / compte",
      value: String(analytics?.engagement.avgEpisodesPerUser ?? 0),
      sub: `${formatNum(stats?.counts.history)} lectures enregistrées`,
      pct: Math.min(100, Math.round(((analytics?.engagement.avgEpisodesPerUser ?? 0) / 25) * 100)),
      tone: "emerald" as const,
    },
  ];

  const avgWatchesPerActive = useMemo(() => {
    if (timelineInsights.points.length === 0) return 0;
    const sum = timelineInsights.points.reduce((acc, p) => acc + p.watchesPerActive, 0);
    return Number((sum / timelineInsights.points.length).toFixed(1));
  }, [timelineInsights.points]);

  return (
    <div data-testid="admin-analytics-studio" className="space-y-6">
      {/* En-tête analytique */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">
            Studio d&apos;analyse &amp; graphiques
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Tendances, entonnoir de rétention, fidélité par animé, rythme d&apos;audience et
            performances API
            {timelineInsights.peakDayLabel ? (
              <>
                {" · "}Pic :{" "}
                <span className="font-mono text-zinc-200">{timelineInsights.peakDayLabel}</span> (
                {formatNum(timelineInsights.peakDayWatches)} vues)
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0e1017] p-0.5 text-xs">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDays(d)}
                className={
                  days === d
                    ? "rounded-lg bg-white/[0.12] px-3 py-1.5 font-semibold text-white whitespace-nowrap"
                    : "rounded-lg px-3 py-1.5 text-zinc-400 hover:text-zinc-200 whitespace-nowrap"
                }
              >
                {d} j
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#0e1017] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("export_analytics_json", "Export analytique JSON")}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#0e1017] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("export_top_anime_csv", "Export Top animés CSV")}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#0e1017] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Top CSV</span>
          </button>
        </div>
      </div>

      {/* 1. Bandeau de 6 KPI d'engagement avec barres proportionnelles */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {engagementCards.map((card) => (
          <div
            key={card.label}
            className="nx-admin-expert-pane flex flex-col justify-between gap-2.5 rounded-2xl p-4"
          >
            <p className="text-xs font-medium text-zinc-400">{card.label}</p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-white">{card.value}</p>
            <div className="space-y-1.5">
              <HorizontalMeter pct={card.pct} tone={card.tone} />
              <p className="truncate text-[11px] text-zinc-500">{card.sub}</p>
            </div>
          </div>
        ))}
      </section>

      {/* 2. Graphique Principal Multi-Modes (Combiné / Aires / Barres / Cumulatif) */}
      <section className="nx-admin-expert-pane rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-[15px] font-semibold text-white">
                Évolution &amp; tendances ({days} jours)
              </h3>
              {timelineInsights.points.length >= 2 ? (
                <span
                  className={`inline-flex items-center gap-0.5 font-mono text-xs font-semibold tabular-nums ${
                    timelineInsights.trendPct >= 0 ? "text-emerald-400" : "text-amber-400"
                  }`}
                >
                  {timelineInsights.trendPct >= 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5" />
                  )}
                  {timelineInsights.trendPct >= 0 ? "+" : ""}
                  {timelineInsights.trendPct}% vs début de période
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              Changez de mode graphique ou activez/masquez librement chaque série d&apos;analyse
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#08090e] p-0.5 text-xs">
              {(
                [
                  { id: "composed", label: "Combiné" },
                  { id: "area", label: "Aires" },
                  { id: "bar", label: "Barres" },
                  { id: "cumulative", label: "Cumulatif" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`analytics-mode-${m.id}`}
                  onClick={() => setTimelineMode(m.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    timelineMode === m.id
                      ? "bg-white/[0.13] text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {timelineMode !== "cumulative" ? (
              <button
                type="button"
                onClick={() => setShowAvgLine((v) => !v)}
                className={`h-8 rounded-xl border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  showAvgLine
                    ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                    : "border-white/[0.08] bg-[#08090e] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Ligne moy.
              </button>
            ) : null}
          </div>
        </div>

        {/* Sélecteurs de séries cliquables */}
        {timelineMode !== "cumulative" ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                { key: "watches", label: "Visionnages", color: "#8b5cf6" },
                { key: "movingAvg", label: "Moy. mobile 3 j", color: "#f59e0b" },
                { key: "active", label: "Membres actifs", color: "#38bdf8" },
                { key: "signups", label: "Inscriptions", color: "#34d399" },
              ] as const
            ).map((s) => {
              const active = visibleSeries[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors whitespace-nowrap ${
                    active
                      ? "border-white/[0.14] bg-white/[0.05] text-zinc-100"
                      : "border-white/[0.05] bg-transparent text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: s.color, opacity: active ? 1 : 0.3 }}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mt-4 h-[290px] w-full">
          {timelineInsights.points.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              {timelineMode === "composed" ? (
                <ComposedChart
                  data={timelineInsights.points}
                  margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
                >
                  {showGrid ? (
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  ) : null}
                  <XAxis
                    dataKey="label"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  {showAvgLine && timelineInsights.avgDailyWatches > 0 ? (
                    <ReferenceLine
                      y={timelineInsights.avgDailyWatches}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeOpacity={0.55}
                    />
                  ) : null}
                  {visibleSeries.watches ? (
                    <Bar
                      isAnimationActive={false}
                      dataKey="watches"
                      name="Visionnages"
                      fill="#8b5cf6"
                      fillOpacity={0.78}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  ) : null}
                  {visibleSeries.movingAvg ? (
                    <Line
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="watchesMovingAvg"
                      name="Moyenne mobile 3 j"
                      stroke="#f59e0b"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  ) : null}
                  {visibleSeries.active ? (
                    <Line
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="active"
                      name="Membres actifs"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: "#38bdf8" }}
                    />
                  ) : null}
                  {visibleSeries.signups ? (
                    <Line
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="signups"
                      name="Inscriptions"
                      stroke="#34d399"
                      strokeWidth={1.75}
                      dot={false}
                    />
                  ) : null}
                </ComposedChart>
              ) : timelineMode === "bar" ? (
                <BarChart
                  data={timelineInsights.points}
                  margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
                >
                  {showGrid ? (
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  ) : null}
                  <XAxis
                    dataKey="label"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  {showAvgLine && timelineInsights.avgDailyWatches > 0 ? (
                    <ReferenceLine
                      y={timelineInsights.avgDailyWatches}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeOpacity={0.55}
                    />
                  ) : null}
                  {visibleSeries.watches ? (
                    <Bar
                      isAnimationActive={false}
                      dataKey="watches"
                      name="Visionnages"
                      fill="#8b5cf6"
                      radius={[4, 4, 0, 0]}
                    />
                  ) : null}
                  {visibleSeries.active ? (
                    <Bar
                      isAnimationActive={false}
                      dataKey="active"
                      name="Membres actifs"
                      fill="#38bdf8"
                      radius={[4, 4, 0, 0]}
                    />
                  ) : null}
                  {visibleSeries.signups ? (
                    <Bar
                      isAnimationActive={false}
                      dataKey="signups"
                      name="Inscriptions"
                      fill="#34d399"
                      radius={[4, 4, 0, 0]}
                    />
                  ) : null}
                </BarChart>
              ) : timelineMode === "cumulative" ? (
                <AreaChart
                  data={timelineInsights.points}
                  margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="anCumWatches" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="anCumSignups" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  {showGrid ? (
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  ) : null}
                  <XAxis
                    dataKey="label"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="cumulativeWatches"
                    name="Visionnages cumulés"
                    stroke="#8b5cf6"
                    strokeWidth={2.2}
                    fill="url(#anCumWatches)"
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="cumulativeSignups"
                    name="Inscriptions cumulées"
                    stroke="#34d399"
                    strokeWidth={2}
                    fill="url(#anCumSignups)"
                  />
                </AreaChart>
              ) : (
                <AreaChart
                  data={timelineInsights.points}
                  margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="anWatches" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.36} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="anActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  {showGrid ? (
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  ) : null}
                  <XAxis
                    dataKey="label"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  {showAvgLine && timelineInsights.avgDailyWatches > 0 ? (
                    <ReferenceLine
                      y={timelineInsights.avgDailyWatches}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeOpacity={0.55}
                    />
                  ) : null}
                  {visibleSeries.watches ? (
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="watches"
                      name="Visionnages"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      fill="url(#anWatches)"
                    />
                  ) : null}
                  {visibleSeries.movingAvg ? (
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="watchesMovingAvg"
                      name="Moyenne mobile 3 j"
                      stroke="#f59e0b"
                      strokeWidth={1.75}
                      strokeDasharray="4 3"
                      fill="none"
                    />
                  ) : null}
                  {visibleSeries.active ? (
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="active"
                      name="Membres actifs"
                      stroke="#38bdf8"
                      strokeWidth={1.75}
                      fill="url(#anActive)"
                    />
                  ) : null}
                  {visibleSeries.signups ? (
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="signups"
                      name="Inscriptions"
                      stroke="#34d399"
                      strokeWidth={1.75}
                      fill="none"
                    />
                  ) : null}
                </AreaChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="grid h-full place-items-center text-xs text-zinc-500">
              Aucune donnée temporelle disponible.
            </div>
          )}
        </div>

        {/* Synthèse chiffrée de la période */}
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-4">
          <div>
            <p className="text-[11px] text-zinc-500">Total visionnages</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
              {formatNum(timelineInsights.totalWatches)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Moyenne quotidienne</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
              {formatNum(timelineInsights.avgDailyWatches)} / j
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Nouvelles inscriptions</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-400">
              +{formatNum(timelineInsights.totalSignups)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Intensité moyenne</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-sky-300">
              {avgWatchesPerActive} ép. / actif
            </p>
          </div>
        </div>
      </section>

      {/* 3. Radar Santé & Performance (6 axes) + Entonnoir de Rétention des Comptes */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="nx-admin-expert-pane rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-white">
                Radar d&apos;équilibre plateforme
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Vue à 360° sur 6 indicateurs clés normalisés sur 100
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRadarTarget((v) => !v)}
              className={`h-8 rounded-xl border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                showRadarTarget
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-white/[0.08] bg-[#08090e] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {showRadarTarget ? "Objectif affiché" : "Comparer objectif"}
            </button>
          </div>

          <div className="mt-4 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="axis" tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  tick={{ fill: "#52525b", fontSize: 10 }}
                  axisLine={false}
                />
                {showRadarTarget ? (
                  <Radar
                    isAnimationActive={false}
                    name="Objectif"
                    dataKey="target"
                    stroke="#38bdf8"
                    strokeDasharray="4 4"
                    fill="#38bdf8"
                    fillOpacity={0.08}
                  />
                ) : null}
                <Radar
                  isAnimationActive={false}
                  name="Score actuel"
                  dataKey="score"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  fill="#8b5cf6"
                  fillOpacity={0.32}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-white/[0.06] pt-3 text-xs sm:grid-cols-3">
            {radarData.map((axis) => (
              <div key={axis.axis} className="flex items-center justify-between gap-2">
                <span className="truncate text-zinc-400">{axis.axis}</span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  {axis.score}
                  <span className="font-normal text-zinc-500">/{axis.target}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl p-5">
          <div>
            <h3 className="text-[15px] font-semibold text-white">
              Entonnoir d&apos;activité &amp; rétention
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Conversion des comptes inscrits vers l&apos;usage mensuel, hebdomadaire et quotidien
            </p>

            <div className="mt-5 space-y-4">
              {funnelStages.map((stage, idx) => (
                <div key={stage.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-zinc-200">{stage.label}</span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className="font-semibold text-white">{formatNum(stage.count)}</span>
                      <span className="text-zinc-500">· {stage.pctOfTotal}%</span>
                      {idx > 0 ? (
                        <span className="text-[11px] text-emerald-400">
                          (→ {stage.stepConversionPct}%)
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-white/[0.05]">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${Math.max(stage.count > 0 ? 4 : 0, stage.pctOfTotal)}%`,
                        backgroundColor: stage.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-4 text-xs">
            <div>
              <p className="text-zinc-500">Inactifs &gt; 30 j</p>
              <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-200">
                {formatNum(analytics?.accountHealth.inactive30d ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Comptes suspendus</p>
              <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-red-400">
                {formatNum(analytics?.accountHealth.banned ?? stats?.counts.banned ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Ratio actifs 24 h</p>
              <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-400">
                {stats?.derived.active24hRatePct ?? 0}%
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* 4. Top Animés (Classement / Nuage Fidélité) + Ajouts vs Favoris (Graphique / Tableau) */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="nx-admin-expert-pane rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-white">
                {animeVizMode === "ranking"
                  ? "Top animés visionnés"
                  : "Matrice Portée × Fidélité (Nuage)"}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                {animeVizMode === "ranking"
                  ? "Classement par volume total d'épisodes visionnés"
                  : "Profils uniques (X) vs lectures totales (Y) — identifie les animés les plus binge-watchés"}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#08090e] p-0.5 text-xs">
              <button
                type="button"
                data-testid="anime-viz-ranking"
                onClick={() => setAnimeVizMode("ranking")}
                className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                  animeVizMode === "ranking"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Classement
              </button>
              <button
                type="button"
                data-testid="anime-viz-scatter"
                onClick={() => setAnimeVizMode("scatter")}
                className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                  animeVizMode === "scatter"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Nuage fidélité
              </button>
            </div>
          </div>

          {animeLoyalty.length > 0 ? (
            <div className="mt-4 h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {animeVizMode === "ranking" ? (
                  <BarChart
                    data={animeLoyalty.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortTitle"
                      width={136}
                      stroke="#a1a1aa"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [
                        formatNum(Number(val)),
                        String(name),
                      ]}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="views"
                      name="Lectures"
                      fill="#8b5cf6"
                      radius={[0, 5, 5, 0]}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="uniqueProfiles"
                      name="Profils uniques"
                      fill="#38bdf8"
                      radius={[0, 5, 5, 0]}
                    />
                  </BarChart>
                ) : (
                  <ScatterChart margin={{ top: 12, right: 16, left: -8, bottom: 8 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      dataKey="uniqueProfiles"
                      name="Profils uniques"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      type="number"
                      dataKey="views"
                      name="Lectures"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <ZAxis
                      type="number"
                      dataKey="episodesPerViewer"
                      range={[70, 320]}
                      name="Ép. / profil"
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3", stroke: "rgba(255,255,255,0.2)" }}
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [String(val), String(name)]}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as { title?: string } | undefined;
                        return row?.title ?? "";
                      }}
                    />
                    <Scatter
                      isAnimationActive={false}
                      name="Animés"
                      data={animeLoyalty}
                      fill="#8b5cf6"
                    >
                      {animeLoyalty.map((entry, idx) => (
                        <Cell
                          key={entry.animeId}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Scatter>
                  </ScatterChart>
                )}
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-xs text-zinc-500">Aucun historique enregistré.</p>
          )}
        </section>

        <section className="nx-admin-expert-pane rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-white">
                Ma Liste : Ajouts vs Coups de cœur
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Compare l&apos;intérêt brut et le taux de mise en favoris par animé
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#08090e] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setListedVizMode("chart")}
                className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                  listedVizMode === "chart"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Graphique
              </button>
              <button
                type="button"
                onClick={() => setListedVizMode("table")}
                className={`rounded-lg px-2.5 py-1 font-medium whitespace-nowrap ${
                  listedVizMode === "table"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Tableau
              </button>
            </div>
          </div>

          {listedComparison.length > 0 ? (
            listedVizMode === "chart" ? (
              <div className="mt-4 h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={listedComparison.slice(0, 6)}
                    margin={{ top: 10, right: 10, left: -14, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis
                      dataKey="shortTitle"
                      stroke="#71717a"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      interval={0}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      isAnimationActive={false}
                      dataKey="total"
                      name="Ajouts Ma Liste"
                      fill="#38bdf8"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="favorites"
                      name="Favoris"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] text-zinc-500">
                      <th className="pb-2 font-medium">#</th>
                      <th className="pb-2 font-medium">Titre</th>
                      <th className="pb-2 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => setListedSortBy("total")}
                          className={
                            listedSortBy === "total" ? "text-white" : "hover:text-zinc-200"
                          }
                        >
                          Ajouts
                        </button>
                      </th>
                      <th className="pb-2 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => setListedSortBy("favorites")}
                          className={
                            listedSortBy === "favorites" ? "text-white" : "hover:text-zinc-200"
                          }
                        >
                          Favoris
                        </button>
                      </th>
                      <th className="pb-2 text-right font-medium">
                        <button
                          type="button"
                          onClick={() => setListedSortBy("ratio")}
                          className={
                            listedSortBy === "ratio" ? "text-white" : "hover:text-zinc-200"
                          }
                        >
                          Taux %
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {listedComparison.map((item, idx) => (
                      <tr key={item.animeId}>
                        <td className="py-2 font-mono text-zinc-500">{idx + 1}</td>
                        <td className="max-w-[200px] truncate py-2 font-medium text-zinc-200">
                          {item.title}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-zinc-300">
                          {formatNum(item.total)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-amber-300">
                          {formatNum(item.favorites)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-emerald-400">
                          {item.favoriteRatioPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <p className="py-16 text-center text-xs text-zinc-500">Aucune entrée dans Ma Liste.</p>
          )}
        </section>
      </div>

      {/* 5. Trio : Rythme Hebdo/Horaire + Donut Interactif Multi-Dimensions + Benchmark Latence API */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Rythme Hebdo / Horaire */}
        <section className="nx-admin-expert-pane rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-white">Rythme d&apos;audience</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                {rhythmMode === "weekday"
                  ? "Volume moyen par jour de la semaine"
                  : "Connexions et requêtes par tranche de 2 h"}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#08090e] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setRhythmMode("weekday")}
                className={`rounded-lg px-2 py-1 font-medium whitespace-nowrap ${
                  rhythmMode === "weekday"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Jours
              </button>
              <button
                type="button"
                onClick={() => setRhythmMode("hourly")}
                className={`rounded-lg px-2 py-1 font-medium whitespace-nowrap ${
                  rhythmMode === "hourly"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                24 h
              </button>
            </div>
          </div>

          <div className="mt-4 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {rhythmMode === "weekday" ? (
                <BarChart data={weekdayData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="day"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    isAnimationActive={false}
                    dataKey="avgWatches"
                    name="Lectures moy."
                    fill="#8b5cf6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    isAnimationActive={false}
                    dataKey="avgActive"
                    name="Actifs moy."
                    fill="#34d399"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              ) : (
                <BarChart data={hourlyData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="slot"
                    stroke="#71717a"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    isAnimationActive={false}
                    dataKey="logins"
                    name="Connexions"
                    fill="#38bdf8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    isAnimationActive={false}
                    dataKey="events"
                    name="Événements site"
                    fill="#8b5cf6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </section>

        {/* Donut Interactif Multi-Dimensions */}
        <section className="nx-admin-expert-pane rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-white">Répartition interactive</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Total analysé :{" "}
                <span className="font-mono tabular-nums text-zinc-200">
                  {formatNum(donutTotal)}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#08090e] p-1 text-[11px]">
            {(
              [
                { id: "status", label: "Ma Liste" },
                { id: "language", label: "Langues" },
                { id: "theme", label: "Thèmes" },
                { id: "role", label: "Rôles" },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                data-testid={`breakdown-dim-${d.id}`}
                onClick={() => setBreakdownDim(d.id)}
                className={`flex-1 rounded-lg px-2 py-1 font-medium transition-colors whitespace-nowrap ${
                  breakdownDim === d.id
                    ? "bg-white/[0.13] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          {donutData.length > 0 ? (
            <>
              <div className="mt-2 h-[155px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={donutData}
                      dataKey="value"
                      nameKey="label"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {donutData.map((entry, idx) => (
                        <Cell key={entry.id} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-1 space-y-1.5 text-xs">
                {donutData.slice(0, 5).map((item, idx) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-zinc-300">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-zinc-400">
                      {formatNum(item.value)} · {item.pct}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="py-16 text-center text-xs text-zinc-500">
              Aucune donnée pour cette dimension.
            </p>
          )}
        </section>

        {/* Benchmark Latence API (Actuel vs Moyenne vs P95) */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl p-5">
          <div>
            <h3 className="text-[15px] font-semibold text-white">Benchmark latence API (ms)</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Temps de réponse actuel, moyenne et percentile P95 (seuil SLA 200 ms)
            </p>

            {apiBenchmarks.length > 0 ? (
              <div className="mt-4 h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={apiBenchmarks}
                    margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      stroke="#71717a"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [`${val} ms`, String(name)]}
                    />
                    <ReferenceLine
                      y={200}
                      stroke="#f43f5e"
                      strokeDasharray="3 3"
                      strokeOpacity={0.6}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="current"
                      name="Actuel"
                      fill="#34d399"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="p95"
                      name="P95"
                      fill="#f59e0b"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-zinc-500">
                Lancez une sonde pour afficher le comparatif API.
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
            <span className="text-zinc-400">
              IA :{" "}
              <span className="font-mono text-zinc-200">
                {analytics?.aiStatus.toolCount ?? 0} outils
              </span>
            </span>
            <span className="font-mono tabular-nums text-emerald-400">
              {analytics?.aiStatus.rateLimitPerMin ?? 40} req/min
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
