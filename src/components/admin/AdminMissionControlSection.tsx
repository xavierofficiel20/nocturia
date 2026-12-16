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
  Cpu,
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

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  if (!values || values.length === 0) {
    return <span className="font-mono text-[10px] text-zinc-600">—</span>;
  }
  const w = 72;
  const h = 18;
  const max = Math.max(50, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values
    .map((v, i) => `${Math.round(i * step)},${Math.round(h - 2 - (v / max) * (h - 4))}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[18px] w-[72px] shrink-0" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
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

  const allServices: HealthService[] = useMemo(
    () => (health ? [health.database, ...health.services] : []),
    [health],
  );
  const onlineServices = allServices.filter((s) => s.ok).length;
  const avgLatency =
    allServices.length > 0
      ? Math.round(allServices.reduce((acc, s) => acc + (s.latency || 0), 0) / allServices.length)
      : 0;

  const memWarnMb = Number(featureValues["health_memory_warn_mb"] ?? 512);
  const rssMb = stats?.server.memoryMb ?? health?.server.memoryMb ?? 0;
  const heapUsedMb = stats?.server.heapUsedMb ?? health?.server.heapUsedMb ?? 0;
  const heapTotalMb = stats?.server.heapTotalMb ?? health?.server.heapTotalMb ?? 0;
  const heapPct = heapTotalMb > 0 ? Math.min(100, Math.round((heapUsedMb / heapTotalMb) * 100)) : 0;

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
      .slice(0, 8);
  }, [users, userFilter]);

  const languageTotal = useMemo(
    () => (analytics?.languageBreakdown ?? []).reduce((sum, l) => sum + l.count, 0),
    [analytics],
  );

  const telemetryCells = [
    {
      code: "SYS.01",
      label: "BASE COMPTES",
      value: formatNum(counts?.users ?? users.length),
      delta: `+${formatNum(counts?.new7d)} /7j · +${formatNum(counts?.new30d)} /30j`,
      tone: "text-white",
      onClick: () => onNavigate("users"),
    },
    {
      code: "SYS.02",
      label: "ACTIFS 24H / 7J",
      value: `${formatNum(counts?.active24h)} / ${formatNum(counts?.active7d)}`,
      delta: `Ratio 24h: ${derived?.active24hRatePct ?? 0}%`,
      tone: "text-sky-300",
      onClick: () => onNavigate("analytics"),
    },
    {
      code: "SYS.03",
      label: "RÉTENTION COHORTE",
      value: `${analytics?.engagement.retention7dPct ?? 0}% · ${analytics?.engagement.retention30dPct ?? 0}%`,
      delta: `Inactifs >30j: ${formatNum(analytics?.accountHealth.inactive30d)}`,
      tone: "text-emerald-300",
      onClick: () => onNavigate("analytics"),
    },
    {
      code: "SYS.04",
      label: "FLUX LECTURES",
      value: formatNum(counts?.history),
      delta: `${derived?.avgEpisodesPerUser ?? 0} ép/usr · ${formatNum(counts?.profiles)} prof.`,
      tone: "text-white",
      onClick: () => onNavigate("analytics"),
    },
    {
      code: "SYS.05",
      label: "MA LISTE & FAV",
      value: formatNum(counts?.list),
      delta: `Fav ${analytics?.engagement.favoriteRatePct ?? 0}% · Fin ${analytics?.engagement.completionRatePct ?? 0}%`,
      tone: "text-white",
      onClick: () => onNavigate("analytics"),
    },
    {
      code: "SEC.06",
      label: "BANS & BOUCLIER IP",
      value: `${formatNum(counts?.banned)} / ${banShieldRecords.length} IP`,
      delta: `Alertes bot: ${moderation?.stats.unreadAlerts ?? 0} non lues`,
      tone:
        (counts?.banned ?? 0) > 0 || (moderation?.stats.unreadAlerts ?? 0) > 0
          ? "text-red-400"
          : "text-emerald-300",
      onClick: () => onNavigate("moderation"),
    },
    {
      code: "NET.07",
      label: "SONDES & LATENCE",
      value: allServices.length ? `${onlineServices}/${allServices.length}` : "—",
      delta: `Moy ${avgLatency} ms · BDD ${health?.database.ok ? `${health.database.latency}ms` : "OFF"}`,
      tone:
        allServices.length > 0 && onlineServices === allServices.length
          ? "text-emerald-300"
          : "text-amber-300",
      onClick: () => onNavigate("health"),
    },
    {
      code: "AI.08",
      label: "MOTEUR IA & AGENTS",
      value: `${analytics?.aiStatus.toolCount ?? 27} outils · 22 ag.`,
      delta: `${(analytics?.aiStatus.primaryProvider ?? "nvidia").toUpperCase()} · ${analytics?.aiStatus.rateLimitPerMin ?? 40} RPM`,
      tone: "text-primary",
      onClick: () => onNavigate("agents"),
    },
  ];

  const renderInlineFeatureAction = (f: AdminFeature) => {
    const locked = f.tier === "founder" && !isFounder;
    const val = featureValues[f.key] ?? f.defaultValue;
    if (f.kind === "action") {
      return (
        <button
          type="button"
          disabled={locked}
          onClick={() => f.actionKind && onRunAction(f.actionKind, f.title)}
          className="inline-flex h-6 items-center gap-1 rounded border border-primary/40 bg-primary/15 px-2 font-mono text-[10px] font-semibold text-primary hover:bg-primary/25 disabled:opacity-40"
        >
          <Play className="h-2.5 w-2.5" />
          <span>RUN</span>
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
          className={`h-5 w-9 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${
            on ? "border-primary/60 bg-primary" : "border-white/[0.15] bg-white/[0.06]"
          }`}
        >
          <span
            className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
              on ? "translate-x-4" : "translate-x-0.5"
            }`}
          />
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onNavigate("features")}
        className="rounded border border-white/[0.1] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-white/25"
      >
        {String(val).slice(0, 12)}
      </button>
    );
  };

  return (
    <div data-testid="admin-mission-control" className="space-y-3">
      {/* Bandeau d'en-tête opérationnel ultra-dense */}
      <div className="nx-admin-expert-pane flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded bg-primary/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
            <Cpu className="h-3 w-3" />
            <span>NOC FLIGHT DECK</span>
          </span>
          <span className="font-mono text-xs font-semibold text-white">
            Supervision Temps Réel Multi-Systèmes
          </span>
          <span className="hidden font-mono text-[11px] text-zinc-500 xl:inline">
            Node {stats?.server.node ?? "—"} · Uptime {formatUptime(stats?.server.uptimeSeconds)} ·
            Preset [{activePreset.toUpperCase()}] · {modifiedFeaturesCount}/300 clés modifiées
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onRunBot("all")}
            disabled={runningBotId !== null}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-white/[0.12] bg-white/[0.03] px-2.5 font-mono text-[11px] font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-40"
          >
            <Bot className="h-3 w-3 text-primary" />
            <span>{runningBotId === "all" ? "SCAN 7 BOTS…" : "SCAN 7 BOTS"}</span>
          </button>

          <button
            type="button"
            onClick={() => onProbeService(undefined)}
            disabled={loadingHealth}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-white/[0.12] bg-white/[0.03] px-2.5 font-mono text-[11px] font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-40"
          >
            <Activity className="h-3 w-3 text-emerald-400" />
            <span>SONDER API</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("agents")}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-primary/35 bg-primary/15 px-2.5 font-mono text-[11px] font-semibold text-primary hover:bg-primary/25"
          >
            <Network className="h-3 w-3" />
            <span>22 AGENTS IA</span>
          </button>

          {isFounder ? (
            <button
              type="button"
              onClick={() => onToggleSiteLock(!siteStatus.isLocked)}
              className={`inline-flex h-7 items-center gap-1.5 rounded px-2.5 font-mono text-[11px] font-semibold ${
                siteStatus.isLocked
                  ? "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                  : "border border-white/[0.12] bg-white/[0.04] text-emerald-300 hover:bg-white/[0.08]"
              }`}
            >
              {siteStatus.isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              <span>{siteStatus.isLocked ? "SITE: LOCKED" : "SITE: OPEN"}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* ROW 1 : 8 Cellules Télémétriques Haute Densité */}
      <section
        aria-label="Matrice télémétrique 8 cellules"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-8"
      >
        {telemetryCells.map((cell) => (
          <button
            key={cell.code}
            type="button"
            onClick={cell.onClick}
            className="nx-admin-expert-pane group flex flex-col justify-between rounded-lg p-2.5 text-left transition-colors hover:border-white/20 hover:bg-[#101018]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[10px] tracking-wider text-zinc-500">
                {cell.code} · {cell.label}
              </span>
              <ArrowUpRight className="h-3 w-3 shrink-0 text-zinc-600 group-hover:text-zinc-300" />
            </div>
            <p
              className={`mt-1.5 truncate font-mono text-base font-semibold tabular-nums ${cell.tone}`}
            >
              {loadingCore && !stats ? "…" : cell.value}
            </p>
            <p className="mt-1 truncate font-mono text-[10px] tabular-nums text-zinc-500">
              {cell.delta}
            </p>
          </button>
        ))}
      </section>

      {/* ROW 2 : Télémétrie Temporelle (5) + Sondes & Heap V8 (4) + Escadron 7 Bots (3) */}
      <div className="grid gap-3 xl:grid-cols-12">
        {/* PANE A : Courbes Multi-Séries */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-lg xl:col-span-5">
          <div className="nx-admin-expert-pane-header flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
            <div>
              <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                TELEMETRY.TIMELINE
              </p>
              <h2 className="text-xs font-semibold text-white">
                Flux Lectures · Connexions · Inscriptions ({analyticsDays}j)
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded border border-white/[0.1] bg-[#07070b] p-0.5 font-mono text-[10px]">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onChangeDays(d)}
                    className={`rounded-xs px-1.5 py-0.5 ${
                      analyticsDays === d
                        ? "bg-white/[0.14] font-semibold text-white"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {d}J
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded border border-white/[0.1] bg-[#07070b] p-0.5 font-mono text-[10px]">
                {(
                  [
                    ["monotone", "SPL"],
                    ["linear", "LIN"],
                    ["step", "STP"],
                  ] as const
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCurveMode(m)}
                    className={`rounded-xs px-1.5 py-0.5 ${
                      curveMode === m
                        ? "bg-primary/25 font-semibold text-primary"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-[220px] w-full px-3 pt-3">
            {analytics && analytics.timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.timeline}
                  margin={{ top: 4, right: 6, left: -22, bottom: 0 }}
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
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={18}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#08080d",
                      border: "1px solid rgba(255,255,255,0.14)",
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontFamily: "var(--font-mono)",
                    }}
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveMode}
                    dataKey="watches"
                    name="Lectures"
                    stroke="var(--primary)"
                    strokeWidth={1.8}
                    fill="url(#nocWatches)"
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveMode}
                    dataKey="active"
                    name="Actifs"
                    stroke="#38bdf8"
                    strokeWidth={1.5}
                    fill="url(#nocActive)"
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveMode}
                    dataKey="signups"
                    name="Inscriptions"
                    stroke="#34d399"
                    strokeWidth={1.5}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center font-mono text-xs text-zinc-600">
                EN ATTENTE DE TÉLÉMÉTRIE…
              </div>
            )}
          </div>

          <div className="grid grid-cols-4 divide-x divide-white/[0.06] border-t border-white/[0.07] font-mono text-[11px]">
            <div className="px-3 py-2">
              <span className="block text-[10px] text-zinc-500">COMPLÉTION</span>
              <span className="font-semibold text-white">
                {analytics?.engagement.completionRatePct ?? 0}%
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[10px] text-zinc-500">FAVORIS</span>
              <span className="font-semibold text-white">
                {analytics?.engagement.favoriteRatePct ?? 0}%
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[10px] text-zinc-500">ÉP / COMPTE</span>
              <span className="font-semibold text-white">
                {analytics?.engagement.avgEpisodesPerUser ?? 0}
              </span>
            </div>
            <div className="px-3 py-2">
              <span className="block text-[10px] text-zinc-500">LISTE / COMPTE</span>
              <span className="font-semibold text-white">
                {analytics?.engagement.avgListPerUser ?? 0}
              </span>
            </div>
          </div>
        </section>

        {/* PANE B : Matrice Sondes HTTP, DB & Mémoire V8 */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-lg xl:col-span-4">
          <div className="nx-admin-expert-pane-header flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div>
              <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                INFRA.PROBES &amp; V8 HEAP
              </p>
              <h2 className="text-xs font-semibold text-white">
                Sondes Réseau &amp; Processus Serveur
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onProbeService(undefined)}
              disabled={loadingHealth}
              className="inline-flex h-6 items-center gap-1 rounded border border-white/[0.12] px-2 font-mono text-[10px] text-zinc-300 hover:border-white/25 hover:text-white disabled:opacity-40"
            >
              <RefreshCw className={`h-2.5 w-2.5 ${loadingHealth ? "animate-spin" : ""}`} />
              <span>PROBE ALL</span>
            </button>
          </div>

          <div className="nx-admin-scrollbar max-h-[215px] flex-1 divide-y divide-white/[0.05] overflow-y-auto px-3">
            {allServices.length > 0 ? (
              allServices.map((svc) => {
                const color = !svc.ok ? "#f87171" : svc.latency > 900 ? "#fbbf24" : "#34d399";
                return (
                  <div
                    key={svc.key}
                    className="flex items-center justify-between gap-2 py-2 font-mono text-[11px]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          !svc.ok
                            ? "bg-red-500"
                            : svc.latency > 900
                              ? "bg-amber-400"
                              : "bg-emerald-400"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-sans text-xs font-medium text-zinc-200">
                          {svc.name}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          HTTP {svc.status || "—"} · P95 {svc.stats.p95}ms · {svc.stats.uptime}%
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <MiniSparkline values={svc.history} color={color} />
                      <span className="w-12 text-right font-semibold tabular-nums text-white">
                        {svc.ok ? `${svc.latency}ms` : "ERR"}
                      </span>
                      <button
                        type="button"
                        onClick={() => onProbeService(svc.key)}
                        disabled={loadingHealth}
                        className="rounded border border-white/[0.1] px-1.5 py-0.5 text-[10px] text-zinc-400 hover:border-white/25 hover:text-white"
                      >
                        PING
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="grid h-40 place-items-center font-mono text-xs text-zinc-600">
                SONDES EN INITIALISATION…
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.07] bg-white/[0.015] px-3.5 py-2.5 font-mono text-[11px]">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-zinc-400">
                RSS {rssMb} Mo (seuil {memWarnMb} Mo)
              </span>
              <span className="text-zinc-300">
                V8 HEAP {heapUsedMb}/{heapTotalMb} Mo ({heapPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className={`h-full rounded-full ${heapPct > 85 ? "bg-amber-400" : "bg-primary"}`}
                style={{ width: `${heapPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* PANE C : Escadron des 7 Bots & Modération Auto */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-lg xl:col-span-3">
          <div className="nx-admin-expert-pane-header flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div>
              <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                SEC.7-BOTS MATRIX
              </p>
              <h2 className="text-xs font-semibold text-white">
                Escadron Automatisé &amp; Sensibilité
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("moderation")}
              className="font-mono text-[10px] text-primary hover:underline"
            >
              CENTRE →
            </button>
          </div>

          <div className="nx-admin-scrollbar max-h-[215px] flex-1 divide-y divide-white/[0.05] overflow-y-auto px-3">
            {ADMIN_BOT_DEFINITIONS.map((bot) => {
              const rep = botsState?.reports?.[bot.id];
              const st = rep?.status ?? "idle";
              const isRunning = runningBotId === bot.id || runningBotId === "all";
              return (
                <div
                  key={bot.id}
                  className="flex items-center justify-between gap-2 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        st === "critical"
                          ? "bg-red-500"
                          : st === "warning"
                            ? "bg-amber-400"
                            : st === "ok"
                              ? "bg-emerald-400"
                              : "bg-zinc-600"
                      }`}
                    />
                    <span className="truncate font-medium text-zinc-200">{bot.shortName}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                    <span className="text-zinc-500">
                      {rep ? `${rep.findings.length} sig.` : "PRÊT"}
                    </span>
                    <button
                      type="button"
                      disabled={runningBotId !== null}
                      onClick={() => onRunBot(bot.id)}
                      className="rounded border border-white/[0.1] px-1.5 py-0.5 text-zinc-300 hover:border-primary/50 hover:text-primary disabled:opacity-40"
                    >
                      {isRunning ? "…" : "RUN"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-white/[0.07] bg-white/[0.015] px-3.5 py-2">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <span className="text-zinc-400">POLITIQUE BOT</span>
              <div className="inline-flex rounded border border-white/[0.1] bg-[#07070b] p-0.5">
                {(
                  [
                    ["lenient", "SOUPLE"],
                    ["balanced", "ÉQUIL."],
                    ["strict", "STRICT"],
                  ] as const
                ).map(([sens, lbl]) => {
                  const active = (moderation?.config?.sensitivity ?? "balanced") === sens;
                  return (
                    <button
                      key={sens}
                      type="button"
                      disabled={!isFounder}
                      onClick={() => onUpdateModerationSensitivity(sens)}
                      className={`rounded-xs px-1.5 py-0.5 ${
                        active
                          ? "bg-primary font-semibold text-primary-foreground"
                          : "text-zinc-500 hover:text-zinc-200"
                      } disabled:opacity-40`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ROW 3 : Matrice 300 Fonctions Express (4) + Directoire RBAC (4) + Contenus & Langues (4) */}
      <div className="grid gap-3 xl:grid-cols-12">
        {/* PANE D : Contrôle Direct 300 Fonctions & Presets */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-lg xl:col-span-4">
          <div className="nx-admin-expert-pane-header flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div>
              <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                CFG.MATRIX (F001–F300)
              </p>
              <h2 className="text-xs font-semibold text-white">
                Presets &amp; Accès Direct aux 300 Clés
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("features")}
              className="inline-flex items-center gap-1 font-mono text-[10px] text-primary hover:underline"
            >
              <Sliders className="h-3 w-3" />
              <span>300 CLÉS →</span>
            </button>
          </div>

          <div className="space-y-2.5 p-3">
            <div className="flex flex-wrap gap-1">
              {ADMIN_PRESETS.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!isFounder}
                    onClick={() => onApplyPreset(preset.id)}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10px] transition-colors disabled:opacity-40 ${
                      active
                        ? "border-primary/60 bg-primary/20 font-semibold text-primary"
                        : "border-white/[0.09] bg-[#07070b] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    <Zap className="h-2.5 w-2.5" />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 rounded border border-white/[0.1] bg-[#07070b] px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <input
                value={featurePinQuery}
                onChange={(e) => setFeaturePinQuery(e.target.value)}
                placeholder="Filtrer F001–F300 en direct (ex: F014, IA, neige, CSV)…"
                className="w-full bg-transparent font-mono text-[11px] text-white placeholder:text-zinc-600 focus:outline-none"
              />
            </div>

            <ul className="nx-admin-scrollbar max-h-[180px] divide-y divide-white/[0.05] overflow-y-auto">
              {quickFeatures.map((feat) => (
                <li key={feat.id} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs text-zinc-200">
                      <span className="mr-1.5 font-mono text-[10px] text-zinc-500">{feat.id}</span>
                      {feat.title}
                    </p>
                  </div>
                  {renderInlineFeatureAction(feat)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* PANE E : Directoire RBAC & Modération Rapide */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-lg xl:col-span-4">
          <div className="nx-admin-expert-pane-header flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
            <div>
              <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                RBAC.DIRECTORY ({users.length})
              </p>
              <h2 className="text-xs font-semibold text-white">
                Opérations Comptes &amp; Inspection
              </h2>
            </div>

            <div className="inline-flex rounded border border-white/[0.1] bg-[#07070b] p-0.5 font-mono text-[10px]">
              {(
                [
                  ["all", "TOUS"],
                  ["active", "24H"],
                  ["staff", "STAFF"],
                  ["banned", "BANNIS"],
                ] as const
              ).map(([flt, lbl]) => (
                <button
                  key={flt}
                  type="button"
                  onClick={() => setUserFilter(flt)}
                  className={`rounded-xs px-1.5 py-0.5 ${
                    userFilter === flt
                      ? "bg-white/[0.14] font-semibold text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="nx-admin-scrollbar max-h-[245px] flex-1 divide-y divide-white/[0.05] overflow-y-auto px-3">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((u) => {
                const protectedAccount =
                  Boolean(u.isOwner) ||
                  u.discordId === currentUserId ||
                  (!isFounder && u.role !== "user");
                return (
                  <div
                    key={u.discordId}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            u.isBanned ? "bg-red-500" : "bg-emerald-400"
                          }`}
                        />
                        <span className="truncate font-medium text-zinc-100">{u.username}</span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          [{roleLabel(u.role)}]
                        </span>
                      </div>
                      <p className="truncate font-mono text-[10px] text-zinc-500">
                        {u.historyCount} ép. · {u.watchListCount} liste ·{" "}
                        {formatRelative(u.lastLoginAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 font-mono text-[10px]">
                      <button
                        type="button"
                        onClick={() => onInspectUser(u.discordId)}
                        title="Inspecter dans le rail latéral"
                        className="inline-flex h-6 items-center gap-1 rounded border border-white/[0.1] px-1.5 text-zinc-300 hover:border-white/25 hover:text-white"
                      >
                        <Eye className="h-2.5 w-2.5" />
                        <span>INSP</span>
                      </button>
                      {u.isBanned ? (
                        <button
                          type="button"
                          disabled={protectedAccount}
                          onClick={() => onUnbanUser(u.discordId)}
                          className="inline-flex h-6 items-center gap-1 rounded bg-emerald-500/20 px-1.5 font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                        >
                          <Undo2 className="h-2.5 w-2.5" />
                          <span>UNBAN</span>
                        </button>
                      ) : !protectedAccount ? (
                        <button
                          type="button"
                          onClick={() => onRequestBanUser(u)}
                          className="inline-flex h-6 items-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-1.5 text-red-300 hover:bg-red-500/20"
                        >
                          <Ban className="h-2.5 w-2.5" />
                          <span>BAN</span>
                        </button>
                      ) : (
                        <Shield className="h-3.5 w-3.5 text-zinc-600" />
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="grid h-40 place-items-center font-mono text-xs text-zinc-600">
                AUCUN COMPTE DANS CE FILTRE
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.07] px-3.5 py-2 font-mono text-[10px] text-zinc-500">
            <span>
              <Users className="mr-1 inline h-3 w-3" />
              {formatNum(counts?.staff)} staff · {formatNum(counts?.founders)} fondateur(s)
            </span>
            <button
              type="button"
              onClick={() => onNavigate("users")}
              className="text-primary hover:underline"
            >
              TABLE COMPLÈTE →
            </button>
          </div>
        </section>

        {/* PANE F : Top Catalogue, Distribution Audio & État Public */}
        <section className="nx-admin-expert-pane flex flex-col justify-between rounded-lg xl:col-span-4">
          <div className="nx-admin-expert-pane-header flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div>
              <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                CATALOG.METRICS &amp; AUDIO
              </p>
              <h2 className="text-xs font-semibold text-white">
                Top Animés Visionnés &amp; Répartition Langues
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("site")}
              className="font-mono text-[10px] text-primary hover:underline"
            >
              SITE &amp; ANNONCES →
            </button>
          </div>

          <div className="flex-1 space-y-3 p-3">
            {analytics && analytics.topWatchedAnime.length > 0 ? (
              <ul className="divide-y divide-white/[0.05]">
                {analytics.topWatchedAnime.slice(0, 5).map((anime, index) => (
                  <li
                    key={anime.animeId}
                    className="flex items-center justify-between gap-2 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] text-zinc-500">
                        #{String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="truncate font-medium text-zinc-100">{anime.title}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400">
                      {formatNum(anime.views)} vues · {anime.uniqueProfiles}p
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="grid h-28 place-items-center font-mono text-xs text-zinc-600">
                AUCUNE DONNÉE DE LECTURE
              </div>
            )}

            {/* Répartition VOSTFR / VF */}
            {analytics && analytics.languageBreakdown.length > 0 ? (
              <div className="rounded border border-white/[0.07] bg-[#07070b] p-2.5">
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                  <span>RÉPARTITION AUDIO</span>
                  <span>
                    {analytics.languageBreakdown
                      .map((l) => {
                        const pct = languageTotal ? Math.round((l.count / languageTotal) * 100) : 0;
                        return `${l.language} ${pct}%`;
                      })
                      .join(" · ")}
                  </span>
                </div>
                <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  {analytics.languageBreakdown.map((l, idx) => {
                    const pct = languageTotal ? (l.count / languageTotal) * 100 : 0;
                    const barColors = ["bg-primary", "bg-sky-400", "bg-emerald-400"];
                    return (
                      <div
                        key={l.language}
                        className={barColors[idx % barColors.length]}
                        style={{ width: `${pct}%` }}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.07] bg-white/[0.015] px-3.5 py-2 font-mono text-[10px]">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <Sparkles className="h-3 w-3 text-primary" />
              <span>Annonce: {featureValues["comm_announcement_enabled"] ? "ACTIVE" : "OFF"}</span>
            </span>
            <span className="flex items-center gap-1.5">
              {!stats?.configured ? (
                <span className="text-amber-300">
                  <Database className="mr-1 inline h-3 w-3" />
                  DB: MEMORY
                </span>
              ) : (
                <span className="text-emerald-400">
                  <Database className="mr-1 inline h-3 w-3" />
                  DB: SUPABASE
                </span>
              )}
            </span>
          </div>
        </section>
      </div>

      {moderation && moderation.stats.unreadAlerts > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 font-mono text-xs text-red-200">
          <span className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-400" />
            <span>
              ALERTE ACTIVE : {moderation.stats.unreadAlerts} signalement(s) non lu(s) sur
              l&apos;escadron de modération
            </span>
          </span>
          <button
            type="button"
            onClick={() => onNavigate("moderation")}
            className="rounded bg-red-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-400"
          >
            TRAITER MAINTENANT →
          </button>
        </div>
      ) : null}
    </div>
  );
}
