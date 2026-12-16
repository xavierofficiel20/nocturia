import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowUpRight,
  Ban,
  Bot,
  Database,
  Eye,
  Lock,
  Network,
  Play,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Undo2,
  Unlock,
  Users,
  Zap,
} from "lucide-react";
import {
  ADMIN_FEATURES,
  ADMIN_PRESETS,
  type AdminFeature,
  type AdminFeatureValue,
} from "@/lib/admin-features";
import { ADMIN_BOT_DEFINITIONS, type AdminBotId } from "@/lib/admin-bots";
import type { ModerationSensitivity } from "@/lib/moderation-bot";
import {
  computeBotFleetSummary,
  computeLanguageDistribution,
  computeMemoryUsage,
  computeSystemHealthScore,
  computeTopAnimeBars,
} from "@/lib/admin-visuals";
import {
  AreaSparkline,
  HorizontalMeter,
  RadialGauge,
  VisualPaneHeader,
} from "./AdminVisualPrimitives";
import {
  formatNum,
  formatRelative,
  formatUptime,
  roleLabel,
  type AdminBotsStatePayload,
  type AdminUserRow,
  type AdminWorkspaceId,
  type AnalyticsPayload,
  type BanShieldRecord,
  type HealthPayload,
  type HealthService,
  type ModerationBotStatePayload,
  type SiteStatusState,
  type StatsPayload,
} from "./admin-types";

interface AdminMissionControlSectionProps {
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  analyticsDays: number;
  health: HealthPayload | null;
  users: AdminUserRow[];
  banShieldRecords: BanShieldRecord[];
  moderation: ModerationBotStatePayload | null;
  botsState: AdminBotsStatePayload | null;
  runningBotId: null | "all" | AdminBotId;
  siteStatus: SiteStatusState;
  featureValues: Record<string, AdminFeatureValue>;
  modifiedFeaturesCount: number;
  activePreset: string;
  isFounder: boolean;
  currentUserId: string;
  loadingCore: boolean;
  loadingHealth: boolean;
  onNavigate: (workspace: AdminWorkspaceId) => void;
  onChangeDays: (days: number) => void;
  onProbeService: (serviceKey?: string) => void;
  onRunBot: (botId: "all" | AdminBotId) => void;
  onUpdateFeature: (key: string, value: AdminFeatureValue) => void;
  onApplyPreset: (presetId: string) => void;
  onRunAction: (actionKind: string, label?: string) => void;
  onUpdateModerationSensitivity: (sensitivity: ModerationSensitivity) => void;
  onToggleSiteLock: (nextLocked: boolean) => void;
  onInspectUser: (discordId: string) => void;
  onRequestBanUser: (user: AdminUserRow) => void;
  onUnbanUser: (discordId: string) => void;
}

