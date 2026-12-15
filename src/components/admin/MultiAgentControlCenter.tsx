import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Brain,
  Cpu,
  Filter,
  GitBranch,
  Grid,
  Loader2,
  Network,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Trash2,
  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AGENT_CLUSTER_LABELS,
  AGENT_STATUS_META,
  MULTI_AGENT_DEFINITIONS,
  MULTI_AGENT_EDGES,
  createInitialAgentState,
  type AgentClusterId,
  type AgentNodeRuntimeState,
  type InterAgentMessage,
  type InterAgentMessageKind,
  type MultiAgentSnapshot,
  type MultiAgentStreamEvent,
} from "@/lib/multi-agent-registry";
import { MultiAgentGraphCanvas, type ActiveFlowParticle } from "./MultiAgentGraphCanvas";

interface MultiAgentControlCenterProps {
  onNotify?: (message: string, type?: "success" | "error") => void;
}

const KIND_LABELS: Record<InterAgentMessageKind, string> = {
  handoff: "Transmission",
  debate: "Débat / Blocage",
  supervisor: "Arbitrage Superviseur",
  conclusion: "Conclusion",
  alert: "Alerte Sécurité",
  gateway: "Passerelle Bulle",
};

const KIND_COLORS: Record<InterAgentMessageKind, string> = {
  handoff: "#38bdf8",
  debate: "#f59e0b",
  supervisor: "#10b981",
  conclusion: "#a78bfa",
  alert: "#ef4444",
  gateway: "#38bdf8",
};

