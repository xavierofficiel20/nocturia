import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  EyeOff,
  Flame,
  GitBranch,
  Globe,
  Grid,
  Layers,
  Loader2,
  Network,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  CRISIS_PHASE_LABELS,
  CRISIS_SCENARIOS,
  type CrisisScenarioId,
} from "@/lib/multi-agent-crises";
import {
  AGENT_CLUSTER_LABELS,
  AGENT_STATUS_META,
  MULTI_AGENT_DEFINITIONS,
  MULTI_AGENT_EDGES,
  createInitialAgentState,
  type ActiveCrisisRun,
  type AgentClusterId,
  type AgentNodeRuntimeState,
  type InterAgentMessage,
  type InterAgentMessageKind,
  type MultiAgentSnapshot,
  type MultiAgentStreamEvent,
  type RpmTelemetry,
} from "@/lib/multi-agent-registry";
import { MultiAgentGraphCanvas, type ActiveFlowParticle } from "./MultiAgentGraphCanvas";
import { MultiAgentLogFeed } from "./MultiAgentLogFeed";

interface MultiAgentControlCenterProps {
  onNotify?: (message: string, type?: "success" | "error") => void;
}

const KIND_COLORS: Record<InterAgentMessageKind, string> = {
  handoff: "#38bdf8",
  debate: "#f59e0b",
  supervisor: "#10b981",
  conclusion: "#a78bfa",
  alert: "#f43f5e",
  gateway: "#38bdf8",
};

const CRISIS_ICONS: Record<CrisisScenarioId, typeof ShieldAlert> = {
  db_intrusion: Database,
  security_breach: ShieldAlert,
  ddos_api_surge: Flame,
  stream_outage: Video,
  vpn_ban_evasion: ShieldCheck,
  catalog_corruption: Layers,
  spoiler_leak: EyeOff,
  seo_deindexation: Globe,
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
    activeCrisis: null,
    bubbleStats: {
      totalPublicQueries: 0,
      blockedInjections: 0,
      lastQueryAt: null,
    },
  };
}

interface PendingSseBatch {
  snapshot?: Partial<MultiAgentSnapshot>;
  states: Record<string, AgentNodeRuntimeState>;
  messages: InterAgentMessage[];
  rpm?: RpmTelemetry;
  globalPaused?: boolean;
  crisis?: ActiveCrisisRun;
}

