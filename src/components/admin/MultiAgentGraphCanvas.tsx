import { memo, useMemo } from "react";
import {
  Activity,
  Bell,
  Brain,
  Calendar,
  EyeOff,
  FileSearch,
  FileText,
  Gamepad2,
  Gauge,
  Globe,
  Image,
  Languages,
  Layers,
  LayoutDashboard,
  Music,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import {
  AGENT_STATUS_META,
  MULTI_AGENT_GRAPH_VIEWBOX,
  type AgentClusterId,
  type AgentIconKey,
  type AgentNodeRuntimeState,
  type AgentNodeStatus,
  type InterAgentMessage,
  type MultiAgentDefinition,
  type MultiAgentEdge,
} from "@/lib/multi-agent-registry";

export interface ActiveFlowParticle {
  id: string;
  from: string;
  to: string;
  color: string;
  label: string;
  kind: InterAgentMessage["kind"];
}

interface MultiAgentGraphCanvasProps {
  agents: MultiAgentDefinition[];
  states: Record<string, AgentNodeRuntimeState>;
  edges: MultiAgentEdge[];
  selectedAgentId: string;
  clusterFilter: "all" | AgentClusterId;
  activeFlows: ActiveFlowParticle[];
  crisisAgentIds?: ReadonlySet<string> | undefined;
  zoom: number;
  onSelectAgent: (agentId: string) => void;
}

const ICON_MAP: Record<AgentIconKey, typeof Radar> = {
  radar: Radar,
  calendar: Calendar,
  trending: TrendingUp,
  bell: Bell,
  sparkles: Sparkles,
  file_text: FileText,
  languages: Languages,
  brain: Brain,
  gamepad: Gamepad2,
  users: Users,
  layers: Layers,
  image: Image,
  eye_off: EyeOff,
  video: Video,
  activity: Activity,
  shield_alert: ShieldAlert,
  globe: Globe,
  music: Music,
  gauge: Gauge,
  shield_check: ShieldCheck,
  file_search: FileSearch,
  layout_dashboard: LayoutDashboard,
};

function computeCurvedPath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  bend = 0.14,
): { d: string; midX: number; midY: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const offset = Math.min(34, len * bend);
  const cx = mx + nx * offset;
  const cy = my + ny * offset;
  return {
    d: `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`,
    midX: 0.25 * from.x + 0.5 * cx + 0.25 * to.x,
    midY: 0.25 * from.y + 0.5 * cy + 0.25 * to.y,
  };
}

function getStatusAccent(
  status: AgentNodeStatus,
  agent: MultiAgentDefinition,
): {
  stroke: string;
  glow: string;
  fill: string;
  iconColor: string;
} {
  if (status === "active") {
    return {
      stroke: "#10b981",
      glow: "rgba(16, 185, 129, 0.52)",
      fill: "#071d17",
      iconColor: "#34d399",
    };
  }
  if (status === "waiting") {
    return {
      stroke: "#f59e0b",
      glow: "rgba(245, 158, 11, 0.52)",
      fill: "#211606",
      iconColor: "#fbbf24",
    };
  }
  if (status === "transmitting") {
    return {
      stroke: "#38bdf8",
      glow: "rgba(56, 189, 248, 0.56)",
      fill: "#071926",
      iconColor: "#7dd3fc",
    };
  }
  if (status === "error") {
    return {
      stroke: "#ef4444",
      glow: "rgba(239, 68, 68, 0.58)",
      fill: "#220a0d",
      iconColor: "#f87171",
    };
  }
  if (status === "paused") {
    return {
      stroke: "#52525b",
      glow: "rgba(82, 82, 91, 0.2)",
      fill: "#111116",
      iconColor: "#71717a",
    };
  }
  if (agent.isSupervisor) {
    return {
      stroke: "#f59e0b",
      glow: "rgba(245, 158, 11, 0.3)",
      fill: "#17120a",
      iconColor: "#fcd34d",
    };
  }
  if (agent.isPublicBridge) {
    return {
      stroke: "#38bdf8",
      glow: "rgba(56, 189, 248, 0.3)",
      fill: "#0b1622",
      iconColor: "#7dd3fc",
    };
  }
  if (agent.cluster === "veille_contenu") {
    return {
      stroke: "#10b981",
      glow: "rgba(16, 185, 129, 0.2)",
      fill: "#091815",
      iconColor: "#6ee7b7",
    };
  }
  if (agent.cluster === "experience_reco") {
    return {
      stroke: "#06b6d4",
      glow: "rgba(6, 182, 212, 0.2)",
      fill: "#08171d",
      iconColor: "#67e8f9",
    };
  }
  if (agent.cluster === "securite_mod") {
    return {
      stroke: "#f43f5e",
      glow: "rgba(244, 63, 94, 0.2)",
      fill: "#1b0d14",
      iconColor: "#fda4af",
    };
  }
  if (agent.cluster === "infra_flux") {
    return {
      stroke: "#3b82f6",
      glow: "rgba(59, 130, 246, 0.2)",
      fill: "#0b1324",
      iconColor: "#93c5fd",
    };
  }
  return {
    stroke: "#a78bfa",
    glow: "rgba(167, 139, 250, 0.2)",
    fill: "#131022",
    iconColor: "#c4b5fd",
  };
}

