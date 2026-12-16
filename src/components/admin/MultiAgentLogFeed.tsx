import { memo, useDeferredValue, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Filter,
  Play,
  Search,
  Terminal,
} from "lucide-react";
import {
  CRISIS_PHASE_LABELS,
  CRISIS_SCENARIOS,
  CRISIS_SCENARIO_MAP,
  type CrisisScenarioId,
} from "@/lib/multi-agent-crises";
import type {
  InterAgentMessage,
  InterAgentMessageKind,
  MultiAgentDefinition,
} from "@/lib/multi-agent-registry";

const KIND_LABELS: Record<InterAgentMessageKind, string> = {
  handoff: "Transmission",
  debate: "Débat / Blocage",
  supervisor: "Arbitrage Superviseur",
  conclusion: "Conclusion",
  alert: "Alerte Sécurité",
  gateway: "Passerelle Bulle",
};

const PAGE_STEP = 30;

function formatClockDetailed(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--:--.---";
  const base = d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${base}.${ms}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} o`;
  return `${(bytes / 1024).toFixed(1)} Ko`;
}

interface LogCardProps {
  log: InterAgentMessage;
  fromDef?: MultiAgentDefinition | undefined;
  toDef?: MultiAgentDefinition | undefined;
  detailedMode: boolean;
  onSelectAgent: (agentId: string) => void;
}

const LogEntryCard = memo(function LogEntryCard({
  log,
  fromDef,
  toDef,
  detailedMode,
  onSelectAgent,
}: LogCardProps) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const showFull = detailedMode || localExpanded;

  const crisisTitle =
    log.crisisId && log.crisisId in CRISIS_SCENARIO_MAP
      ? CRISIS_SCENARIO_MAP[log.crisisId as CrisisScenarioId].shortLabel
      : null;

  const phaseLabel = log.crisisPhase ? CRISIS_PHASE_LABELS[log.crisisPhase] : null;

  const handleCopyPacket = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(
        JSON.stringify(
          {
            id: log.id,
            at: log.at,
            from: fromDef?.name ?? log.fromAgentId,
            to: toDef?.name ?? log.toAgentId,
            kind: log.kind,
            status: log.status,
            crisisId: log.crisisId ?? null,
            crisisPhase: log.crisisPhase ?? null,
            receivedInput: log.receivedInput ?? null,
            transmittedPayload: log.payload,
            chainOfThought: log.reasoning,
            autonomousActions: log.autonomousActions ?? [],
            structuredPacket: log.structuredPacket ?? {},
            telemetry: {
              modelUsed: log.modelUsed,
              source: log.source,
              latencyMs: log.latencyMs,
              queueWaitMs: log.queueWaitMs ?? 0,
              payloadBytes: log.payloadBytes ?? 0,
            },
          },
          null,
          2,
        ),
      )
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});
  };

  const packetEntries = log.structuredPacket ? Object.entries(log.structuredPacket) : [];

  return (
    <article className="py-3.5 text-xs">
      {/* Top Routing & Telemetry Line */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] tabular-nums text-zinc-500">
            [{formatClockDetailed(log.at)}]
          </span>
          <button
            type="button"
            onClick={() => onSelectAgent(log.fromAgentId)}
            className="font-semibold text-white hover:text-sky-300"
          >
            {fromDef?.shortName ?? log.fromAgentId}
          </button>
          <ArrowRight className="h-3 w-3 shrink-0 text-sky-400" />
          <button
            type="button"
            onClick={() => onSelectAgent(log.toAgentId)}
            className="font-semibold text-sky-300 hover:underline"
          >
            {toDef?.shortName ?? log.toAgentId}
          </button>
          <span className="text-zinc-700">·</span>
          <span className="font-medium text-zinc-300">{KIND_LABELS[log.kind]}</span>
          {crisisTitle ? (
            <>
              <span className="text-zinc-700">·</span>
              <span className="font-semibold text-rose-300">
                Crise : {crisisTitle}
                {phaseLabel ? ` (${phaseLabel})` : ""}
              </span>
            </>
          ) : null}
          {log.sandboxFiltered ? (
            <>
              <span className="text-zinc-700">·</span>
              <span className="font-medium text-emerald-400">Bulle vérifiée</span>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-500">
          <span className="text-zinc-400">{log.modelUsed}</span>
          <span>·</span>
          <span>{formatBytes(log.payloadBytes)}</span>
          {typeof log.queueWaitMs === "number" ? (
            <>
              <span>·</span>
              <span>file {log.queueWaitMs}ms</span>
            </>
          ) : null}
          <span>·</span>
          <span>{log.latencyMs}ms</span>
          <span>·</span>
          <span
            className={
              log.status === "blocked"
                ? "font-semibold text-red-400"
                : log.status === "resolved"
                  ? "font-semibold text-emerald-400"
                  : log.status === "waiting"
                    ? "font-semibold text-amber-300"
                    : "text-zinc-400"
            }
          >
            {log.status}
          </span>
          <button
            type="button"
            onClick={handleCopyPacket}
            aria-label="Copier le paquet JSON de cet échange"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? "Copié" : "JSON"}</span>
          </button>
        </div>
      </div>

      {/* Exact Transmitted Payload (Always Visible) */}
      <div className="mt-2 rounded-lg border border-white/[0.07] bg-[#0b0d14] px-3 py-2">
        <p className="text-[10px] font-semibold tracking-wide text-sky-400">
          Message transmis ({fromDef?.shortName ?? log.fromAgentId} ➔{" "}
          {toDef?.shortName ?? log.toAgentId})
        </p>
        <p className="mt-1 leading-relaxed text-zinc-100">{log.payload}</p>
      </div>

      {/* Ultra-Detailed Chain-of-Thought, Received Context, Autonomous Actions & Protocol Packet */}
      {showFull ? (
        <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-12">
          {/* Chain-of-Thought Reasoning */}
          <div className="rounded-lg border border-sky-500/20 bg-[#080c16] p-2.5 lg:col-span-7">
            <p className="text-[10px] font-semibold tracking-wide text-sky-300">
              Réflexion détaillée (Chain-of-Thought)
            </p>
            <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-zinc-300">
              {log.reasoning}
            </p>
            {log.receivedInput ? (
              <div className="mt-2 border-t border-white/[0.06] pt-2">
                <p className="text-[10px] font-semibold text-zinc-500">
                  Contexte / Entrée reçue avant raisonnement
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                  {log.receivedInput}
                </p>
              </div>
            ) : null}
          </div>

          {/* Autonomous Actions & Structured Wire Packet */}
          <div className="space-y-2 lg:col-span-5">
            {log.autonomousActions && log.autonomousActions.length > 0 ? (
              <div className="rounded-lg border border-emerald-500/20 bg-[#071311] p-2.5">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Actions autonomes exécutées par l&apos;IA</span>
                </p>
                <ul className="mt-1 space-y-1 text-[11px] text-zinc-200">
                  {log.autonomousActions.map((act, idx) => (
                    <li key={idx} className="leading-snug">
                      • {act}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {packetEntries.length > 0 ? (
              <div className="rounded-lg border border-white/[0.07] bg-[#0a0c12] p-2.5">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-zinc-400">
                  <Terminal className="h-3 w-3 text-zinc-500" />
                  <span>Paquet protocole inter-agents</span>
                </p>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px]">
                  {packetEntries.map(([k, v]) => (
                    <div key={k} className="min-w-0 truncate">
                      <dt className="inline text-zinc-500">{k}: </dt>
                      <dd className="inline text-zinc-200">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-1.5">
          <button
            type="button"
            onClick={() => setLocalExpanded(true)}
            className="text-[11px] font-medium text-sky-400 hover:text-sky-300"
          >
            Déplier la réflexion complète, le contexte reçu et les actions IA
          </button>
        </div>
      )}

      {!detailedMode && localExpanded ? (
        <div className="mt-1.5">
          <button
            type="button"
            onClick={() => setLocalExpanded(false)}
            className="text-[11px] font-medium text-zinc-500 hover:text-zinc-300"
          >
            Replier cet échange
          </button>
        </div>
      ) : null}
    </article>
  );
});

interface MultiAgentLogFeedProps {
  logs: InterAgentMessage[];
  agents: MultiAgentDefinition[];
  agentMap: Record<string, MultiAgentDefinition>;
  crisisFilter: string;
  onCrisisFilterChange: (value: string) => void;
  onSelectAgent: (agentId: string) => void;
  onLaunchFirstCrisis: () => void;
  disabledLaunch: boolean;
}

export const MultiAgentLogFeed = memo(function MultiAgentLogFeed({
  logs,
  agents,
  agentMap,
  crisisFilter,
  onCrisisFilterChange,
  onSelectAgent,
  onLaunchFirstCrisis,
  disabledLaunch,
}: MultiAgentLogFeedProps) {
  const [logAgentFilter, setLogAgentFilter] = useState<string>("all");
  const [logKindFilter, setLogKindFilter] = useState<"all" | InterAgentMessageKind>("all");
  const [logStatusFilter, setLogStatusFilter] = useState<"all" | InterAgentMessage["status"]>(
    "all",
  );
  const [logSearch, setLogSearch] = useState("");
  const [detailedMode, setDetailedMode] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const deferredSearch = useDeferredValue(logSearch);

  const filteredLogs = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return logs.filter((log) => {
      if (
        logAgentFilter !== "all" &&
        log.fromAgentId !== logAgentFilter &&
        log.toAgentId !== logAgentFilter
      ) {
        return false;
      }
      if (logKindFilter !== "all" && log.kind !== logKindFilter) return false;
      if (logStatusFilter !== "all" && log.status !== logStatusFilter) return false;
      if (crisisFilter !== "all") {
        if (crisisFilter === "only_crises" && !log.crisisId) return false;
        if (crisisFilter !== "only_crises" && log.crisisId !== crisisFilter) return false;
      }
      if (q) {
        const hay =
          `${log.title} ${log.payload} ${log.reasoning} ${log.receivedInput ?? ""} ${(log.autonomousActions ?? []).join(" ")} ${log.fromAgentId} ${log.toAgentId} ${log.modelUsed}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, logAgentFilter, logKindFilter, logStatusFilter, crisisFilter, deferredSearch]);

  const visibleLogs = useMemo(
    () => filteredLogs.slice(0, visibleLimit),
    [filteredLogs, visibleLimit],
  );

  const avgLatencyMs = useMemo(() => {
    if (filteredLogs.length === 0) return 0;
    const sum = filteredLogs.reduce((acc, l) => acc + l.latencyMs, 0);
    return Math.round(sum / filteredLogs.length);
  }, [filteredLogs]);

  return (
    <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
            <Activity className="h-4 w-4 text-sky-400" />
            <span>Flux Ultra-Détaillé des Transmissions &amp; Réflexions (Chain-of-Thought)</span>
            <span className="font-mono text-xs font-normal tabular-nums text-zinc-500">
              {filteredLogs.length} / {logs.length} · moy. {avgLatencyMs}ms
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Contenu exact transmis d&apos;agent à agent, contexte reçu, réflexion étape par étape,
            actions autonomes exécutées et paquet protocole.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Detailed / Compact Toggle */}
          <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.1] bg-[#0b0c12] p-0.5">
            <button
              type="button"
              onClick={() => setDetailedMode(true)}
              className={`h-7 whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                detailedMode ? "bg-sky-500/20 text-sky-200" : "text-zinc-400 hover:text-white"
              }`}
            >
              Ultra-détaillé
            </button>
            <button
              type="button"
              onClick={() => setDetailedMode(false)}
              className={`h-7 whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                !detailedMode ? "bg-white/[0.12] text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              Compact
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="search"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Rechercher contenu / réflexion…"
              className="h-8 w-48 rounded-lg border border-white/[0.1] bg-[#0b0c12] pl-8 pr-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Filter Selectors Row */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Filter className="h-3.5 w-3.5 text-zinc-500" />
        <select
          aria-label="Filtrer par agent"
          value={logAgentFilter}
          onChange={(e) => setLogAgentFilter(e.target.value)}
          className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0c12] px-2 text-xs text-zinc-200 focus:border-primary focus:outline-none"
        >
          <option value="all">Tous les agents</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.shortName}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrer par crise"
          value={crisisFilter}
          onChange={(e) => onCrisisFilterChange(e.target.value)}
          className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0c12] px-2 text-xs text-zinc-200 focus:border-primary focus:outline-none"
        >
          <option value="all">Toutes origines</option>
          <option value="only_crises">Simulations de crise uniquement</option>
          {CRISIS_SCENARIOS.map((c) => (
            <option key={c.id} value={c.id}>
              Crise · {c.shortLabel}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrer par type d'action"
          value={logKindFilter}
          onChange={(e) => setLogKindFilter(e.target.value as "all" | InterAgentMessageKind)}
          className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0c12] px-2 text-xs text-zinc-200 focus:border-primary focus:outline-none"
        >
          <option value="all">Tous les types</option>
          {(Object.keys(KIND_LABELS) as InterAgentMessageKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABELS[k]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrer par statut"
          value={logStatusFilter}
          onChange={(e) =>
            setLogStatusFilter(e.target.value as "all" | InterAgentMessage["status"])
          }
          className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0c12] px-2 text-xs text-zinc-200 focus:border-primary focus:outline-none"
        >
          <option value="all">Tous les statuts</option>
          <option value="delivered">Transmis</option>
          <option value="waiting">En attente</option>
          <option value="resolved">Résolu</option>
          <option value="blocked">Bloqué (Bulle)</option>
        </select>

        {crisisFilter !== "all" ||
        logAgentFilter !== "all" ||
        logKindFilter !== "all" ||
        logStatusFilter !== "all" ||
        logSearch.trim() !== "" ? (
          <button
            type="button"
            onClick={() => {
              onCrisisFilterChange("all");
              setLogAgentFilter("all");
              setLogKindFilter("all");
              setLogStatusFilter("all");
              setLogSearch("");
            }}
            className="h-8 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-sky-400 hover:bg-white/[0.05] hover:text-sky-300"
          >
            Réinitialiser filtres
          </button>
        ) : null}
      </div>

      {visibleLogs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <p className="text-xs font-medium text-zinc-300">
            Aucun échange inter-agents affiché pour ces filtres.
          </p>
          <p className="mt-1 max-w-md text-xs text-zinc-500">
            Lancez une simulation de crise ou « Démarrer tout » pour observer les agents résoudre
            l&apos;incident eux-mêmes avec le détail complet de leurs échanges et réflexions.
          </p>
          <button
            type="button"
            disabled={disabledLaunch}
            onClick={onLaunchFirstCrisis}
            className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Simuler une crise (Intrus BDD)</span>
          </button>
        </div>
      ) : (
        <div className="mt-3 max-h-[560px] divide-y divide-white/[0.06] overflow-y-auto pr-1">
          {visibleLogs.map((log) => (
            <LogEntryCard
              key={log.id}
              log={log}
              fromDef={agentMap[log.fromAgentId]}
              toDef={agentMap[log.toAgentId]}
              detailedMode={detailedMode}
              onSelectAgent={onSelectAgent}
            />
          ))}

          {filteredLogs.length > visibleLimit ? (
            <div className="pt-3 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
              >
                <span>
                  Afficher {Math.min(PAGE_STEP, filteredLogs.length - visibleLimit)} échanges
                  supplémentaires ({filteredLogs.length - visibleLimit} restants)
                </span>
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
});
