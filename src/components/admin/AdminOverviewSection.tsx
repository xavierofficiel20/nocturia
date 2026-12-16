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
  Bot,
  Copy,
  Database,
  Download,
  Network,
  RefreshCw,
  Server,
  ShieldAlert,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import { AuroraBubbles } from "@/components/ui/aurora-bubbles";
import { resolveSiteAuroraConfig } from "@/lib/aurora-theme";
import { useThemePreferences } from "@/lib/theme";
import {
  formatNum,
  formatRelative,
  formatUptime,
  roleLabel,
  type AdminBotsStatePayload,
  type AdminUserRow,
  type AdminWorkspaceId,
  type AnalyticsPayload,
  type AuditEntry,
  type HealthPayload,
  type ModerationBotStatePayload,
  type StatsPayload,
} from "./admin-types";
import type { AdminFeatureValue } from "@/lib/admin-features";

interface AdminOverviewSectionProps {
  stats: StatsPayload | null;
  analytics: AnalyticsPayload | null;
  health: HealthPayload | null;
  users: AdminUserRow[];
  audit: AuditEntry[];
  moderation: ModerationBotStatePayload | null;
  botsState: AdminBotsStatePayload | null;
  loading: boolean;
  featureValues: Record<string, AdminFeatureValue>;
  modifiedFeaturesCount: number;
  totalFeaturesCount: number;
  onNavigate: (workspace: AdminWorkspaceId) => void;
  onSelectUser: (discordId: string) => void;
  onRunAction: (actionKind: string, label?: string) => void;
}

