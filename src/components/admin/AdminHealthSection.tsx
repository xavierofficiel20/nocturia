import { Activity, Cpu, Database, RefreshCw, RotateCcw, Server, WifiOff } from "lucide-react";
import { formatDate, formatUptime, type HealthPayload, type HealthService } from "./admin-types";
import type { AdminFeatureValue } from "@/lib/admin-features";

interface AdminHealthSectionProps {
  health: HealthPayload | null;
  loading: boolean;
  isFounder: boolean;
  featureValues: Record<string, AdminFeatureValue>;
  onRunAllProbes: () => void;
  onProbeSingle: (serviceKey: string) => void;
  onResetHistory: () => void;
}

function LatencySparkline({ values, stroke }: { values: number[]; stroke: string }) {
  if (!values.length) {
    return (
      <div className="grid h-10 place-items-center text-[11px] text-zinc-600">
        En attente de mesures
      </div>
    );
  }
  const width = 240;
  const height = 40;
  const max = Math.max(100, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values
    .map((val, idx) => {
      const x = Math.round(idx * step);
      const y = Math.round(height - 4 - (val / max) * (height - 8));
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-10 w-full" aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}

export function AdminHealthSection({
  health,
  loading,
  isFounder,
  featureValues,
  onRunAllProbes,
  onProbeSingle,
  onResetHistory,
}: AdminHealthSectionProps) {
  const slowMs = Number(featureValues["health_slow_threshold_ms"] ?? 1200);
  const dbSlowMs = Number(featureValues["health_db_slow_threshold_ms"] ?? 600);
  const memWarnMb = Number(featureValues["health_memory_warn_mb"] ?? 512);
  const showPercentiles = featureValues["health_show_percentiles"] !== false;
  const showHttpCodes = featureValues["health_show_http_codes"] !== false;
  const showHeap = featureValues["health_show_heap_details"] !== false;

  const allServices: HealthService[] = health ? [...health.services, health.database] : [];

  const renderStatus = (service: HealthService) => {
    const threshold = service.key === "database" ? dbSlowMs : slowMs;
    if (!service.ok) {
      return {
        dot: "bg-red-500",
        label: service.configured === false ? "Non configurée" : "Hors ligne",
        text: "text-red-400",
        stroke: "#f87171",
      };
    }
    if (service.latency >= threshold) {
      return {
        dot: "bg-amber-400",
        label: "Lent",
        text: "text-amber-300",
        stroke: "#fbbf24",
      };
    }
    return {
      dot: "bg-emerald-400",
      label: "En ligne",
      text: "text-emerald-400",
      stroke: "#34d399",
    };
  };

  const memPct = health
    ? Math.min(100, Math.round((health.server.memoryMb / Math.max(128, memWarnMb)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Santé API, Base de données &amp; Serveur
          </h2>
          <p className="text-xs text-zinc-500">
            Sondes HTTP réelles depuis le serveur · dernière vérification{" "}
            {health ? formatDate(health.checkedAt, true) : "en attente"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isFounder ? (
            <button
              type="button"
              onClick={onResetHistory}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101016] px-3 text-xs font-medium text-zinc-300 hover:border-white/20 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Réinitialiser historique</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRunAllProbes}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Sonder tout</span>
          </button>
        </div>
      </div>

      {/* Cartes services */}
      {allServices.length > 0 ? (
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {allServices.map((service) => {
            const st = renderStatus(service);
            return (
              <article
                key={service.key}
                className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101016] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                    <div>
                      <h3 className="text-sm font-semibold text-white">{service.name}</h3>
                      <p className="text-[11px] text-zinc-500">
                        {service.category}
                        {showHttpCodes && service.status ? ` · HTTP ${service.status}` : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onProbeSingle(service.key)}
                    disabled={loading}
                    className="rounded-md border border-white/[0.09] px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-white/20 hover:text-white disabled:opacity-40"
                  >
                    Tester
                  </button>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <p className="font-mono text-2xl font-semibold tabular-nums text-white">
                    {service.ok ? service.latency : "—"}
                    <span className="ml-1 text-xs font-normal text-zinc-500">ms</span>
                  </p>
                  <span className={`font-mono text-xs font-medium ${st.text}`}>
                    {st.label} · {service.stats.uptime} %
                  </span>
                </div>

                <div className="mt-3">
                  <LatencySparkline values={service.history} stroke={st.stroke} />
                </div>

                {showPercentiles ? (
                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 font-mono text-[11px] tabular-nums text-zinc-500">
                    <span>min {service.stats.min}</span>
                    <span>P50 {service.stats.p50}</span>
                    <span>moy {service.stats.avg}</span>
                    <span>P95 {service.stats.p95}</span>
                    <span>max {service.stats.max}</span>
                  </div>
                ) : null}

                {service.error ? (
                  <p className="mt-2 truncate text-[11px] text-red-400">{service.error}</p>
                ) : null}
              </article>
            );
          })}
        </section>
      ) : (
        <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-10 text-center text-xs text-zinc-500">
          <WifiOff className="mx-auto mb-2 h-5 w-5 text-zinc-500" />
          Aucune mesure disponible. Cliquez sur « Sonder tout » pour lancer les diagnostics.
        </div>
      )}

      {/* Télémétrie serveur Node.js */}
      {health ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Server className="h-4 w-4 text-zinc-400" />
                <span>Processus Node.js</span>
              </h3>
              <span className="font-mono text-xs text-zinc-400">{health.server.node}</span>
            </div>

            <dl className="mt-4 divide-y divide-white/[0.06] text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-zinc-400">Temps de fonctionnement</dt>
                <dd className="font-mono tabular-nums text-zinc-200">
                  {formatUptime(health.server.uptimeSeconds)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-zinc-400">Plateforme</dt>
                <dd className="font-mono text-zinc-200">{health.server.platform}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-zinc-400">Seuil latence lente</dt>
                <dd className="font-mono tabular-nums text-zinc-200">
                  API {slowMs} ms · DB {dbSlowMs} ms
                </dd>
              </div>
            </dl>
          </div>

          {showHeap ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Cpu className="h-4 w-4 text-zinc-400" />
                  <span>Mémoire serveur</span>
                </h3>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    health.server.memoryMb >= memWarnMb ? "text-amber-300" : "text-emerald-400"
                  }`}
                >
                  {health.server.memoryMb} Mo / {memWarnMb} Mo seuil
                </span>
              </div>

              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full ${memPct > 85 ? "bg-amber-400" : "bg-primary"}`}
                  style={{ width: `${memPct}%` }}
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                  <p className="text-zinc-500">Heap utilisé</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {health.server.heapUsedMb} Mo
                  </p>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                  <p className="text-zinc-500">Heap alloué</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {health.server.heapTotalMb} Mo
                  </p>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                  <p className="text-zinc-500">Externe</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                    {health.server.externalMb} Mo
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="flex items-center gap-2 text-xs text-zinc-500">
        <Activity className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span>
          Vert sous {slowMs} ms, ambre au-delà, rouge en cas d&apos;erreur ou timeout. Base de
          données évaluée avec un seuil de {dbSlowMs} ms.
        </span>
        <Database className="ml-auto hidden h-3.5 w-3.5 shrink-0 text-zinc-600 sm:block" />
      </div>
    </div>
  );
}
