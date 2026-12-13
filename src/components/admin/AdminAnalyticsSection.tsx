import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import { formatNum, type AnalyticsPayload, type StatsPayload } from "./admin-types";
import type { AdminFeatureValue } from "@/lib/admin-features";

interface AdminAnalyticsSectionProps {
  analytics: AnalyticsPayload | null;
  stats: StatsPayload | null;
  days: number;
  loading: boolean;
  featureValues: Record<string, AdminFeatureValue>;
  onChangeDays: (days: number) => void;
  onRefresh: () => void;
  onRunAction: (actionKind: string, label?: string) => void;
}

const CHART_COLORS = ["#8b5cf6", "#38bdf8", "#34d399", "#f59e0b", "#f43f5e", "#a78bfa"];

export function AdminAnalyticsSection({
  analytics,
  stats,
  days,
  loading,
  featureValues,
  onChangeDays,
  onRefresh,
  onRunAction,
}: AdminAnalyticsSectionProps) {
  const chartMode = String(featureValues["analytics_chart_mode"] ?? "area");
  const showGrid = featureValues["analytics_show_gridlines"] !== false;
  const topLimit = Math.min(25, Math.max(5, Number(featureValues["analytics_top_limit"] ?? 10)));

  const engagementCards = [
    {
      label: "Rétention 7 jours",
      value: `${analytics?.engagement.retention7dPct ?? 0} %`,
      sub: `${formatNum(analytics?.accountHealth.active7d)} membres actifs`,
    },
    {
      label: "Rétention 30 jours",
      value: `${analytics?.engagement.retention30dPct ?? 0} %`,
      sub: `${formatNum(analytics?.accountHealth.inactive30d)} inactifs > 30 j`,
    },
    {
      label: "Taux de complétion",
      value: `${analytics?.engagement.completionRatePct ?? 0} %`,
      sub: "Animés marqués Terminés",
    },
    {
      label: "Taux de favoris",
      value: `${analytics?.engagement.favoriteRatePct ?? 0} %`,
      sub: "Part d'animés en favoris",
    },
    {
      label: "Profils / compte",
      value: String(analytics?.engagement.avgProfilesPerUser ?? 0),
      sub: `${formatNum(stats?.counts.profiles)} profils au total`,
    },
    {
      label: "Épisodes / compte",
      value: String(analytics?.engagement.avgEpisodesPerUser ?? 0),
      sub: `${formatNum(stats?.counts.history)} lectures enregistrées`,
    },
  ];

  const topWatched = (analytics?.topWatchedAnime ?? []).slice(0, topLimit);
  const topListed = (analytics?.topListedAnime ?? []).slice(0, topLimit);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">Analytique globale du site</h2>
          <p className="text-xs text-zinc-500">
            Données agrégées en temps réel depuis comptes, profils, historique, Ma Liste,
            préférences et moteur IA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/[0.09] bg-[#101016] p-0.5 text-xs">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDays(d)}
                className={
                  days === d
                    ? "rounded-md bg-white/[0.1] px-2.5 py-1 font-semibold text-white"
                    : "rounded-md px-2.5 py-1 text-zinc-400 hover:text-zinc-200"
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
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("export_analytics_json", "Export analytique JSON")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("export_top_anime_csv", "Export Top animés CSV")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-200 hover:border-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Top CSV</span>
          </button>
        </div>
      </div>

      {/* Bandeau d'engagement */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {engagementCards.map((card) => (
          <div key={card.label} className="rounded-xl border border-white/[0.08] bg-[#101016] p-4">
            <p className="text-[11px] font-medium text-zinc-400">{card.label}</p>
            <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-white">
              {card.value}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">{card.sub}</p>
          </div>
        ))}
      </section>

      {/* Courbe principale Inscriptions / Actifs / Visionnages */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Évolution quotidienne ({days} jours)
            </h3>
            <p className="text-xs text-zinc-500">
              Inscriptions Discord, connexions actives et volume de visionnages par jour
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-violet-500" /> Visionnages
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" /> Actifs
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Inscriptions
            </span>
          </div>
        </div>

        <div className="mt-5 h-[280px] w-full">
          {analytics && analytics.timeline.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === "bar" ? (
                <BarChart
                  data={analytics.timeline}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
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
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c0c12",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    isAnimationActive={false}
                    dataKey="watches"
                    name="Visionnages"
                    fill="#8b5cf6"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    isAnimationActive={false}
                    dataKey="active"
                    name="Actifs"
                    fill="#38bdf8"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    isAnimationActive={false}
                    dataKey="signups"
                    name="Inscriptions"
                    fill="#34d399"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={analytics.timeline}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="anWatches" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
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
                    type="monotone"
                    dataKey="watches"
                    name="Visionnages"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    fill="url(#anWatches)"
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="active"
                    name="Actifs"
                    stroke="#38bdf8"
                    strokeWidth={1.75}
                    fill="url(#anActive)"
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="signups"
                    name="Inscriptions"
                    stroke="#34d399"
                    strokeWidth={1.75}
                    fill="none"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="grid h-full place-items-center text-xs text-zinc-500">
              Aucune donnée temporelle disponible.
            </div>
          )}
        </div>
      </section>

      {/* Top animés visionnés + Top Ma Liste */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">Top animés visionnés</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Classement par volume d&apos;épisodes suivis
          </p>
          {topWatched.length > 0 ? (
            <div className="mt-4 h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topWatched.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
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
                    dataKey="title"
                    width={140}
                    stroke="#a1a1aa"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c0c12",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="views" name="Lectures" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-xs text-zinc-500">Aucun historique enregistré.</p>
          )}
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">Animés les plus ajoutés à Ma Liste</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Ajouts totaux et nombre de mises en favoris
          </p>
          {topListed.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] text-zinc-500">
                    <th className="pb-2 font-medium">#</th>
                    <th className="pb-2 font-medium">Titre</th>
                    <th className="pb-2 text-right font-medium">Ajouts</th>
                    <th className="pb-2 text-right font-medium">Favoris</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {topListed.slice(0, 8).map((item, idx) => (
                    <tr key={item.animeId}>
                      <td className="py-2 font-mono text-zinc-500">{idx + 1}</td>
                      <td className="max-w-[240px] truncate py-2 font-medium text-zinc-200">
                        {item.title}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-zinc-300">
                        {formatNum(item.total)}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-amber-300">
                        {formatNum(item.favorites)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-16 text-center text-xs text-zinc-500">Aucune entrée dans Ma Liste.</p>
          )}
        </section>
      </div>

      {/* Répartitions détaillées : Statuts Ma Liste, Langues, Thèmes, Rôles & IA */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">Statuts Ma Liste</h3>
          {analytics && analytics.watchListByStatus.length > 0 ? (
            <>
              <div className="mt-3 h-[160px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.watchListByStatus}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {analytics.watchListByStatus.map((entry, idx) => (
                        <Cell key={entry.status} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0c0c12",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1.5 text-xs">
                {analytics.watchListByStatus.map((item, idx) => (
                  <li key={item.status} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-zinc-300">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {item.label}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-400">
                      {formatNum(item.count)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="py-12 text-center text-xs text-zinc-500">Aucune donnée de liste.</p>
          )}
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">Préférences langues</h3>
          <p className="mt-0.5 text-xs text-zinc-500">VOSTFR vs VF</p>
          {analytics && analytics.languageBreakdown.length > 0 ? (
            <div className="mt-4 space-y-3">
              {(() => {
                const total = Math.max(
                  1,
                  analytics.languageBreakdown.reduce((sum, i) => sum + i.count, 0),
                );
                return analytics.languageBreakdown.map((item, idx) => {
                  const pct = Math.round((item.count / total) * 100);
                  return (
                    <div key={item.language}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-200">{item.language}</span>
                        <span className="font-mono tabular-nums text-zinc-400">
                          {formatNum(item.count)} · {pct} %
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          ) : (
            <p className="py-12 text-center text-xs text-zinc-500">Aucune donnée de langue.</p>
          )}
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">Thèmes &amp; Rôles</h3>
          <p className="mt-0.5 text-xs text-zinc-500">Personnalisation &amp; privilèges</p>
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5 text-xs">
              {(analytics?.roleBreakdown ?? []).map((item) => (
                <div key={item.role} className="flex items-center justify-between">
                  <span className="text-zinc-300">{item.label}</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {formatNum(item.count)}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-white/[0.07] pt-3">
              <p className="mb-2 text-[11px] font-medium text-zinc-500">Thèmes adoptés</p>
              {analytics && analytics.themeBreakdown.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {analytics.themeBreakdown.slice(0, 5).map((item) => (
                    <li key={item.theme} className="flex items-center justify-between">
                      <span className="capitalize text-zinc-300">{item.theme}</span>
                      <span className="font-mono tabular-nums text-zinc-400">
                        {formatNum(item.count)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-500">Aucun réglage enregistré.</p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
          <h3 className="text-sm font-semibold text-white">Moteur IA &amp; Quotas</h3>
          <p className="mt-0.5 text-xs text-zinc-500">Passerelle active côté serveur</p>
          <dl className="mt-4 divide-y divide-white/[0.06] text-xs">
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-400">Fournisseurs actifs</dt>
              <dd className="font-mono text-zinc-200">
                {analytics?.aiStatus.configuredProviders.length
                  ? analytics.aiStatus.configuredProviders.join(", ").toUpperCase()
                  : "Aucun"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-400">Modèle par défaut</dt>
              <dd
                className="max-w-[140px] truncate font-mono text-zinc-200"
                title={analytics?.aiStatus.activeModel}
              >
                {analytics?.aiStatus.activeModel ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-400">Outils IA branchés</dt>
              <dd className="font-mono tabular-nums text-zinc-200">
                {analytics?.aiStatus.toolCount ?? 0}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-400">Plafond tokens</dt>
              <dd className="font-mono tabular-nums text-zinc-200">
                {analytics?.aiStatus.maxTokensLimit
                  ? formatNum(analytics.aiStatus.maxTokensLimit)
                  : "Illimité"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-400">Débit autorisé</dt>
              <dd className="font-mono tabular-nums text-emerald-400">
                {analytics?.aiStatus.rateLimitPerMin ?? 40} req/min
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