export const MultiAgentGraphCanvas = memo(function MultiAgentGraphCanvas({
  agents,
  states,
  edges,
  selectedAgentId,
  clusterFilter,
  activeFlows,
  crisisAgentIds,
  zoom,
  onSelectAgent,
}: MultiAgentGraphCanvasProps) {
  const agentById = useMemo(
    () => Object.fromEntries(agents.map((a) => [a.id, a])) as Record<string, MultiAgentDefinition>,
    [agents],
  );

  // Precompute all 77 static edge Bezier curves ONCE so SSE updates do zero geometry math
  const precomputedEdges = useMemo(() => {
    const out: Array<{ id: string; from: string; to: string; d: string }> = [];
    for (const edge of edges) {
      const fromAgent = agentById[edge.from];
      const toAgent = agentById[edge.to];
      if (!fromAgent || !toAgent) continue;
      out.push({
        id: edge.id,
        from: edge.from,
        to: edge.to,
        d: computeCurvedPath(fromAgent.position, toAgent.position, 0.11).d,
      });
    }
    return out;
  }, [agentById, edges]);

  const visibleAgentIds = useMemo(() => {
    if (clusterFilter === "all") return new Set(agents.map((a) => a.id));
    return new Set(agents.filter((a) => a.cluster === clusterFilter).map((a) => a.id));
  }, [agents, clusterFilter]);

  const connectedToSelected = useMemo(() => {
    const set = new Set<string>([selectedAgentId]);
    for (const edge of edges) {
      if (edge.from === selectedAgentId) set.add(edge.to);
      if (edge.to === selectedAgentId) set.add(edge.from);
    }
    return set;
  }, [edges, selectedAgentId]);

  const viewWidth = MULTI_AGENT_GRAPH_VIEWBOX.width / zoom;
  const viewHeight = MULTI_AGENT_GRAPH_VIEWBOX.height / zoom;
  const viewX = (MULTI_AGENT_GRAPH_VIEWBOX.width - viewWidth) / 2;
  const viewY = (MULTI_AGENT_GRAPH_VIEWBOX.height - viewHeight) / 2;

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#060913]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.07),transparent_58%),radial-gradient(circle_at_20%_80%,rgba(16,185,129,0.05),transparent_45%)]" />

      <svg
        viewBox={`${viewX.toFixed(1)} ${viewY.toFixed(1)} ${viewWidth.toFixed(1)} ${viewHeight.toFixed(1)}`}
        className="relative z-10 block h-[450px] w-full select-none sm:h-[520px] xl:h-[560px]"
        role="img"
        aria-label="Graphe nodal interactif des 22 agents IA Nocturia"
      >
        <defs>
          <pattern id="nocturia-agent-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="rgba(148,163,184,0.14)" />
          </pattern>

          {/* Applied ONLY to live-active nodes & travelling particles (saves ~80% paint cost) */}
          <filter id="node-glow" x="-45%" y="-45%" width="190%" height="190%">
            <feGaussianBlur stdDeviation="3.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect
          x="0"
          y="0"
          width={MULTI_AGENT_GRAPH_VIEWBOX.width}
          height={MULTI_AGENT_GRAPH_VIEWBOX.height}
          fill="url(#nocturia-agent-grid)"
        />

        {/* Subtle Architecture Bulle Isolation Halo around Public Bridge */}
        {agentById["passerelle_publique"] ? (
          <g opacity={visibleAgentIds.has("passerelle_publique") ? 1 : 0.2}>
            <circle
              cx={agentById["passerelle_publique"]!.position.x}
              cy={agentById["passerelle_publique"]!.position.y}
              r={44}
              fill="rgba(56, 189, 248, 0.05)"
              stroke="rgba(56, 189, 248, 0.34)"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />
            <text
              x={agentById["passerelle_publique"]!.position.x}
              y={agentById["passerelle_publique"]!.position.y - 51}
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="9.5"
              fontWeight="600"
              letterSpacing="0.06em"
            >
              BULLE LECTURE SEULE
            </text>
          </g>
        ) : null}

        {/* Precomputed Base Topology Edges */}
        <g>
          {precomputedEdges.map((edge) => {
            const touchesSelected = edge.from === selectedAgentId || edge.to === selectedAgentId;
            const bothVisible = visibleAgentIds.has(edge.from) && visibleAgentIds.has(edge.to);
            return (
              <path
                key={edge.id}
                d={edge.d}
                fill="none"
                stroke={touchesSelected ? "rgba(56, 189, 248, 0.55)" : "rgba(148, 163, 184, 0.18)"}
                strokeWidth={touchesSelected ? 1.8 : 1}
                strokeDasharray={touchesSelected ? undefined : "4 5"}
                opacity={bothVisible ? 1 : 0.14}
              />
            );
          })}
        </g>

        {/* Live Animated Data Flows & Travelling Light Particles */}
        <g>
          {activeFlows.map((flow) => {
            const fromAgent = agentById[flow.from];
            const toAgent = agentById[flow.to];
            if (!fromAgent || !toAgent) return null;

            const curve = computeCurvedPath(fromAgent.position, toAgent.position, 0.16);
            const pathId = `flow-path-${flow.id}`;

            return (
              <g key={flow.id}>
                <path
                  id={pathId}
                  d={curve.d}
                  fill="none"
                  stroke={flow.color}
                  strokeWidth="2.3"
                  strokeOpacity="0.78"
                  filter="url(#node-glow)"
                />
                {/* Primary glowing data orb */}
                <circle r="4.8" fill={flow.color}>
                  <animateMotion dur="1.15s" repeatCount="indefinite" rotate="auto">
                    <mpath href={`#${pathId}`} />
                  </animateMotion>
                </circle>
                {/* Trailing white core spark */}
                <circle r="2.4" fill="#ffffff" opacity="0.92">
                  <animateMotion dur="1.15s" begin="0.1s" repeatCount="indefinite" rotate="auto">
                    <mpath href={`#${pathId}`} />
                  </animateMotion>
                </circle>
                {/* Crisp floating flow badge at curve midpoint */}
                <g
                  transform={`translate(${curve.midX.toFixed(1)}, ${(curve.midY - 11).toFixed(1)})`}
                >
                  <rect
                    x="-66"
                    y="-9"
                    width="132"
                    height="18"
                    rx="4"
                    fill="#090d1a"
                    fillOpacity="0.94"
                    stroke={flow.color}
                    strokeWidth="0.9"
                    strokeOpacity="0.75"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="8.6"
                    fontWeight="600"
                  >
                    {flow.label.slice(0, 24)}
                  </text>
                </g>
              </g>
            );
          })}
        </g>

        {/* 22 Interactive Agent Nodes */}
        <g>
          {agents.map((agent) => {
            const runtime = states[agent.id];
            const status: AgentNodeStatus = runtime?.status ?? "idle";
            const accent = getStatusAccent(status, agent);
            const isSelected = agent.id === selectedAgentId;
            const isHighlighted = connectedToSelected.has(agent.id);
            const isVisible = visibleAgentIds.has(agent.id);
            const isInCrisis = Boolean(crisisAgentIds?.has(agent.id));
            const radius = agent.isSupervisor ? 27 : agent.isPublicBridge ? 24 : 21;
            const Icon = ICON_MAP[agent.iconKey] ?? Radar;
            const isLivePulse =
              status === "active" || status === "transmitting" || status === "waiting";
            const useBlurFilter = isLivePulse || isSelected || status === "error";

            return (
              <g
                key={agent.id}
                transform={`translate(${agent.position.x}, ${agent.position.y})`}
                onClick={() => onSelectAgent(agent.id)}
                role="button"
                tabIndex={0}
                aria-label={`${agent.name} — ${AGENT_STATUS_META[status].label}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectAgent(agent.id);
                  }
                }}
                className="cursor-pointer outline-none"
                opacity={
                  isVisible
                    ? isHighlighted || isInCrisis || clusterFilter !== "all"
                      ? 1
                      : 0.88
                    : 0.22
                }
              >
                {/* Tactical crisis mobilization ring */}
                {isInCrisis && !isSelected ? (
                  <circle
                    r={radius + 9}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                    strokeOpacity="0.7"
                  />
                ) : null}

                {/* Live pulsing halo strictly when actively processing / waiting / transmitting */}
                {isLivePulse ? (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke={accent.stroke}
                    strokeWidth="1.5"
                    strokeOpacity="0.55"
                  >
                    <animate
                      attributeName="r"
                      values={`${radius + 3};${radius + 12};${radius + 3}`}
                      dur="1.5s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="stroke-opacity"
                      values="0.65;0.1;0.65"
                      dur="1.5s"
                      repeatCount="indefinite"
                    />
                  </circle>
                ) : null}

                {/* Selection ring */}
                {isSelected ? (
                  <circle
                    r={radius + 6}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                    strokeOpacity="0.85"
                  />
                ) : null}

                {/* Lightweight resting halo vs GPU blur strictly on active/selected nodes */}
                <circle
                  r={radius + 4}
                  fill={accent.glow}
                  opacity={useBlurFilter ? 0.42 : 0.16}
                  filter={useBlurFilter ? "url(#node-glow)" : undefined}
                />

                {/* Core circular node */}
                <circle
                  r={radius}
                  fill={accent.fill}
                  stroke={accent.stroke}
                  strokeWidth={isSelected ? 2.6 : 1.9}
                />

                {/* Crisp Lucide Icon centered inside node */}
                <g transform="translate(-9, -9)">
                  <Icon width={18} height={18} color={accent.iconColor} strokeWidth={2} />
                </g>

                {/* Status corner dot */}
                <circle
                  cx={radius - 4}
                  cy={-radius + 4}
                  r="4.2"
                  fill={AGENT_STATUS_META[status].colorHex}
                  stroke="#060913"
                  strokeWidth="1.5"
                />

                {/* Non-overlapping agent label beneath node */}
                <text
                  y={radius + 16}
                  textAnchor="middle"
                  fill={isSelected ? "#ffffff" : "#e2e8f0"}
                  fontSize="11"
                  fontWeight={isSelected ? "700" : "600"}
                >
                  {agent.shortName}
                </text>
                <text
                  y={radius + 28}
                  textAnchor="middle"
                  fill="#64748b"
                  fontSize="8.8"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {agent.modelTier === "reasoning"
                    ? "REASONING"
                    : agent.modelTier === "balanced"
                      ? "70B / LARGE"
                      : "FAST NIM"}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bottom Legend Bar (Hue + Shape/Text — Accessible) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0a0d17] px-3.5 py-2 text-[11px] text-zinc-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Actif / Traitement</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span>Attente d&apos;un pair</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            <span>Transmission</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-500" />
            <span>Veille / Pause</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <span>Erreur / Blocage</span>
          </span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-zinc-500">
          22 nœuds · {edges.length} liaisons · Rendu SVG optimisé
        </span>
      </div>
    </div>
  );
});