export function AdminMissionControlSection({
  stats,
  analytics,
  analyticsDays,
  health,
  users,
  banShieldRecords,
  moderation,
  botsState,
  runningBotId,
  siteStatus,
  featureValues,
  modifiedFeaturesCount,
  activePreset,
  isFounder,
  currentUserId,
  loadingCore,
  loadingHealth,
  onNavigate,
  onChangeDays,
  onProbeService,
  onRunBot,
  onUpdateFeature,
  onApplyPreset,
  onRunAction,
  onUpdateModerationSensitivity,
  onToggleSiteLock,
  onInspectUser,
  onRequestBanUser,
  onUnbanUser,
}: AdminMissionControlSectionProps) {
  const [featurePinQuery, setFeaturePinQuery] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "active" | "staff" | "banned">("all");
  const [curveMode, setCurveMode] = useState<"monotone" | "linear" | "step">(
    (String(featureValues["overview_chart_curve"] ?? "monotone") as
      "monotone" | "linear" | "step") || "monotone",
  );

  const counts = stats?.counts;
  const derived = stats?.derived;

  const healthSummary = useMemo(
    () =>
      computeSystemHealthScore({
        siteStatus,
        health,
        moderation,
        botsState,
      }),
    [siteStatus, health, moderation, botsState],
  );

  const memWarnMb = Number(featureValues["health_memory_warn_mb"] ?? 512);
  const memory = useMemo(
    () => computeMemoryUsage(stats, health, memWarnMb),
    [stats, health, memWarnMb],
  );

  const fleet = useMemo(() => computeBotFleetSummary(botsState, 7), [botsState]);
  const topAnimeBars = useMemo(
    () => computeTopAnimeBars(analytics?.topWatchedAnime, 5),
    [analytics],
  );
  const langBars = useMemo(
    () => computeLanguageDistribution(analytics?.languageBreakdown),
    [analytics],
  );

  const allServices: HealthService[] = useMemo(
    () => (health ? [health.database, ...health.services] : []),
    [health],
  );

  const quickFeatures = useMemo(() => {
    const q = featurePinQuery.trim().toLowerCase();
    if (!q) {
      return ADMIN_FEATURES.filter((f) => f.kind === "toggle" || f.kind === "action").slice(0, 8);
    }
    return ADMIN_FEATURES.filter((f) =>
      `${f.id} ${f.title} ${f.key} ${f.domain}`.toLowerCase().includes(q),
    ).slice(0, 10);
  }, [featurePinQuery]);

  const filteredUsers = useMemo(() => {
    const now = Date.now();
    return [...users]
      .filter((u) => {
        if (userFilter === "banned") return u.isBanned;
        if (userFilter === "staff") return u.role === "founder" || u.role === "staff";
        if (userFilter === "active") {
          const ts = u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
          return now - ts <= 24 * 3600 * 1000;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 6);
  }, [users, userFilter]);

  const visualKpis = [
    {
      id: "kpi-users",
      title: "Membres inscrits",
      value: formatNum(counts?.users ?? users.length),
      sub: `+${formatNum(counts?.new7d)} sur 7 j · +${formatNum(counts?.new30d)} sur 30 j`,
      meterPct: Math.min(100, Math.max(12, derived?.active24hRatePct ?? 25)),
      meterTone: "primary" as const,
      meta: `${formatNum(counts?.profiles)} profils`,
      onClick: () => onNavigate("users"),
    },
    {
      id: "kpi-activity",
      title: "Activité & Rétention",
      value: `${formatNum(counts?.active24h)} actifs`,
      sub: `${formatNum(counts?.active7d)} / 7 j · Rét. ${analytics?.engagement.retention30dPct ?? 0}%`,
      meterPct: analytics?.engagement.retention30dPct ?? derived?.active24hRatePct ?? 0,
      meterTone: "sky" as const,
      meta: `${derived?.active24hRatePct ?? 0}% en 24 h`,
      onClick: () => onNavigate("analytics"),
    },
    {
      id: "kpi-watch",
      title: "Lectures & Ma Liste",
      value: formatNum(counts?.history, true),
      sub: `${formatNum(counts?.list, true)} en liste · ${derived?.avgEpisodesPerUser ?? 0} ép./mbr`,
      meterPct: analytics?.engagement.completionRatePct ?? 40,
      meterTone: "emerald" as const,
      meta: `Complétion ${analytics?.engagement.completionRatePct ?? 0}%`,
      onClick: () => onNavigate("analytics"),
    },
    {
      id: "kpi-security",
      title: "Sécurité & Modération",
      value:
        (moderation?.stats?.unreadAlerts ?? 0) > 0
          ? `${moderation?.stats?.unreadAlerts ?? 0} alerte(s)`
          : `${formatNum(counts?.banned)} suspendu(s)`,
      sub: `${banShieldRecords.length} IP · ${fleet.ok}/${fleet.total} bots OK`,
      meterPct: fleet.scorePct,
      meterTone:
        (moderation?.stats?.unreadAlerts ?? 0) > 0
          ? ("red" as const)
          : (counts?.banned ?? 0) > 0
            ? ("amber" as const)
            : ("emerald" as const),
      meta: `${analytics?.aiStatus.toolCount ?? 27} outils IA`,
      onClick: () => onNavigate("moderation"),
    },
  ];

  const renderInlineFeatureControl = (f: AdminFeature) => {
    const locked = f.tier === "founder" && !isFounder;
    const val = featureValues[f.key] ?? f.defaultValue;
    if (f.kind === "action") {
      return (
        <button
          type="button"
          disabled={locked}
          onClick={() => f.actionKind && onRunAction(f.actionKind, f.title)}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/15 px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
        >
          <Play className="h-3 w-3" />
          <span>Lancer</span>
        </button>
      );
    }
    if (f.kind === "toggle") {
      const on = Boolean(val);
      return (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={`${f.id} ${f.title}`}
          disabled={locked}
          onClick={() => onUpdateFeature(f.key, !on)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-40 ${
            on ? "border-primary/60 bg-primary" : "border-white/[0.15] bg-white/[0.06]"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
              on ? "translate-x-5.5" : "translate-x-1"
            }`}
          />
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onNavigate("features")}
        className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-white/20 hover:text-white"
      >
        {String(val).slice(0, 14)}
      </button>
    );
  };

  return (
    <div data-testid="admin-mission-control" className="space-y-6">
      {/* 1. Bandeau Visuel de Santé & Actions Directes */}
      <section
        aria-label="Synthèse visuelle du système"
        className="nx-admin-expert-pane rounded-2xl p-6"
      >
        <div className="flex flex-col justify-between gap-6 xl:flex-row xl:items-center">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <RadialGauge
              value={healthSummary.score}
              size={92}
              strokeWidth={7}
              tone={healthSummary.tone}
              sublabel="Santé"
            />

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="font-medium text-zinc-200">{healthSummary.badge}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {healthSummary.totalServices > 0
                    ? `${healthSummary.onlineServices}/${healthSummary.totalServices} services`
                    : "Sondes en cours"}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Uptime {formatUptime(stats?.server.uptimeSeconds)}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Profil {activePreset} ({modifiedFeaturesCount}/300)
                </span>
              </div>

              <h2 className="text-xl font-semibold tracking-tight text-white">
                {healthSummary.title}
              </h2>
              <p className="max-w-2xl text-sm text-zinc-400">{healthSummary.subtitle}</p>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap xl:grid xl:grid-cols-2">
            <button
              type="button"
              onClick={() => onRunBot("all")}
              disabled={runningBotId !== null}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/[0.08] disabled:opacity-40 whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-primary" />
              <span>{runningBotId === "all" ? "Analyse des 7 bots…" : "Analyser les 7 bots"}</span>
            </button>

            <button
              type="button"
              onClick={() => onProbeService(undefined)}
              disabled={loadingHealth}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/[0.08] disabled:opacity-40 whitespace-nowrap"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span>Sonder les API</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("agents")}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-primary/35 bg-primary/15 px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/25 whitespace-nowrap"
            >
              <Network className="h-3.5 w-3.5" />
              <span>22 Agents IA</span>
            </button>

            {isFounder ? (
              <button
                type="button"
                onClick={() => onToggleSiteLock(!siteStatus.isLocked)}
                className={`inline-flex h-9 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  siteStatus.isLocked
                    ? "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                    : "border border-white/[0.1] bg-white/[0.04] text-emerald-300 hover:bg-white/[0.08]"
                }`}
              >
                {siteStatus.isLocked ? (
                  <Unlock className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>{siteStatus.isLocked ? "Rouvrir le site" : "Site ouvert"}</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {(moderation?.stats?.unreadAlerts ?? 0) > 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.08] px-5 py-3.5 text-sm text-red-100"
        >
          <span className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>
              <strong className="font-semibold text-white">
                {moderation?.stats?.unreadAlerts ?? 0} alerte(s) active(s)
              </strong>{" "}
              sur l&apos;escadron de modération
            </span>
          </span>
          <button
            type="button"
            onClick={() => onNavigate("moderation")}
            className="h-8 rounded-xl bg-red-500 px-3.5 text-xs font-semibold text-white hover:bg-red-400"
          >
            Examiner maintenant
          </button>
        </div>
      ) : null}

      {/* 2. 4 Cartes KPI Visuelles avec Barres de Progression */}
      <section
        aria-label="Indicateurs clés visuels"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {visualKpis.map((kpi) => (
          <button
            key={kpi.id}
            type="button"
            onClick={kpi.onClick}
            className="nx-admin-expert-pane group flex flex-col justify-between rounded-2xl p-5 text-left transition-colors hover:border-white/18 hover:bg-[#121520]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">{kpi.title}</span>
              <ArrowUpRight className="h-4 w-4 text-zinc-600 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-zinc-200" />
            </div>

            <p className="mt-3 font-mono text-2xl font-semibold tracking-tight tabular-nums text-white">
              {loadingCore && !stats ? "…" : kpi.value}
            </p>

            <div className="mt-4 space-y-2">
              <HorizontalMeter pct={kpi.meterPct} tone={kpi.meterTone} />
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="truncate">{kpi.sub}</span>
                <span className="shrink-0 font-mono tabular-nums text-zinc-300">{kpi.meta}</span>
              </div>
            </div>
          </button>
        ))}
      </section>

      {/* 3. Graphique d'Activité + Serveur & Sondes Visuelles */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Courbe d'Activité Principale */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl xl:col-span-7">
          <VisualPaneHeader
            title={`Activité de la plateforme (${analyticsDays} jours)`}
            subtitle="Lectures d'épisodes, visiteurs actifs et nouvelles inscriptions"
            action={
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl bg-white/[0.04] p-1 text-xs">
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeDays(d)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                        analyticsDays === d
                          ? "bg-white/[0.14] text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {d} j
                    </button>
                  ))}
                </div>
                <div className="hidden rounded-xl bg-white/[0.04] p-1 text-xs sm:inline-flex">
                  {(
                    [
                      ["monotone", "Courbe"],
                      ["linear", "Droite"],
                      ["step", "Paliers"],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCurveMode(m)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                        curveMode === m
                          ? "bg-primary/20 text-primary"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            }
          />

          <div className="h-[260px] w-full px-4 pt-5">
            {analytics && analytics.timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.timeline}
                  margin={{ top: 6, right: 10, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="nocWatches" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="nocActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={22}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c0e15",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveMode}
                    dataKey="watches"
                    name="Lectures"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    fill="url(#nocWatches)"
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveMode}
                    dataKey="active"
                    name="Actifs"
                    stroke="#38bdf8"
                    strokeWidth={1.8}
                    fill="url(#nocActive)"
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveMode}
                    dataKey="signups"
                    name="Inscriptions"
                    stroke="#34d399"
                    strokeWidth={1.8}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-zinc-500">
                En attente de données d&apos;activité…
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-white/[0.06] px-5 py-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-zinc-400">Complétion</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
                {analytics?.engagement.completionRatePct ?? 0}%
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-400">Taux favoris</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
                {analytics?.engagement.favoriteRatePct ?? 0}%
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-400">Épisodes / compte</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
                {analytics?.engagement.avgEpisodesPerUser ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-400">Liste / compte</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
                {analytics?.engagement.avgListPerUser ?? 0}
              </p>
            </div>
          </div>
        </section>

        {/* Serveur & Sondes API Visuelles */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl xl:col-span-5">
          <VisualPaneHeader
            title="Serveur & Services API"
            subtitle="Latence temps réel et charge mémoire du serveur"
            action={
              <button
                type="button"
                onClick={() => onProbeService(undefined)}
                disabled={loadingHealth}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingHealth ? "animate-spin" : ""}`} />
                <span>Tout tester</span>
              </button>
            }
          />

          {/* Jauges Mémoire V8 & RSS */}
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] bg-white/[0.015] px-5 py-4">
            <div className="flex items-center gap-4">
              <RadialGauge
                value={memory.heapPct}
                size={66}
                strokeWidth={6}
                tone={memory.tone}
                sublabel="Heap"
              />
              <div className="space-y-1">
                <p className="text-xs font-medium text-white">Mémoire Node.js</p>
                <p className="font-mono text-xs tabular-nums text-zinc-400">
                  Heap {memory.heapUsedMb} / {memory.heapTotalMb} Mo
                </p>
                <p className="font-mono text-xs tabular-nums text-zinc-500">
                  RSS {memory.rssMb} Mo · Seuil {memWarnMb} Mo
                </p>
              </div>
            </div>
            <div className="hidden w-28 space-y-1.5 sm:block">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>RSS</span>
                <span className="font-mono tabular-nums text-zinc-200">{memory.rssPct}%</span>
              </div>
              <HorizontalMeter
                pct={memory.rssPct}
                tone={
                  memory.tone === "critical"
                    ? "red"
                    : memory.tone === "warning"
                      ? "amber"
                      : "emerald"
                }
                height="md"
              />
            </div>
          </div>

          <div className="nx-admin-scrollbar max-h-[210px] flex-1 divide-y divide-white/[0.05] overflow-y-auto px-5">
            {allServices.length > 0 ? (
              allServices.map((svc) => {
                const color = !svc.ok ? "#f87171" : svc.latency > 900 ? "#fbbf24" : "#10b981";
                return (
                  <div
                    key={svc.key}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-100">{svc.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                        {svc.ok ? `En ligne · ${svc.stats.uptime}%` : `Erreur HTTP ${svc.status}`}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <AreaSparkline values={svc.history} color={color} width={76} height={22} />
                      <span className="w-14 text-right font-mono text-xs font-semibold tabular-nums text-white">
                        {svc.ok ? `${svc.latency} ms` : "Hors ligne"}
                      </span>
                      <button
                        type="button"
                        onClick={() => onProbeService(svc.key)}
                        disabled={loadingHealth}
                        className="rounded-lg border border-white/[0.09] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                      >
                        Ping
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="grid h-40 place-items-center text-sm text-zinc-500">
                Initialisation des sondes réseau…
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 4. Escadron 7 Bots + Membres Express + Top Animés Visuel */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Escadron des 7 Bots */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl xl:col-span-4">
          <VisualPaneHeader
            title="Escadron des 7 Bots"
            subtitle="Surveillance automatique et niveau de sensibilité"
            action={
              <button
                type="button"
                onClick={() => onNavigate("moderation")}
                className="text-xs font-medium text-primary hover:underline"
              >
                Tout ouvrir →
              </button>
            }
          />

          <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 xl:grid-cols-1">
            {ADMIN_BOT_DEFINITIONS.map((bot) => {
              const rep = botsState?.reports?.[bot.id];
              const st = rep?.status ?? "idle";
              const isRunning = runningBotId === bot.id || runningBotId === "all";
              const statusLabel =
                st === "critical"
                  ? "Critique"
                  : st === "warning"
                    ? "Vigilance"
                    : st === "ok"
                      ? "Nominal"
                      : "Prêt";
              const statusColor =
                st === "critical"
                  ? "text-red-400"
                  : st === "warning"
                    ? "text-amber-300"
                    : st === "ok"
                      ? "text-emerald-400"
                      : "text-zinc-500";
              return (
                <div
                  key={bot.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.025] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-100">{bot.shortName}</p>
                    <p className={`text-[11px] ${statusColor}`}>
                      {statusLabel}
                      {rep ? ` · ${rep.findings.length} signalement(s)` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={runningBotId !== null}
                    onClick={() => onRunBot(bot.id)}
                    className="h-7 shrink-0 rounded-lg border border-white/[0.1] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-40"
                  >
                    {isRunning ? "…" : "Lancer"}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-5 py-3.5 text-xs">
            <span className="text-zinc-400">Sensibilité</span>
            <div className="inline-flex rounded-xl bg-white/[0.04] p-1">
              {(
                [
                  ["lenient", "Souple"],
                  ["balanced", "Équilibré"],
                  ["strict", "Strict"],
                ] as const
              ).map(([sens, lbl]) => {
                const active = (moderation?.config?.sensitivity ?? "balanced") === sens;
                return (
                  <button
                    key={sens}
                    type="button"
                    disabled={!isFounder}
                    onClick={() => onUpdateModerationSensitivity(sens)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Membres & Inspection Rapide */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl xl:col-span-4">
          <VisualPaneHeader
            title={`Membres (${users.length})`}
            subtitle="Accès direct aux fiches et à la modération"
            action={
              <div className="inline-flex rounded-xl bg-white/[0.04] p-1 text-[11px]">
                {(
                  [
                    ["all", "Tous"],
                    ["active", "24 h"],
                    ["staff", "Staff"],
                    ["banned", "Bannis"],
                  ] as const
                ).map(([flt, lbl]) => (
                  <button
                    key={flt}
                    type="button"
                    onClick={() => setUserFilter(flt)}
                    className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                      userFilter === flt
                        ? "bg-white/[0.14] text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            }
          />

          <div className="nx-admin-scrollbar max-h-[340px] flex-1 divide-y divide-white/[0.05] overflow-y-auto px-5">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((u) => {
                const protectedAccount =
                  Boolean(u.isOwner) ||
                  u.discordId === currentUserId ||
                  (!isFounder && u.role !== "user");
                return (
                  <div
                    key={u.discordId}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.07] text-xs font-semibold text-zinc-200">
                        {u.avatar ? (
                          <img
                            src={u.avatar}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          u.username.slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-100">
                          {u.username}{" "}
                          <span className="font-normal text-zinc-500">· {roleLabel(u.role)}</span>
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">
                          {u.isBanned
                            ? "Suspendu"
                            : `${u.historyCount} ép. · ${formatRelative(u.lastLoginAt)}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspectUser(u.discordId)}
                        title="Inspecter dans le panneau latéral"
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.09] px-2 text-[11px] font-medium text-zinc-300 hover:border-white/20 hover:text-white"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Voir</span>
                      </button>
                      {u.isBanned ? (
                        <button
                          type="button"
                          disabled={protectedAccount}
                          onClick={() => onUnbanUser(u.discordId)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                        >
                          <Undo2 className="h-3 w-3" />
                          <span>Réactiver</span>
                        </button>
                      ) : !protectedAccount ? (
                        <button
                          type="button"
                          onClick={() => onRequestBanUser(u)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 text-[11px] font-medium text-red-300 hover:bg-red-500/20"
                        >
                          <Ban className="h-3 w-3" />
                          <span>Ban</span>
                        </button>
                      ) : (
                        <Shield className="h-4 w-4 text-zinc-600" />
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="grid h-40 place-items-center text-sm text-zinc-500">
                Aucun compte dans ce filtre
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.06] px-5 py-3.5 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              <span>
                {formatNum(counts?.staff)} staff · {formatNum(counts?.founders)} fondateur(s)
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate("users")}
              className="font-medium text-primary hover:underline"
            >
              Table complète →
            </button>
          </div>
        </section>

        {/* Top Animés & Répartition Audio */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-2xl xl:col-span-4">
          <VisualPaneHeader
            title="Top Animés & Audio"
            subtitle="Titres les plus regardés et préférences VOSTFR / VF"
            action={
              <button
                type="button"
                onClick={() => onNavigate("analytics")}
                className="text-xs font-medium text-primary hover:underline"
              >
                Analytique →
              </button>
            }
          />

          <div className="flex-1 space-y-5 p-5">
            {topAnimeBars.length > 0 ? (
              <ul className="space-y-3.5">
                {topAnimeBars.map((anime, idx) => (
                  <li key={anime.animeId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-zinc-100">
                        <span className="mr-2 font-mono text-zinc-500">{idx + 1}.</span>
                        {anime.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                        {formatNum(anime.value)} vues
                      </span>
                    </div>
                    <HorizontalMeter
                      pct={anime.pct}
                      tone={idx === 0 ? "primary" : idx === 1 ? "sky" : "emerald"}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="grid h-36 place-items-center text-sm text-zinc-500">
                Aucune lecture enregistrée
              </div>
            )}

            {langBars.length > 0 ? (
              <div className="space-y-2 border-t border-white/[0.06] pt-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Répartition audio</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {langBars.map((l) => `${l.language} ${l.pct}%`).join(" · ")}
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  {langBars.map((l, idx) => {
                    const colors = ["bg-primary", "bg-sky-400", "bg-emerald-400"];
                    return (
                      <div
                        key={l.language}
                        className={colors[idx % colors.length]}
                        style={{ width: `${l.pct}%` }}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.06] px-5 py-3.5 text-xs">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>
                Annonce : {featureValues["comm_announcement_enabled"] ? "Active" : "Masquée"}
              </span>
            </span>
            <span
              className={`flex items-center gap-1.5 font-medium ${
                stats?.configured ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>{stats?.configured ? "Supabase connecté" : "Mode mémoire"}</span>
            </span>
          </div>
        </section>
      </div>

      {/* 5. Profils Rapides & Contrôle Express des 300 Fonctions */}
      <section className="nx-admin-expert-pane rounded-2xl">
        <VisualPaneHeader
          title="Profils rapides & 300 réglages en direct"
          subtitle="Appliquez un profil global ou recherchez n'importe quelle clé F001 à F300"
          action={
            <button
              type="button"
              onClick={() => onNavigate("features")}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/15 px-3 text-xs font-semibold text-primary hover:bg-primary/25"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Ouvrir les 300 réglages</span>
            </button>
          }
        />

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            {ADMIN_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!isFounder}
                  onClick={() => onApplyPreset(preset.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors disabled:opacity-40 ${
                    active
                      ? "border-primary/50 bg-primary/20 text-primary"
                      : "border-white/[0.08] bg-white/[0.025] text-zinc-300 hover:border-white/20 hover:text-white"
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-[#08090e] px-3.5 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-zinc-500" />
            <input
              value={featurePinQuery}
              onChange={(e) => setFeaturePinQuery(e.target.value)}
              placeholder="Rechercher un réglage parmi les 300 (ex : F014, IA, neige, CSV, annonce…)"
              className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-2.5 md:grid-cols-2">
            {quickFeatures.map((feat) => (
              <div
                key={feat.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.025] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">{feat.title}</p>
                  <p className="truncate text-xs text-zinc-500">
                    <span className="font-mono">{feat.id}</span> · {feat.description}
                  </p>
                </div>
                {renderInlineFeatureControl(feat)}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