function createFallbackSnapshot(): MultiAgentSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    nvidiaConfigured: false,
    globalPaused: false,
    storage: "memory",
    rpm: {
      rpmUsed: 0,
      rpmLimit: 40,
      rpmRemaining: 40,
      queueDepth: 0,
      inFlight: 0,
      cacheHits: 0,
      cacheMisses: 0,
      cacheHitRatePct: 0,
      throttledCount: 0,
      nextSlotInMs: 0,
      globalPaused: false,
    },
    agents: MULTI_AGENT_DEFINITIONS,
    states: Object.fromEntries(
      MULTI_AGENT_DEFINITIONS.map((d) => [d.id, createInitialAgentState(d.id)]),
    ),
    edges: MULTI_AGENT_EDGES,
    logs: [],
    bubbleStats: {
      totalPublicQueries: 0,
      blockedInjections: 0,
      lastQueryAt: null,
    },
  };
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--:--";
  return d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function MultiAgentControlCenter({ onNotify }: MultiAgentControlCenterProps) {
  const [snapshot, setSnapshot] = useState<MultiAgentSnapshot>(createFallbackSnapshot);
  const [loading, setLoading] = useState(true);
  const [streamConnected, setStreamConnected] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("superviseur_blocages");
  const [clusterFilter, setClusterFilter] = useState<"all" | AgentClusterId>("all");
  const [viewMode, setViewMode] = useState<"graph" | "matrix">("graph");
  const [zoom, setZoom] = useState<number>(1);
  const [customTask, setCustomTask] = useState("");

  // Live Log Filters
  const [logAgentFilter, setLogAgentFilter] = useState<string>("all");
  const [logKindFilter, setLogKindFilter] = useState<"all" | InterAgentMessageKind>("all");
  const [logStatusFilter, setLogStatusFilter] = useState<"all" | InterAgentMessage["status"]>(
    "all",
  );
  const [logSearch, setLogSearch] = useState("");
  const [expandedReasoningId, setExpandedReasoningId] = useState<string | null>(null);

  // Active animated particles along graph edges
  const [activeFlows, setActiveFlows] = useState<ActiveFlowParticle[]>([]);
  const flowTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const pushAnimatedFlow = useCallback((msg: InterAgentMessage) => {
    const flowId = `${msg.id}_${Math.random().toString(36).slice(2, 6)}`;
    const flow: ActiveFlowParticle = {
      id: flowId,
      from: msg.fromAgentId,
      to: msg.toAgentId,
      color: KIND_COLORS[msg.kind] ?? "#38bdf8",
      label: msg.title,
      kind: msg.kind,
    };
    setActiveFlows((prev) => [flow, ...prev].slice(0, 8));
    const timer = setTimeout(() => {
      setActiveFlows((prev) => prev.filter((item) => item.id !== flowId));
      flowTimersRef.current.delete(flowId);
    }, 3400);
    flowTimersRef.current.set(flowId, timer);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/agents/state", { credentials: "include" });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; snapshot?: MultiAgentSnapshot };
      if (data.ok && data.snapshot) {
        setSnapshot(data.snapshot);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  // Real-time SSE connection for live agent status, RPM gauge & reasoning feed
  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const timers = flowTimersRef.current;
    const source = new EventSource("/api/admin/agents/stream", { withCredentials: true });

    source.onopen = () => {
      setStreamConnected(true);
    };

    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as MultiAgentStreamEvent;
        if (parsed.type === "snapshot") {
          setSnapshot(parsed.snapshot);
          setLoading(false);
        } else if (parsed.type === "state") {
          setSnapshot((prev) => ({
            ...prev,
            rpm: parsed.rpm,
            globalPaused: parsed.rpm.globalPaused,
            states: {
              ...prev.states,
              [parsed.agentId]: parsed.state,
            },
          }));
        } else if (parsed.type === "message") {
          setSnapshot((prev) => {
            const exists = prev.logs.some((l) => l.id === parsed.message.id);
            return {
              ...prev,
              rpm: parsed.rpm,
              logs: exists ? prev.logs : [parsed.message, ...prev.logs].slice(0, 180),
            };
          });
          pushAnimatedFlow(parsed.message);
        } else if (parsed.type === "rpm") {
          setSnapshot((prev) => ({
            ...prev,
            rpm: parsed.rpm,
            globalPaused: parsed.globalPaused,
          }));
        }
      } catch {
        /* Ignore malformed heartbeat */
      }
    };

    source.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      source.close();
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, [pushAnimatedFlow]);

  const runGlobalControl = async (
    action: "start_all" | "pause_all" | "resume_all" | "purge_queue" | "run_scenario",
    scenarioId?: "veille_to_gateway" | "supervisor_debate" | "security_bubble_audit",
  ) => {
    setBusyAction(scenarioId ?? action);
    try {
      const res = await fetch("/api/admin/agents/control", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, scenarioId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        purged?: number;
        scheduled?: number;
        stepsRun?: number;
        snapshot?: MultiAgentSnapshot;
      };
      if (!res.ok || !data.ok) {
        onNotify?.(data.error ?? "Action impossible sur l'orchestrateur.", "error");
        return;
      }
      if (data.snapshot) setSnapshot(data.snapshot);
      if (action === "start_all") {
        onNotify?.(
          `Cycle multi-agents lancé (${data.scheduled ?? 0} agents planifiés sous 40 RPM).`,
        );
      } else if (action === "pause_all") {
        onNotify?.("Pause globale activée sur l'ensemble du réseau.");
      } else if (action === "resume_all") {
        onNotify?.("Orchestrateur réactivé.");
      } else if (action === "purge_queue") {
        onNotify?.(`File d'attente purgée (${data.purged ?? 0} tâche(s) annulée(s)).`);
      } else if (action === "run_scenario") {
        onNotify?.(`Scénario collaboratif exécuté (${data.stepsRun ?? 0} étapes).`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const runNodeAction = async (
    agentId: string,
    action: "trigger" | "pause" | "resume" | "debate",
  ) => {
    setBusyAction(`${agentId}:${action}`);
    try {
      const res = await fetch("/api/admin/agents/node", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          action,
          customTask: action === "trigger" || action === "debate" ? customTask.trim() : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: InterAgentMessage;
        snapshot?: MultiAgentSnapshot;
      };
      if (!res.ok || !data.ok) {
        onNotify?.(data.error ?? "Action refusée sur cet agent.", "error");
        return;
      }
      if (data.snapshot) setSnapshot(data.snapshot);
      if (data.message) pushAnimatedFlow(data.message);
      if (action === "trigger" || action === "debate") setCustomTask("");
      onNotify?.(
        action === "pause"
          ? "Agent mis en pause."
          : action === "resume"
            ? "Agent réactivé."
            : action === "debate"
              ? "Débat Superviseur exécuté et consensus enregistré."
              : "Tâche agent exécutée.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const agentMap = useMemo(
    () => Object.fromEntries(snapshot.agents.map((a) => [a.id, a])),
    [snapshot.agents],
  );

  const selectedAgent = agentMap[selectedAgentId] ?? snapshot.agents[0]!;
  const selectedState: AgentNodeRuntimeState =
    snapshot.states[selectedAgent.id] ?? createInitialAgentState(selectedAgent.id);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return snapshot.logs.filter((log) => {
      if (
        logAgentFilter !== "all" &&
        log.fromAgentId !== logAgentFilter &&
        log.toAgentId !== logAgentFilter
      ) {
        return false;
      }
      if (logKindFilter !== "all" && log.kind !== logKindFilter) return false;
      if (logStatusFilter !== "all" && log.status !== logStatusFilter) return false;
      if (q) {
        const hay =
          `${log.title} ${log.payload} ${log.reasoning} ${log.fromAgentId} ${log.toAgentId} ${log.modelUsed}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.logs, logAgentFilter, logKindFilter, logStatusFilter, logSearch]);

  const rpmRatioPct = Math.min(
    100,
    Math.round((snapshot.rpm.rpmUsed / Math.max(1, snapshot.rpm.rpmLimit)) * 100),
  );

  const statusCounts = useMemo(() => {
    let active = 0;
    let waiting = 0;
    let paused = 0;
    let error = 0;
    for (const st of Object.values(snapshot.states)) {
      if (st.status === "active" || st.status === "transmitting") active += 1;
      else if (st.status === "waiting") waiting += 1;
      else if (st.status === "paused") paused += 1;
      else if (st.status === "error") error += 1;
    }
    return { active, waiting, paused, error };
  }, [snapshot.states]);

  return (
    <div className="space-y-5">
      {/* Header & Global Controls */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <span
                  className={`h-2 w-2 rounded-full ${streamConnected ? "bg-emerald-400" : "bg-amber-400"}`}
                />
                {streamConnected ? "Flux temps réel SSE actif" : "Synchronisation HTTP"}
              </span>
              <span className="text-zinc-700">·</span>
              <span>
                NVIDIA NIM :{" "}
                <strong
                  className={snapshot.nvidiaConfigured ? "text-emerald-300" : "text-amber-300"}
                >
                  {snapshot.nvidiaConfigured
                    ? "Connecté"
                    : "Clé serveur absente (télémétrie locale)"}
                </strong>
              </span>
              <span className="text-zinc-700">·</span>
              <span>
                Bulle IA :{" "}
                <strong className="text-sky-300">
                  Lecture seule · {snapshot.bubbleStats.blockedInjections} injection(s) bloquée(s)
                </strong>
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              Centre de Contrôle &amp; Orchestrateur Multi-Agents ({snapshot.agents.length} agents)
            </h2>
            <p className="text-xs text-zinc-400">
              Supervision en direct de l&apos;écosystème autonome Nocturia, routage inter-agents,
              arbitrage Superviseur et garde-fou strict 40 RPM.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 xl:flex-nowrap">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runGlobalControl("start_all")}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-black transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              {busyAction === "start_all" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Démarrer tout</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runGlobalControl(snapshot.globalPaused ? "resume_all" : "pause_all")
              }
              className={
                snapshot.globalPaused
                  ? "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-400 px-3 text-xs font-semibold text-black hover:bg-amber-300 disabled:opacity-50"
                  : "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-50"
              }
            >
              {snapshot.globalPaused ? (
                <Play className="h-3.5 w-3.5" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
              <span>{snapshot.globalPaused ? "Reprendre" : "Pause globale"}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runGlobalControl("purge_queue")}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Purger la file</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchSnapshot()}
              aria-label="Rafraîchir l'état multi-agents"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-[#0b0b10] text-zinc-400 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Strict 40 RPM Live Telemetry Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-white/[0.07] bg-[#0b0c12] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-400">Quota global NVIDIA NIM</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  rpmRatioPct >= 85
                    ? "text-red-400"
                    : rpmRatioPct >= 60
                      ? "text-amber-300"
                      : "text-emerald-400"
                }`}
              >
                {snapshot.rpm.rpmUsed} / {snapshot.rpm.rpmLimit} RPM
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full transition-all duration-300 ${
                  rpmRatioPct >= 85
                    ? "bg-red-500"
                    : rpmRatioPct >= 60
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
                style={{ width: `${rpmRatioPct}%` }}
              />
            </div>
            <p className="mt-1.5 truncate font-mono text-[11px] tabular-nums text-zinc-500">
              Reste {snapshot.rpm.rpmRemaining} · File {snapshot.rpm.queueDepth} · Actif{" "}
              {snapshot.rpm.inFlight}
            </p>
          </div>

          <div className="rounded-lg border border-white/[0.07] bg-[#0b0c12] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-400">Efficacité Cache TTL</span>
              <span className="font-mono font-bold tabular-nums text-sky-300">
                {snapshot.rpm.cacheHitRatePct}%
              </span>
            </div>
            <p className="mt-2 truncate font-mono text-[11px] tabular-nums text-zinc-400">
              Hits {snapshot.rpm.cacheHits} · Miss {snapshot.rpm.cacheMisses}
            </p>
            <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-zinc-500">
              Régulations 40 RPM : {snapshot.rpm.throttledCount}
            </p>
          </div>

          <div className="rounded-lg border border-white/[0.07] bg-[#0b0c12] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-400">Activité réseau</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {snapshot.agents.length} nœuds
              </span>
            </div>
            <p className="mt-2 truncate font-mono text-[11px] tabular-nums text-zinc-400">
              Actifs {statusCounts.active} · Attente {statusCounts.waiting} · Pause{" "}
              {statusCounts.paused}
            </p>
            <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-zinc-500">
              Échanges {snapshot.logs.length} · Erreurs {statusCounts.error}
            </p>
          </div>

          <div className="rounded-lg border border-white/[0.07] bg-[#0b0c12] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-400">Cloisonnement Bulle IA</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Sandbox ON
              </span>
            </div>
            <p className="mt-2 font-mono text-[11px] tabular-nums text-zinc-400">
              Requêtes publiques : {snapshot.bubbleStats.totalPublicQueries}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-zinc-500">
              Injections bloquées : {snapshot.bubbleStats.blockedInjections}
            </p>
          </div>
        </div>

        {/* Collaborative Scenarios Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              Scénarios collaboratifs
            </span>
            <button
              type="button"
              disabled={busyAction !== null || snapshot.globalPaused}
              onClick={() => void runGlobalControl("run_scenario", "veille_to_gateway")}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
            >
              {busyAction === "veille_to_gateway" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Veille → Recommandation → Passerelle</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null || snapshot.globalPaused}
              onClick={() => void runGlobalControl("run_scenario", "supervisor_debate")}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
            >
              {busyAction === "supervisor_debate" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Brain className="h-3.5 w-3.5" />
              )}
              <span>Débat Superviseur (Blocage Flux)</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null || snapshot.globalPaused}
              onClick={() => void runGlobalControl("run_scenario", "security_bubble_audit")}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 text-xs font-medium text-red-200 hover:bg-red-500/20 disabled:opacity-50"
            >
              {busyAction === "security_bubble_audit" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              <span>Audit Sécurité &amp; Bulle</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ${
                viewMode === "graph"
                  ? "bg-white/[0.12] text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>Graphe nodal</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ${
                viewMode === "matrix"
                  ? "bg-white/[0.12] text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              <span>Annuaire 22 agents</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Interactive Nodal Graph + Node Inspector */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          {/* Cluster Filter & Zoom Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setClusterFilter("all")}
                className={`h-7 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors ${
                  clusterFilter === "all"
                    ? "bg-primary text-primary-foreground"
                    : "border border-white/[0.08] bg-[#101016] text-zinc-400 hover:text-white"
                }`}
              >
                Tous ({snapshot.agents.length})
              </button>
              {(
                [
                  ["veille_contenu", "Veille & Contenu"],
                  ["experience_reco", "Reco & Commu"],
                  ["securite_mod", "Sécurité"],
                  ["infra_flux", "Flux & API"],
                  ["supervision_bulle", "Supervision"],
                ] as const
              ).map(([clusterId, shortLabel]) => (
                <button
                  key={clusterId}
                  type="button"
                  onClick={() => setClusterFilter(clusterId)}
                  className={`h-7 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors ${
                    clusterFilter === clusterId
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/[0.08] bg-[#101016] text-zinc-400 hover:text-white"
                  }`}
                >
                  {shortLabel}
                </button>
              ))}
            </div>

            {viewMode === "graph" ? (
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#101016] p-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
                  aria-label="Dézoomer le graphe"
                  className="grid h-6 w-6 place-items-center rounded text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[11px] tabular-nums text-zinc-300">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
                  aria-label="Zoomer le graphe"
                  className="grid h-6 w-6 place-items-center rounded text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {viewMode === "graph" ? (
            <MultiAgentGraphCanvas
              agents={snapshot.agents}
              states={snapshot.states}
              edges={snapshot.edges}
              selectedAgentId={selectedAgent.id}
              clusterFilter={clusterFilter}
              activeFlows={activeFlows}
              zoom={zoom}
              onSelectAgent={setSelectedAgentId}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101016]">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    <th className="px-3.5 py-2.5">Agent</th>
                    <th className="px-3 py-2.5">Modèle NVIDIA NIM</th>
                    <th className="px-3 py-2.5">Statut</th>
                    <th className="px-3 py-2.5 text-right">Cycles</th>
                    <th className="px-3 py-2.5 text-right">Latence</th>
                    <th className="px-3.5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {snapshot.agents
                    .filter((a) => clusterFilter === "all" || a.cluster === clusterFilter)
                    .map((agent) => {
                      const st = snapshot.states[agent.id] ?? createInitialAgentState(agent.id);
                      const statusMeta = AGENT_STATUS_META[st.status];
                      const activeRow = agent.id === selectedAgent.id;
                      return (
                        <tr
                          key={agent.id}
                          onClick={() => setSelectedAgentId(agent.id)}
                          className={`cursor-pointer transition-colors ${
                            activeRow ? "bg-white/[0.07]" : "hover:bg-white/[0.03]"
                          }`}
                        >
                          <td className="px-3.5 py-2.5">
                            <p className="font-semibold text-white">{agent.name}</p>
                            <p className="text-[11px] text-zinc-500">
                              {AGENT_CLUSTER_LABELS[agent.cluster]}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-300">
                            {agent.nvidiaModel}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${statusMeta.textClass}`}
                            >
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                            {st.runsCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-400">
                            {st.lastLatencyMs != null ? `${st.lastLatencyMs} ms` : "—"}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busyAction !== null || st.paused || snapshot.globalPaused}
                              onClick={(e) => {
                                e.stopPropagation();
                                void runNodeAction(agent.id, "trigger");
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1] disabled:opacity-40"
                            >
                              <Zap className="h-3 w-3" />
                              <span>Lancer</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Node Inspector */}
        <aside className="flex flex-col rounded-xl border border-white/[0.08] bg-[#101016] p-4 xl:col-span-4">
          <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-500">
                {AGENT_CLUSTER_LABELS[selectedAgent.cluster]}
              </p>
              <h3 className="mt-0.5 text-sm font-bold text-white">{selectedAgent.name}</h3>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${AGENT_STATUS_META[selectedState.status].textClass}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${AGENT_STATUS_META[selectedState.status].dotClass}`}
              />
              {AGENT_STATUS_META[selectedState.status].label}
            </span>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-zinc-300">{selectedAgent.role}</p>

          {/* Assigned NVIDIA NIM Model */}
          <div className="mt-3 rounded-lg border border-white/[0.07] bg-[#0b0c12] p-3">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-400">
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                Modèle NVIDIA NIM
              </span>
              <span className="font-mono uppercase text-emerald-400">
                {selectedAgent.modelTier}
              </span>
            </div>
            <p className="mt-1 break-all font-mono text-xs font-semibold text-white">
              {selectedState.lastModelUsed ?? selectedAgent.nvidiaModel}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">{selectedAgent.nvidiaModelLabel}</p>
          </div>

          {/* Live Node Metrics */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-white/[0.06] bg-[#0b0c12] py-2">
              <p className="font-mono text-sm font-bold tabular-nums text-white">
                {selectedState.runsCount}
              </p>
              <p className="text-[10px] text-zinc-500">Exécutions</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#0b0c12] py-2">
              <p className="font-mono text-sm font-bold tabular-nums text-sky-300">
                {selectedState.messagesSent} / {selectedState.messagesReceived}
              </p>
              <p className="text-[10px] text-zinc-500">Envoyés / Reçus</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#0b0c12] py-2">
              <p className="font-mono text-sm font-bold tabular-nums text-emerald-400">
                {selectedState.lastLatencyMs != null ? `${selectedState.lastLatencyMs}ms` : "—"}
              </p>
              <p className="text-[10px] text-zinc-500">Latence</p>
            </div>
          </div>

          {/* Node Controls */}
          <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-3">
            <label
              htmlFor="agent-custom-task"
              className="block text-[11px] font-medium text-zinc-400"
            >
              Tâche ciblée optionnelle (Admin)
            </label>
            <input
              id="agent-custom-task"
              type="text"
              value={customTask}
              onChange={(e) => setCustomTask(e.target.value)}
              placeholder={`Ex. Vérifier les sorties pour ${selectedAgent.shortName}…`}
              className="h-8 w-full rounded-lg border border-white/[0.1] bg-[#0b0c12] px-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-primary focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busyAction !== null || selectedState.paused || snapshot.globalPaused}
                onClick={() => void runNodeAction(selectedAgent.id, "trigger")}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
              >
                {busyAction === `${selectedAgent.id}:trigger` ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Zap className="h-3.5 w-3.5" />
                )}
                <span>Exécuter</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runNodeAction(selectedAgent.id, selectedState.paused ? "resume" : "pause")
                }
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-40"
              >
                {selectedState.paused ? (
                  <Play className="h-3.5 w-3.5" />
                ) : (
                  <Pause className="h-3.5 w-3.5" />
                )}
                <span>{selectedState.paused ? "Réactiver" : "Mettre en pause"}</span>
              </button>
            </div>

            {!selectedAgent.isSupervisor ? (
              <button
                type="button"
                disabled={busyAction !== null || selectedState.paused || snapshot.globalPaused}
                onClick={() => void runNodeAction(selectedAgent.id, "debate")}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
              >
                {busyAction === `${selectedAgent.id}:debate` ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Brain className="h-3.5 w-3.5" />
                )}
                <span>Simuler blocage → Co-réflexion Superviseur</span>
              </button>
            ) : null}
          </div>

          {/* Triggers & Collaborators */}
          <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-3 text-xs">
            <div>
              <p className="text-[11px] font-medium text-zinc-500">Déclencheurs</p>
              <p className="mt-1 text-zinc-300">{selectedAgent.triggers.join(" · ")}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-zinc-500">Collaborateurs directs</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {selectedAgent.collaboratesWith.map((peerId) => {
                  const peer = agentMap[peerId];
                  if (!peer) return null;
                  return (
                    <button
                      key={peerId}
                      type="button"
                      onClick={() => setSelectedAgentId(peerId)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] text-zinc-300 hover:border-sky-400/40 hover:text-white"
                    >
                      <GitBranch className="h-3 w-3 text-sky-400" />
                      {peer.shortName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Latest Conclusion & Reasoning */}
          <div className="mt-3 flex-1 rounded-lg border border-white/[0.07] bg-[#0b0c12] p-3">
            <p className="text-[11px] font-semibold text-zinc-400">
              Dernière conclusion &amp; réflexion
            </p>
            {selectedState.lastConclusion ? (
              <div className="mt-1.5 space-y-2 text-xs">
                <p className="text-zinc-100">{selectedState.lastConclusion}</p>
                {selectedState.lastReasoning ? (
                  <p className="border-l-2 border-sky-500/50 pl-2.5 text-[11px] leading-relaxed text-zinc-400">
                    {selectedState.lastReasoning}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Aucune exécution enregistrée pour cet agent sur cette session. Cliquez sur «
                Exécuter » ou « Démarrer tout ».
              </p>
            )}
          </div>
        </aside>
      </div>

      {/* Live Inter-Agent Logs & Chain-of-Thought Feed */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-4 sm:p-5">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Activity className="h-4 w-4 text-sky-400" />
              <span>Flux de Logs &amp; Réflexions en Direct (Chain-of-Thought)</span>
              <span className="font-mono text-xs font-normal tabular-nums text-zinc-500">
                {filteredLogs.length} / {snapshot.logs.length}
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Traçabilité complète des échanges structurés entre agents et arbitrages du
              Superviseur.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filtrer les échanges…"
                className="h-8 w-44 rounded-lg border border-white/[0.1] bg-[#0b0c12] pl-8 pr-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-primary focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-zinc-500" />
              <select
                aria-label="Filtrer par agent"
                value={logAgentFilter}
                onChange={(e) => setLogAgentFilter(e.target.value)}
                className="h-8 rounded-lg border border-white/[0.1] bg-[#0b0c12] px-2 text-xs text-zinc-200 focus:border-primary focus:outline-none"
              >
                <option value="all">Tous les agents</option>
                {snapshot.agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.shortName}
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
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <p className="text-xs font-medium text-zinc-300">
              Aucun échange inter-agents affiché pour ces filtres.
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              Lancez « Démarrer tout » ou un scénario collaboratif pour observer en temps réel les
              flux animés et le cheminement de réflexion des 22 agents.
            </p>
            <button
              type="button"
              disabled={busyAction !== null || snapshot.globalPaused}
              onClick={() => void runGlobalControl("run_scenario", "veille_to_gateway")}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Lancer le premier cycle collaboratif</span>
            </button>
          </div>
        ) : (
          <div className="mt-3 max-h-[420px] divide-y divide-white/[0.06] overflow-y-auto pr-1">
            {filteredLogs.map((log) => {
              const fromDef = agentMap[log.fromAgentId];
              const toDef = agentMap[log.toAgentId];
              const expanded = expandedReasoningId === log.id;
              return (
                <article key={log.id} className="py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                        [{formatClock(log.at)}]
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedAgentId(log.fromAgentId)}
                        className="font-semibold text-white hover:text-sky-300"
                      >
                        {fromDef?.shortName ?? log.fromAgentId}
                      </button>
                      <ArrowRight className="h-3 w-3 text-sky-400" />
                      <button
                        type="button"
                        onClick={() => setSelectedAgentId(log.toAgentId)}
                        className="font-semibold text-sky-300 hover:underline"
                      >
                        {toDef?.shortName ?? log.toAgentId}
                      </button>
                      <span className="text-zinc-600">·</span>
                      <span className="font-medium text-zinc-300">{KIND_LABELS[log.kind]}</span>
                      {log.sandboxFiltered ? (
                        <>
                          <span className="text-zinc-600">·</span>
                          <span className="font-medium text-emerald-400">Bulle vérifiée</span>
                        </>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-500">
                      <span>{log.modelUsed}</span>
                      <span>·</span>
                      <span>{log.latencyMs} ms</span>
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
                    </div>
                  </div>

                  <p className="mt-1.5 text-zinc-200">{log.payload}</p>

                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => setExpandedReasoningId(expanded ? null : log.id)}
                      className="text-[11px] font-medium text-sky-400 hover:text-sky-300"
                    >
                      {expanded
                        ? "Masquer le cheminement de réflexion"
                        : "Voir le cheminement de réflexion (Chain-of-Thought)"}
                    </button>
                    {expanded ? (
                      <div className="mt-1.5 rounded-lg border border-sky-500/20 bg-[#080c16] p-2.5 text-[11px] leading-relaxed text-zinc-300">
                        <span className="font-semibold text-sky-300">Raisonnement : </span>
                        {log.reasoning}
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