function mergeSnapshot(
  prev: MultiAgentSnapshot,
  incoming?: Partial<MultiAgentSnapshot> | null,
): MultiAgentSnapshot {
  if (!incoming) return prev;
  return {
    ...prev,
    ...incoming,
    agents:
      Array.isArray(incoming.agents) && incoming.agents.length > 0 ? incoming.agents : prev.agents,
    edges: Array.isArray(incoming.edges) && incoming.edges.length > 0 ? incoming.edges : prev.edges,
    states: incoming.states ? { ...prev.states, ...incoming.states } : prev.states,
    logs: Array.isArray(incoming.logs) ? incoming.logs : prev.logs,
    rpm: incoming.rpm ? { ...prev.rpm, ...incoming.rpm } : prev.rpm,
    bubbleStats: incoming.bubbleStats
      ? { ...prev.bubbleStats, ...incoming.bubbleStats }
      : prev.bubbleStats,
    activeCrisis: incoming.activeCrisis !== undefined ? incoming.activeCrisis : prev.activeCrisis,
  };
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
  const [crisisLogFilter, setCrisisLogFilter] = useState<string>("all");

  // Active animated particles along graph edges
  const [activeFlows, setActiveFlows] = useState<ActiveFlowParticle[]>([]);
  const flowTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // 60ms coalescing buffer for SSE bursts (prevents render storms during parallel waves)
  const pendingBatchRef = useRef<PendingSseBatch>({ states: {}, messages: [] });
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushAnimatedFlows = useCallback((msgs: InterAgentMessage[]) => {
    if (msgs.length === 0) return;
    const newFlows: ActiveFlowParticle[] = msgs.slice(0, 6).map((msg) => ({
      id: `${msg.id}_${Math.random().toString(36).slice(2, 6)}`,
      from: msg.fromAgentId,
      to: msg.toAgentId,
      color: KIND_COLORS[msg.kind] ?? "#38bdf8",
      label: msg.title,
      kind: msg.kind,
    }));

    setActiveFlows((prev) => [...newFlows, ...prev].slice(0, 10));

    for (const flow of newFlows) {
      const timer = setTimeout(() => {
        setActiveFlows((prev) => prev.filter((item) => item.id !== flow.id));
        flowTimersRef.current.delete(flow.id);
      }, 3000);
      flowTimersRef.current.set(flow.id, timer);
    }
  }, []);

  const flushPendingSseBatch = useCallback(() => {
    flushTimerRef.current = null;
    const batch = pendingBatchRef.current;
    const hasStates = Object.keys(batch.states).length > 0;
    const hasMessages = batch.messages.length > 0;
    if (!batch.snapshot && !hasStates && !hasMessages && !batch.rpm && !batch.crisis) {
      return;
    }

    const committed = batch;
    pendingBatchRef.current = { states: {}, messages: [] };

    if (committed.snapshot) {
      setSnapshot((prev) => mergeSnapshot(prev, committed.snapshot));
      setLoading(false);
    } else {
      setSnapshot((prev) => {
        let nextLogs = prev.logs;
        if (committed.messages.length > 0) {
          const existingIds = new Set(prev.logs.map((l) => l.id));
          const uniqueIncoming = committed.messages.filter((m) => !existingIds.has(m.id));
          if (uniqueIncoming.length > 0) {
            nextLogs = [...uniqueIncoming.reverse(), ...prev.logs].slice(0, 220);
          }
        }
        return {
          ...prev,
          rpm: committed.rpm ?? prev.rpm,
          globalPaused:
            typeof committed.globalPaused === "boolean"
              ? committed.globalPaused
              : (committed.rpm?.globalPaused ?? prev.globalPaused),
          states: hasStates ? { ...prev.states, ...committed.states } : prev.states,
          logs: nextLogs,
          activeCrisis: committed.crisis ?? prev.activeCrisis,
        };
      });
    }

    if (committed.messages.length > 0) {
      pushAnimatedFlows(committed.messages);
    }
  }, [pushAnimatedFlows]);

  const scheduleSseFlush = useCallback(() => {
    if (flushTimerRef.current !== null) return;
    flushTimerRef.current = setTimeout(flushPendingSseBatch, 55);
  }, [flushPendingSseBatch]);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/agents/state", { credentials: "include" });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; snapshot?: MultiAgentSnapshot };
      if (data.ok && data.snapshot) {
        setSnapshot((prev) => mergeSnapshot(prev, data.snapshot));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  // Real-time SSE connection with 55ms batch coalescing for buttery 60fps updates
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
        const batch = pendingBatchRef.current;
        if (parsed.type === "snapshot") {
          batch.snapshot = parsed.snapshot;
        } else if (parsed.type === "state") {
          batch.states[parsed.agentId] = parsed.state;
          batch.rpm = parsed.rpm;
          batch.globalPaused = parsed.rpm.globalPaused;
        } else if (parsed.type === "message") {
          batch.messages.push(parsed.message);
          batch.rpm = parsed.rpm;
        } else if (parsed.type === "rpm") {
          batch.rpm = parsed.rpm;
          batch.globalPaused = parsed.globalPaused;
        } else if (parsed.type === "crisis") {
          batch.crisis = parsed.crisis;
          batch.rpm = parsed.rpm;
        } else {
          return;
        }
        scheduleSseFlush();
      } catch {
        /* Ignore malformed heartbeat */
      }
    };

    source.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      source.close();
      if (flushTimerRef.current !== null) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, [scheduleSseFlush]);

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
      if (data.snapshot) setSnapshot((prev) => mergeSnapshot(prev, data.snapshot));
      if (action === "start_all") {
        onNotify?.(
          `Vagues parallèles lancées (${data.scheduled ?? 0} agents planifiés sous 40 RPM).`,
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

  const runCrisis = useCallback(
    async (crisisId: CrisisScenarioId) => {
      setBusyAction(`crisis:${crisisId}`);
      try {
        const res = await fetch("/api/admin/agents/control", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "run_crisis", crisisId }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          crisisRun?: ActiveCrisisRun;
          snapshot?: MultiAgentSnapshot;
        };
        if (!res.ok || !data.ok) {
          onNotify?.(data.error ?? "Impossible de lancer la simulation de crise.", "error");
          return;
        }
        if (data.snapshot) {
          setSnapshot((prev) => mergeSnapshot(prev, data.snapshot));
        } else if (data.crisisRun) {
          setSnapshot((prev) => ({ ...prev, activeCrisis: data.crisisRun ?? null }));
        }
        onNotify?.(
          `Simulation lancée : ${data.crisisRun?.title ?? crisisId} — Les agents IA résolvent l'incident en autonomie.`,
        );
      } finally {
        setBusyAction(null);
      }
    },
    [onNotify],
  );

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
      if (data.snapshot) setSnapshot((prev) => mergeSnapshot(prev, data.snapshot));
      if (data.message) pushAnimatedFlows([data.message]);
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

  const crisisAgentIdSet = useMemo(() => {
    if (!snapshot.activeCrisis || snapshot.activeCrisis.status !== "running") return undefined;
    return new Set(snapshot.activeCrisis.involvedAgentIds);
  }, [snapshot.activeCrisis]);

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

  const handleLaunchFirstCrisis = useCallback(() => {
    void runCrisis("db_intrusion");
  }, [runCrisis]);

  const activeCrisis = snapshot.activeCrisis;
  const crisisProgressPct = activeCrisis
    ? Math.min(
        100,
        Math.round((activeCrisis.stepsCompleted / Math.max(1, activeCrisis.totalSteps)) * 100),
      )
    : 0;

  return (
    <div className="space-y-4">
      {/* Header & Global Controls */}
      <section className="rounded-xl border border-white/[0.08] bg-[#101016] p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <span
                  className={`h-2 w-2 rounded-full ${streamConnected ? "bg-emerald-400" : "bg-amber-400"}`}
                />
                {streamConnected ? "Flux SSE coalescé actif" : "Synchronisation HTTP"}
              </span>
              <span className="text-zinc-700">·</span>
              <span>
                NVIDIA NIM :{" "}
                <strong
                  className={snapshot.nvidiaConfigured ? "text-emerald-300" : "text-amber-300"}
                >
                  {snapshot.nvidiaConfigured ? "Connecté" : "Mode télémétrie autonome"}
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
              Vagues parallèles optimisées, simulation de crises à résolution 100% autonome par les
              IA et journal complet des transmissions sous 40 RPM.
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
            <p className="mt-2 truncate font-mono text-[11px] tabular-nums text-zinc-400">
              Requêtes publiques : {snapshot.bubbleStats.totalPublicQueries}
            </p>
            <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-zinc-500">
              Injections bloquées : {snapshot.bubbleStats.blockedInjections}
            </p>
          </div>
        </div>

        {/* Collaborative Routines & View Switch */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-500">Routines collaboratives</span>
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
              <span>Veille → Reco → Passerelle</span>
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
              <span>Débat Superviseur</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null || snapshot.globalPaused}
              onClick={() => void runGlobalControl("run_scenario", "security_bubble_audit")}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] disabled:opacity-50"
            >
              {busyAction === "security_bubble_audit" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Audit Sécurité &amp; Bulle</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium ${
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
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium ${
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

      {/* Crisis Simulation Command Deck (Autonomous AI Self-Healing) */}
      <section className="rounded-xl border border-rose-500/20 bg-[#101016] p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <span>Simulations de Crise — Résolution 100% Autonome par les IA</span>
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Déclenchez un incident critique : les agents s&apos;auto-organisent par vagues
              parallèles pour détecter, contenir, corriger et valider le retour à la normale sans
              action humaine.
            </p>
          </div>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
            {CRISIS_SCENARIOS.length} scénarios d&apos;urgence · Parallélisation active
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CRISIS_SCENARIOS.map((crisis) => {
            const Icon = CRISIS_ICONS[crisis.id] ?? ShieldAlert;
            const isLaunching = busyAction === `crisis:${crisis.id}`;
            const isCurrentlyRunning =
              activeCrisis?.status === "running" && activeCrisis.crisisId === crisis.id;
            const toneClass =
              crisis.severity === "critical"
                ? "border-rose-500/30 bg-rose-500/[0.08] text-rose-200 hover:bg-rose-500/[0.16]"
                : crisis.severity === "high"
                  ? "border-amber-500/30 bg-amber-500/[0.08] text-amber-200 hover:bg-amber-500/[0.16]"
                  : "border-sky-500/30 bg-sky-500/[0.08] text-sky-200 hover:bg-sky-500/[0.16]";

            return (
              <button
                key={crisis.id}
                type="button"
                title={crisis.summary}
                disabled={busyAction !== null || snapshot.globalPaused}
                onClick={() => void runCrisis(crisis.id)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-45 ${toneClass}`}
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-xs font-semibold">
                    {isLaunching || isCurrentlyRunning ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : (
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{crisis.shortLabel}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-zinc-400">
                    {crisis.category} · {crisis.waves.flat().length} étapes IA
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Autonomous Crisis Resolution Tracker */}
        {activeCrisis ? (
          <div
            className={`mt-3 rounded-lg border p-3 text-xs ${
              activeCrisis.status === "resolved"
                ? "border-emerald-500/30 bg-emerald-500/[0.06]"
                : activeCrisis.status === "aborted"
                  ? "border-amber-500/30 bg-amber-500/[0.06]"
                  : "border-rose-500/35 bg-rose-500/[0.08]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {activeCrisis.status === "resolved" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                )}
                <span className="font-semibold text-white">{activeCrisis.title}</span>
                <span className="text-zinc-500">·</span>
                <span
                  className={
                    activeCrisis.status === "resolved"
                      ? "font-semibold text-emerald-300"
                      : "font-semibold text-rose-300"
                  }
                >
                  {CRISIS_PHASE_LABELS[activeCrisis.phase]}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] tabular-nums text-zinc-300">
                  {activeCrisis.stepsCompleted} / {activeCrisis.totalSteps} étapes ·{" "}
                  {activeCrisis.involvedAgentIds.length} agents mobilisés
                </span>
                <button
                  type="button"
                  onClick={() => setCrisisLogFilter(activeCrisis.crisisId)}
                  className="whitespace-nowrap rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-1 text-[11px] font-medium text-white hover:bg-white/[0.12]"
                >
                  Voir logs de cette crise
                </button>
              </div>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full transition-all duration-300 ${
                  activeCrisis.status === "resolved" ? "bg-emerald-400" : "bg-rose-400"
                }`}
                style={{ width: `${crisisProgressPct}%` }}
              />
            </div>

            {activeCrisis.autonomousResolutionSummary ? (
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-200">
                <strong className="text-emerald-300">Bilan autonome : </strong>
                {activeCrisis.autonomousResolutionSummary}
              </p>
            ) : null}
          </div>
        ) : null}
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
              crisisAgentIds={crisisAgentIdSet}
              zoom={zoom}
              onSelectAgent={setSelectedAgentId}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101016]">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    <th className="px-3.5 py-2.5">Agent</th>
                    <th className="px-3.5 py-2.5">Modèle NVIDIA NIM</th>
                    <th className="px-3.5 py-2.5">Statut</th>
                    <th className="px-3.5 py-2.5 text-right">Cycles</th>
                    <th className="px-3.5 py-2.5 text-right">Latence</th>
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
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-300">
                            {agent.nvidiaModel}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${statusMeta.textClass}`}
                            >
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                            {st.runsCount}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-400">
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
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${AGENT_STATUS_META[selectedState.status].textClass}`}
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
                  <p className="whitespace-pre-line rounded-md border border-sky-500/20 bg-[#080c16] p-2 text-[11px] leading-relaxed text-zinc-400">
                    {selectedState.lastReasoning}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Aucune exécution enregistrée pour cet agent sur cette session. Lancez une simulation
                de crise ou cliquez sur « Exécuter ».
              </p>
            )}
          </div>
        </aside>
      </div>

      {/* Ultra-Detailed Memoized Live Logs & Chain-of-Thought Feed */}
      <MultiAgentLogFeed
        logs={snapshot.logs}
        agents={snapshot.agents}
        agentMap={agentMap}
        crisisFilter={crisisLogFilter}
        onCrisisFilterChange={setCrisisLogFilter}
        onSelectAgent={setSelectedAgentId}
        onLaunchFirstCrisis={handleLaunchFirstCrisis}
        disabledLaunch={busyAction !== null || snapshot.globalPaused}
      />
    </div>
  );
}