export function AdminOverviewSection({
  stats,
  analytics,
  health,
  users,
  audit,
  moderation,
  botsState,
  loading,
  featureValues,
  modifiedFeaturesCount,
  totalFeaturesCount,
  onNavigate,
  onSelectUser,
  onRunAction,
}: AdminOverviewSectionProps) {
  const { preferences } = useThemePreferences();
  const auroraConfig = resolveSiteAuroraConfig({
    theme: preferences.theme,
    customAccent: preferences.customAccent,
    surfaceMood: preferences.surfaceMood,
    auroraBackground: preferences.auroraBackground,
    auroraIntensity: preferences.auroraIntensity,
    auroraSpeed: preferences.auroraSpeed,
    auroraInteractive: preferences.auroraInteractive,
    cinemaMode: preferences.cinemaMode,
    reducedMotion: preferences.reducedMotion,
    dataSaver: preferences.dataSaver,
  });

  const compactNumbers = featureValues["overview_number_format"] === "compact";
  const showDeltas = featureValues["overview_show_deltas"] !== false;
  const showRecentSignups = featureValues["overview_show_recent_signups"] !== false;
  const showRecentAudit = featureValues["overview_show_recent_audit"] !== false;
  const showTopAnime = featureValues["overview_show_top_anime"] !== false;
  const showServerCard = featureValues["overview_show_server_card"] !== false;
  const recentLimit = Math.min(
    20,
    Math.max(3, Number(featureValues["overview_recent_limit"] ?? 8)),
  );
  const curveType = String(featureValues["overview_chart_curve"] ?? "monotone") as
    "monotone" | "linear" | "step";
  const banRateWarn = Number(featureValues["overview_ban_rate_warn_pct"] ?? 10);
  const anomalyAlerts = featureValues["overview_anomaly_alerts"] !== false;

  const counts = stats?.counts;
  const derived = stats?.derived;
  const onlineServices = health ? health.services.filter((s) => s.ok).length : 0;
  const totalServices = health ? health.services.length : 0;
  const avgLatency =
    health && health.services.length > 0
      ? Math.round(health.services.reduce((sum, s) => sum + s.latency, 0) / health.services.length)
      : 0;

  const recentUsers = [...users]
    .sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    })
    .slice(0, recentLimit);

  const showBanAnomaly =
    anomalyAlerts && (derived?.banRatePct ?? 0) >= banRateWarn && (counts?.banned ?? 0) > 0;

  const kpis = [
    {
      label: "Comptes inscrits",
      value: formatNum(counts?.users, compactNumbers),
      meta: showDeltas
        ? `+${formatNum(counts?.new7d)} sur 7 j · +${formatNum(counts?.new30d)} sur 30 j`
        : `${formatNum(counts?.staff)} staff`,
      onClick: () => onNavigate("users"),
    },
    {
      label: "Actifs (24 h)",
      value: formatNum(counts?.active24h, compactNumbers),
      meta: showDeltas
        ? `${derived?.active24hRatePct ?? 0} % de la base · ${formatNum(counts?.active7d)} sur 7 j`
        : `${formatNum(counts?.active7d)} actifs 7 j`,
      onClick: () => onNavigate("analytics"),
    },
    {
      label: "Épisodes visionnés",
      value: formatNum(counts?.history, compactNumbers),
      meta: showDeltas
        ? `${derived?.avgEpisodesPerUser ?? 0} moy./compte · ${formatNum(counts?.profiles)} profils`
        : `${formatNum(counts?.profiles)} profils`,
      onClick: () => onNavigate("analytics"),
    },
    {
      label: "Animés dans Ma Liste",
      value: formatNum(counts?.list, compactNumbers),
      meta: showDeltas
        ? `${derived?.avgListPerUser ?? 0} moy./compte · ${analytics?.engagement.favoriteRatePct ?? 0} % favoris`
        : `${analytics?.engagement.completionRatePct ?? 0} % terminés`,
      onClick: () => onNavigate("analytics"),
    },
    {
      label: "Comptes suspendus",
      value: formatNum(counts?.banned, compactNumbers),
      meta: showDeltas
        ? `${derived?.banRatePct ?? 0} % taux de ban · ${formatNum(counts?.staff)} admins`
        : `${formatNum(counts?.founders)} fondateur(s)`,
      tone: (counts?.banned ?? 0) > 0 ? "text-red-400" : "text-zinc-100",
      onClick: () => onRunAction("filter_banned", "Filtrer les comptes suspendus"),
    },
    {
      label: "Santé des services",
      value: totalServices ? `${onlineServices}/${totalServices}` : "—",
      meta: health
        ? `Latence moy. ${avgLatency} ms · DB ${health.database.ok ? `${health.database.latency} ms` : "hors ligne"}`
        : "Sonde en attente",
      tone:
        totalServices > 0 && onlineServices === totalServices
          ? "text-emerald-400"
          : totalServices > 0
            ? "text-amber-300"
            : "text-zinc-100",
      onClick: () => onNavigate("health"),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Bannière Infos Plateforme — Fond Aurora synchronisé au thème */}
      <section
        aria-label="Informations plateforme Nocturia"
        className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0a0a12]"
      >
        <AuroraBubbles
          colors={auroraConfig.colors}
          baseColor="#090910"
          speed={auroraConfig.speed}
          blur={54}
          paused={auroraConfig.paused || !auroraConfig.enabled}
          interactive={auroraConfig.interactive}
          layerOpacity={auroraConfig.enabled ? 0.62 : 0.24}
          dotOpacity={0.14}
          className="p-5 sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#08080e]/85 via-[#090912]/65 to-[#08080e]/75"
          />
          <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-300/90">
                <span>Nocturia Admin</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span>Node {stats?.server.node ?? "—"}</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span>Uptime {formatUptime(stats?.server.uptimeSeconds)}</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className={health?.database.ok ? "text-emerald-300" : "text-amber-200"}>
                  BDD {health?.database.ok ? `${health.database.latency} ms` : "en attente"}
                </span>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                Centre de pilotage &amp; informations système
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-zinc-300 sm:text-sm">
                {formatNum(counts?.users, compactNumbers)} comptes suivis,{" "}
                {formatNum(counts?.active24h, compactNumbers)} actifs sur 24 h,{" "}
                {totalServices
                  ? `${onlineServices}/${totalServices} services en ligne`
                  : "sondes prêtes"}{" "}
                et {totalFeaturesCount} réglages administrables.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("agents")}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                <Network className="h-3.5 w-3.5" />
                <span>Orchestrateur IA</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("health")}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.16] bg-black/35 px-3.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white/[0.1]"
              >
                <Activity className="h-3.5 w-3.5 text-emerald-300" />
                <span>Santé API</span>
              </button>
            </div>
          </div>
        </AuroraBubbles>
      </section>

      {stats && !stats.configured ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-200">
          <div className="flex items-center gap-2.5">
            <Database className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              Base de données Supabase non configurée sur cet environnement. Les compteurs affichent
              0 jusqu&apos;à la configuration de <code className="font-mono">SUPABASE_URL</code> et{" "}
              <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code>.
            </span>
          </div>
        </div>
      ) : null}

      {showBanAnomaly ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/25 bg-red-500/[0.06] px-4 py-3 text-xs text-red-200">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>
              Alerte modération : le taux de suspension ({derived?.banRatePct} %) dépasse le seuil
              configuré ({banRateWarn} %).
            </span>
          </div>
          <button
            type="button"
            onClick={() => onRunAction("filter_banned")}
            className="font-semibold text-red-300 underline-offset-4 hover:underline"
          >
            Inspecter les bannis
          </button>
        </div>
      ) : null}

      {/* Grille KPI exécutive */}
      <section
        aria-label="Indicateurs clés du site"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101016] p-4 text-left transition-colors hover:border-white/[0.18] hover:bg-[#13131b]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">{kpi.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600 transition-colors group-hover:text-zinc-300" />
            </div>
            <p
              className={`mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                kpi.tone ?? "text-white"
              }`}
            >
              {loading && !stats ? "…" : kpi.value}
            </p>
            <p className="mt-1.5 text-[11px] tabular-nums text-zinc-500">{kpi.meta}</p>
          </button>
        ))}
      </section>

      {/* Graphique principal + Résumé Infrastructure / IA */}
      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Activité &amp; inscriptions ({analytics?.days ?? 30} derniers jours)
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Connexions actives, nouvelles inscriptions Discord et épisodes suivis
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="text-xs font-medium text-primary hover:underline"
            >
              Analytique complète →
            </button>
          </div>

          <div className="mt-5 h-[240px] w-full">
            {analytics && analytics.timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.timeline}
                  margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ovWatches" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="ovActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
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
                      backgroundColor: "#0c0c12",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveType}
                    dataKey="watches"
                    name="Visionnages"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    fill="url(#ovWatches)"
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveType}
                    dataKey="active"
                    name="Actifs"
                    stroke="#38bdf8"
                    strokeWidth={1.75}
                    fill="url(#ovActive)"
                  />
                  <Area
                    isAnimationActive={false}
                    type={curveType}
                    dataKey="signups"
                    name="Inscriptions"
                    stroke="#34d399"
                    strokeWidth={1.75}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-zinc-500">
                Aucune série temporelle disponible pour le moment.
              </div>
            )}
          </div>
        </section>

        <div className="space-y-4">
          {showServerCard ? (
            <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Server className="h-4 w-4 text-zinc-400" />
                  <span>Runtime &amp; Moteur IA</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("health")}
                  className="text-xs text-zinc-400 hover:text-white"
                >
                  Détails
                </button>
              </div>

              <dl className="mt-4 divide-y divide-white/[0.06] text-xs">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-zinc-400">Serveur Node</dt>
                  <dd className="font-mono tabular-nums text-zinc-200">
                    {stats?.server.node ?? "—"} · {formatUptime(stats?.server.uptimeSeconds)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-zinc-400">Mémoire RSS / Heap</dt>
                  <dd className="font-mono tabular-nums text-zinc-200">
                    {stats?.server.memoryMb ?? 0} Mo / {stats?.server.heapUsedMb ?? 0} Mo
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-zinc-400">Base de données</dt>
                  <dd
                    className={`font-mono tabular-nums ${
                      health?.database.ok ? "text-emerald-400" : "text-amber-300"
                    }`}
                  >
                    {health?.database.ok
                      ? `En ligne · ${health.database.latency} ms`
                      : health?.database.configured === false
                        ? "Non configurée"
                        : "Hors ligne"}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-zinc-400">Passerelle IA</dt>
                  <dd className="font-mono text-zinc-200">
                    {analytics?.aiStatus.configuredProviders.length
                      ? analytics.aiStatus.configuredProviders.join(", ").toUpperCase()
                      : "Clé absente"}{" "}
                    · {analytics?.aiStatus.toolCount ?? 0} outils
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-zinc-400">Matrice 300 fonctions</dt>
                  <dd className="font-mono tabular-nums text-zinc-200">
                    {totalFeaturesCount} actives · {modifiedFeaturesCount} modifiées
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Bot className="h-4 w-4 text-primary" />
                <span>Centre des 7 Bots</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("moderation")}
                className="text-xs text-primary hover:underline"
              >
                Ouvrir →
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3 text-xs">
              <span className="text-zinc-400">
                {botsState?.totals
                  ? `${botsState.totals.okCount} OK · ${botsState.totals.warningCount} vigilance · ${botsState.totals.criticalCount} critique`
                  : "7 bots de vérification prêts"}
              </span>
              <span
                className={`font-mono tabular-nums ${
                  (moderation?.stats?.unreadAlerts ?? 0) > 0
                    ? "font-semibold text-red-400"
                    : "text-emerald-400"
                }`}
              >
                {moderation?.stats?.unreadAlerts ?? 0} alerte(s) ·{" "}
                {moderation?.stats?.activeSuspensions ?? 0} suspension(s)
              </span>
            </div>
            {moderation && moderation.alerts.length > 0 ? (
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {moderation.alerts.slice(0, 3).map((alert) => (
                  <li key={alert.id} className="py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate("moderation")}
                      className="flex w-full items-center justify-between gap-2 text-left hover:text-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-200">
                          {alert.username}{" "}
                          <span className="font-mono text-[11px] text-zinc-500">
                            ({alert.riskScore}/100)
                          </span>
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">{alert.summary}</p>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[11px] ${
                          alert.actionTaken === "suspended" ? "text-red-400" : "text-amber-300"
                        }`}
                      >
                        {alert.actionTaken === "suspended" ? alert.durationLabel : "Alerte"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-zinc-500">
                Modération (membres + Staff), Failles, Animés indisponibles, Sorties 24h, Catalogue,
                Watchdog API et SEO.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <h2 className="text-sm font-semibold text-white">Actions rapides</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRunAction("run_all_bots", "Exécution des 7 bots")}
                className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
              >
                <Bot className="h-3.5 w-3.5 text-primary" />
                <span>Lancer les 7 bots</span>
              </button>
              <button
                type="button"
                onClick={() => onRunAction("run_health", "Diagnostic API")}
                className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
              >
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                <span>Sonder les API</span>
              </button>
              <button
                type="button"
                onClick={() => onRunAction("copy_exec_summary", "Copie bilan exécutif")}
                className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
              >
                <Copy className="h-3.5 w-3.5 text-sky-400" />
                <span>Copier bilan</span>
              </button>
              <button
                type="button"
                onClick={() => onRunAction("export_full_bundle", "Export diagnostic JSON")}
                className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
              >
                <Download className="h-3.5 w-3.5 text-amber-300" />
                <span>Pack JSON</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("features")}
                className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
              >
                <Sliders className="h-3.5 w-3.5 text-zinc-400" />
                <span>Centre 300 fonctions</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Top animés + Dernières inscriptions + Journal d'audit */}
      <div className="grid gap-4 xl:grid-cols-3">
        {showTopAnime ? (
          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>Top animés visionnés</span>
              </h2>
              <span className="font-mono text-[11px] text-zinc-500">Historique</span>
            </div>
            {analytics && analytics.topWatchedAnime.length > 0 ? (
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {analytics.topWatchedAnime.slice(0, 7).map((item, idx) => (
                  <li
                    key={item.animeId}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 font-mono text-[11px] text-zinc-500">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="truncate font-medium text-zinc-200">{item.title}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                      {formatNum(item.views)} vues · {item.uniqueProfiles} prof.
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 text-center text-xs text-zinc-500">
                Aucun visionnage enregistré pour l&apos;instant.
              </p>
            )}
          </section>
        ) : null}

        {showRecentSignups ? (
          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-sky-400" />
                <span>Dernières inscriptions</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("users")}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Tout voir
              </button>
            </div>
            {recentUsers.length > 0 ? (
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {recentUsers.map((member) => (
                  <li key={member.discordId} className="py-2">
                    <button
                      type="button"
                      onClick={() => onSelectUser(member.discordId)}
                      className="flex w-full items-center justify-between gap-3 text-left transition-colors hover:text-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-zinc-200">
                          {member.username}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {roleLabel(member.role)} · {member.historyCount} ép.
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-zinc-500">
                        {formatRelative(member.createdAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 text-center text-xs text-zinc-500">Aucun compte récent.</p>
            )}
          </section>
        ) : null}

        {showRecentAudit ? (
          <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <RefreshCw className="h-4 w-4 text-zinc-400" />
                <span>Journal récent</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("audit")}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Journal complet
              </button>
            </div>
            {audit.length > 0 ? (
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {audit.slice(0, 7).map((entry) => (
                  <li key={entry.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-zinc-200">{entry.details}</span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                        {formatRelative(entry.at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {entry.actorName} · {entry.action}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 text-center text-xs text-zinc-500">
                Les actions de modération, sondes et modifications apparaîtront ici.
              </p>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
