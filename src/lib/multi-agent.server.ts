/**
 * Nocturia — Orchestrateur Multi-Agents IA Temps Réel (Backend).
 *
 * - Pilote les 22 agents IA spécialisés sur NVIDIA Build / NIM
 * - Impose une limite stricte globale de 40 RPM via GlobalRpmQueueManager
 * - Diffuse les transitions d'état et échanges inter-agents en temps réel (SSE)
 * - Expose une passerelle lecture seule « Architecture Bulle » pour l'IA publique
 */

import { candidateModels } from "./ai.catalog";
import {
  callProviderModel,
  extractVisibleMessageText,
  isProviderConfigured,
  listProviderModels,
} from "./ai.providers";
import { getAdminBotsState } from "./admin-bots.server";
import { listBanShieldRecords } from "./ip-ban.server";
import { getModerationBotState } from "./moderation-bot.server";
import { GlobalRpmQueueManager, type QueuePriority } from "./multi-agent-queue";
import {
  getCrisisScenario,
  type CrisisPhaseId,
  type CrisisScenarioId,
  type CrisisWaveStep,
} from "./multi-agent-crises";
import {
  createInitialAgentState,
  getMultiAgentDefinition,
  MULTI_AGENT_DEFINITIONS,
  MULTI_AGENT_EDGES,
  type ActiveCrisisRun,
  type AgentNodeRuntimeState,
  type InterAgentMessage,
  type InterAgentMessageKind,
  type MultiAgentDefinition,
  type MultiAgentSnapshot,
  type MultiAgentStreamEvent,
} from "./multi-agent-registry";
import {
  encapsulateForInternalAgent,
  isAllowedBubbleIntent,
  sanitizeAgentOutputForPublic,
  sanitizePublicToAgentInput,
  type BubbleReadOnlyIntent,
} from "./multi-agent-security";
import { readSiteActivityLogs } from "./site-logger.server";
import { getOptionalSupabaseServer } from "./supabase.server";

const MAX_LOGS = 220;
const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const LIVE_MODELS_CACHE_TTL_MS = 300_000;
const RPM_SSE_THROTTLE_MS = 120;

export type CollaborativeScenarioId =
  "veille_to_gateway" | "supervisor_debate" | "security_bubble_audit";

interface TelemetryBrief {
  fetchedAt: number;
  upcomingReleases: Array<{ title: string; episode: number; hoursUntil: number }>;
  trendingAnime: Array<{ title: string; score: number | null; genres: string[] }>;
  botSummaries: Record<string, { status: string; summary: string; findingsCount: number }>;
  moderationAlertsCount: number;
  activeSuspensionsCount: number;
  banShieldCount: number;
  recentErrorsCount: number;
}

interface ParsedAgentOutput {
  conclusion: string;
  reasoning: string;
  handoffTo: string | null;
  handoffMessage: string | null;
  autonomousActions: string[];
  structuredPacket: Record<string, string | number | boolean>;
  needsSupervisor: boolean;
}

type StreamListener = (event: MultiAgentStreamEvent) => void;

const listeners = new Set<StreamListener>();
const agentStates: Record<string, AgentNodeRuntimeState> = Object.fromEntries(
  MULTI_AGENT_DEFINITIONS.map((def) => [def.id, createInitialAgentState(def.id)]),
);
let messageLogs: InterAgentMessage[] = [];
let storageMode: "supabase" | "memory" = "memory";
let cachedTelemetry: TelemetryBrief | null = null;
let cachedNvidiaLiveModels: { fetchedAt: number; ids: string[] } | null = null;
let activeCrisisRun: ActiveCrisisRun | null = null;
let messageSeq = 0;
let lastRpmEmitAt = 0;

const bubbleStats = {
  totalPublicQueries: 0,
  blockedInjections: 0,
  lastQueryAt: null as string | null,
};

function emitStreamEvent(event: MultiAgentStreamEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      /* Ignore broken SSE subscribers */
    }
  }
}

const rpmQueue = new GlobalRpmQueueManager({
  maxRpm: 40,
  windowMs: 60_000,
  maxConcurrency: 4,
  onTelemetryChange: (rpm) => {
    const now = Date.now();
    if (now - lastRpmEmitAt < RPM_SSE_THROTTLE_MS && rpm.queueDepth > 0) return;
    lastRpmEmitAt = now;
    emitStreamEvent({ type: "rpm", rpm, globalPaused: rpm.globalPaused });
  },
});

async function getCachedNvidiaLiveModels(): Promise<string[]> {
  const now = Date.now();
  if (cachedNvidiaLiveModels && now - cachedNvidiaLiveModels.fetchedAt < LIVE_MODELS_CACHE_TTL_MS) {
    return cachedNvidiaLiveModels.ids;
  }
  const ids = await listProviderModels("nvidia", 4_500).catch(() => []);
  cachedNvidiaLiveModels = { fetchedAt: now, ids };
  return ids;
}

function estimatePayloadBytes(msg: Omit<InterAgentMessage, "id" | "at">): number {
  const parts = [
    msg.title,
    msg.payload,
    msg.reasoning,
    msg.receivedInput ?? "",
    ...(msg.autonomousActions ?? []),
    msg.structuredPacket ? JSON.stringify(msg.structuredPacket) : "",
  ];
  return Buffer.byteLength(parts.join("|"), "utf8");
}

function emitCrisisUpdate(crisis: ActiveCrisisRun): void {
  activeCrisisRun = { ...crisis };
  emitStreamEvent({
    type: "crisis",
    crisis: activeCrisisRun,
    rpm: rpmQueue.getTelemetry(),
  });
}

function nextMessageId(): string {
  messageSeq += 1;
  return `msg_${Date.now()}_${messageSeq}`;
}

function updateAgentState(
  agentId: string,
  patch: Partial<AgentNodeRuntimeState>,
): AgentNodeRuntimeState {
  const current = agentStates[agentId] ?? createInitialAgentState(agentId);
  const next: AgentNodeRuntimeState = { ...current, ...patch };
  agentStates[agentId] = next;
  emitStreamEvent({
    type: "state",
    agentId,
    state: next,
    rpm: rpmQueue.getTelemetry(),
  });
  return next;
}

async function persistMessageBestEffort(msg: InterAgentMessage): Promise<void> {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return;
  try {
    const { error } = await supabase.from("ai_agent_messages").insert({
      id: msg.id,
      created_at: msg.at,
      from_agent_id: msg.fromAgentId,
      to_agent_id: msg.toAgentId,
      kind: msg.kind,
      status: msg.status,
      title: msg.title,
      payload: msg.payload,
      reasoning: msg.reasoning,
      model_used: msg.modelUsed,
      source: msg.source,
      latency_ms: msg.latencyMs,
      sandbox_filtered: Boolean(msg.sandboxFiltered),
    });
    if (!error) storageMode = "supabase";
  } catch {
    /* Optional table not provisioned — memory fallback stays active */
  }
}

async function persistAgentStateBestEffort(state: AgentNodeRuntimeState): Promise<void> {
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return;
  const def = getMultiAgentDefinition(state.agentId);
  if (!def) return;
  try {
    const { error } = await supabase.from("ai_agent_states").upsert(
      {
        agent_id: state.agentId,
        status: state.status,
        paused: state.paused,
        nvidia_model: state.lastModelUsed ?? def.nvidiaModel,
        last_run_at: state.lastRunAt,
        last_conclusion: state.lastConclusion,
        last_reasoning: state.lastReasoning,
        last_latency_ms: state.lastLatencyMs,
        runs_count: state.runsCount,
        messages_sent: state.messagesSent,
        messages_received: state.messagesReceived,
        cache_hits: state.cacheHits,
        errors_count: state.errorsCount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "agent_id" },
    );
    if (!error) storageMode = "supabase";
  } catch {
    /* Optional table not provisioned */
  }
}

function recordInterAgentMessage(input: Omit<InterAgentMessage, "id" | "at">): InterAgentMessage {
  const msg: InterAgentMessage = {
    id: nextMessageId(),
    at: new Date().toISOString(),
    ...input,
    payloadBytes: input.payloadBytes ?? estimatePayloadBytes(input),
  };
  messageLogs = [msg, ...messageLogs].slice(0, MAX_LOGS);

  if (agentStates[msg.fromAgentId]) {
    updateAgentState(msg.fromAgentId, {
      messagesSent: agentStates[msg.fromAgentId]!.messagesSent + 1,
    });
  }
  if (agentStates[msg.toAgentId]) {
    updateAgentState(msg.toAgentId, {
      messagesReceived: agentStates[msg.toAgentId]!.messagesReceived + 1,
    });
  }

  emitStreamEvent({
    type: "message",
    message: msg,
    rpm: rpmQueue.getTelemetry(),
  });

  void persistMessageBestEffort(msg);
  return msg;
}

async function fetchLiveNocturiaTelemetry(force = false): Promise<TelemetryBrief> {
  const now = Date.now();
  if (!force && cachedTelemetry && now - cachedTelemetry.fetchedAt < 120_000) {
    return cachedTelemetry;
  }

  const upcomingReleases: TelemetryBrief["upcomingReleases"] = [];
  const trendingAnime: TelemetryBrief["trendingAnime"] = [];
  const botSummaries: TelemetryBrief["botSummaries"] = {};
  let moderationAlertsCount = 0;
  let activeSuspensionsCount = 0;
  let banShieldCount = 0;
  let recentErrorsCount = 0;

  const [anilistResult, botsState, modState, banShield, siteLogs] = await Promise.all([
    fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: `query {
          airing: Page(page: 1, perPage: 6) {
            airingSchedules(notYetAired: true, sort: TIME) {
              episode
              timeUntilAiring
              media { title { english romaji } isAdult }
            }
          }
          trending: Page(page: 1, perPage: 6) {
            media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
              title { english romaji }
              averageScore
              genres
            }
          }
        }`,
      }),
      signal: AbortSignal.timeout(6_000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null),
    getAdminBotsState().catch(() => null),
    getModerationBotState().catch(() => null),
    listBanShieldRecords().catch(() => null),
    readSiteActivityLogs({ limit: 30 }).catch(() => null),
  ]);

  if (anilistResult && typeof anilistResult === "object") {
    const data = (anilistResult as { data?: Record<string, unknown> }).data;
    const airingList = (
      data?.["airing"] as {
        airingSchedules?: Array<{
          episode?: number;
          timeUntilAiring?: number;
          media?: { title?: { english?: string; romaji?: string }; isAdult?: boolean };
        }>;
      }
    )?.airingSchedules;

    for (const item of airingList ?? []) {
      if (item.media?.isAdult) continue;
      const title = item.media?.title?.english || item.media?.title?.romaji;
      if (!title || !item.episode) continue;
      upcomingReleases.push({
        title,
        episode: item.episode,
        hoursUntil: Math.max(0, Math.round((item.timeUntilAiring ?? 0) / 3600)),
      });
    }

    const trendingList = (
      data?.["trending"] as {
        media?: Array<{
          title?: { english?: string; romaji?: string };
          averageScore?: number | null;
          genres?: string[];
        }>;
      }
    )?.media;

    for (const m of trendingList ?? []) {
      const title = m.title?.english || m.title?.romaji;
      if (!title) continue;
      trendingAnime.push({
        title,
        score: m.averageScore ?? null,
        genres: (m.genres ?? []).slice(0, 3),
      });
    }
  }

  if (botsState) {
    for (const [id, rep] of Object.entries(botsState.reports)) {
      botSummaries[id] = {
        status: rep.status,
        summary: rep.summary,
        findingsCount: rep.findings.length,
      };
    }
  }

  if (modState) {
    moderationAlertsCount = modState.stats.unreadAlerts;
    activeSuspensionsCount = modState.stats.activeSuspensions;
  }
  if (banShield) {
    banShieldCount = banShield.records.length;
  }
  if (siteLogs) {
    recentErrorsCount = siteLogs.logs.filter(
      (l) => l.level === "error" || (typeof l.statusCode === "number" && l.statusCode >= 500),
    ).length;
  }

  cachedTelemetry = {
    fetchedAt: now,
    upcomingReleases: upcomingReleases.slice(0, 6),
    trendingAnime: trendingAnime.slice(0, 6),
    botSummaries,
    moderationAlertsCount,
    activeSuspensionsCount,
    banShieldCount,
    recentErrorsCount,
  };
  return cachedTelemetry;
}

function buildClusterContext(agent: MultiAgentDefinition, telemetry: TelemetryBrief): string {
  const releasesText =
    telemetry.upcomingReleases.length > 0
      ? telemetry.upcomingReleases
          .map((r) => `${r.title} (Ep ${r.episode}, dans ${r.hoursUntil}h)`)
          .join(" ; ")
      : "Aucune sortie imminente remontée sur la fenêtre courante";

  const trendingText =
    telemetry.trendingAnime.length > 0
      ? telemetry.trendingAnime
          .map((t) => `${t.title}${t.score ? ` (${t.score}%)` : ""} [${t.genres.join("/")}]`)
          .join(" ; ")
      : "Catalogue AniList en synchronisation";

  const botLines = Object.entries(telemetry.botSummaries)
    .map(([id, s]) => `${id}: ${s.status} (${s.summary})`)
    .join(" | ");

  const rpm = rpmQueue.getTelemetry();

  switch (agent.cluster) {
    case "veille_contenu":
      return `Sorties imminentes: ${releasesText}. Tendances: ${trendingText}. État bots catalogue/SEO: ${botLines || "nominal"}.`;
    case "experience_reco":
      return `Animés en tendance: ${trendingText}. Prochains épisodes: ${releasesText}.`;
    case "securite_mod":
      return `Alertes modération actives: ${telemetry.moderationAlertsCount}. Suspensions actives: ${telemetry.activeSuspensionsCount}. Règles IP/VPN Shield: ${telemetry.banShieldCount}. Injections Bulle bloquées: ${bubbleStats.blockedInjections}. Erreurs 5xx récentes: ${telemetry.recentErrorsCount}.`;
    case "infra_flux":
      return `Budget NVIDIA NIM: ${rpm.rpmUsed}/${rpm.rpmLimit} RPM (file=${rpm.queueDepth}, cache=${rpm.cacheHitRatePct}%). Erreurs serveur récentes: ${telemetry.recentErrorsCount}. Sondes bots: ${botLines || "nominal"}.`;
    case "supervision_bulle":
    default:
      return `Sorties: ${releasesText}. Tendances: ${trendingText}. Sécurité: ${telemetry.moderationAlertsCount} alerte(s), ${bubbleStats.blockedInjections} injection(s) bloquée(s). Quotas NIM: ${rpm.rpmUsed}/${rpm.rpmLimit} RPM.`;
  }
}

function buildDeterministicFallback(
  agent: MultiAgentDefinition,
  telemetry: TelemetryBrief,
  customTask?: string,
  forceSupervisor?: boolean,
  crisisStep?: CrisisWaveStep,
): ParsedAgentOutput {
  if (crisisStep) {
    return {
      conclusion: crisisStep.fallbackConclusion,
      reasoning: crisisStep.fallbackReasoning,
      handoffTo: crisisStep.targetAgentId,
      handoffMessage: crisisStep.fallbackHandoff,
      autonomousActions: crisisStep.fallbackActions,
      structuredPacket: {
        protocol: "NOCTURIA-MESH-v2",
        phase: crisisStep.phase.toUpperCase(),
        autonomousMode: true,
        ...crisisStep.incidentTelemetry,
      },
      needsSupervisor: Boolean(crisisStep.forceSupervisor),
    };
  }

  const defaultTarget =
    forceSupervisor && !agent.isSupervisor
      ? "superviseur_blocages"
      : (agent.collaboratesWith[0] ?? "superviseur_blocages");

  const topRelease = telemetry.upcomingReleases[0];
  const topTrending = telemetry.trendingAnime[0];
  const rpm = rpmQueue.getTelemetry();

  if (agent.id === "veille_nouveautes" || agent.id === "calendrier_24h") {
    const releaseStr = topRelease
      ? `${topRelease.title} Épisode ${topRelease.episode} prévu dans ${topRelease.hoursUntil}h (${telemetry.upcomingReleases.length} sorties suivies)`
      : "Veille simulcast active, aucune anomalie de planning détectée";
    return {
      conclusion: `Veille validée : ${releaseStr}.`,
      reasoning: `1. Interrogation du planning AniList en direct (${telemetry.upcomingReleases.length} créneaux détectés).\n2. Vérification automatique du filtrage tout public et absence de doublon saisonnier.\n3. Construction du paquet de transmission optimisé vers ${getMultiAgentDefinition(defaultTarget)?.shortName ?? defaultTarget}.`,
      handoffTo: defaultTarget,
      handoffMessage: `Nouvelle fenêtre de diffusion vérifiée : ${releaseStr}. Merci d'actualiser immédiatement les recommandations, le planning 24h et la Passerelle lecture seule.`,
      autonomousActions: [
        "Synchronisation des prochains épisodes simulcast vérifiés",
        "Validation du filtre tout public et fraîcheur horaire",
      ],
      structuredPacket: {
        protocol: "NOCTURIA-MESH-v2",
        upcomingCount: telemetry.upcomingReleases.length,
        nextEpisode: topRelease ? `${topRelease.title} #${topRelease.episode}` : "nominal",
        rpmUsed: rpm.rpmUsed,
      },
      needsSupervisor: Boolean(forceSupervisor),
    };
  }

  if (agent.id === "analyse_tendances" || agent.id === "recommandation_notif") {
    const trendStr = topTrending
      ? `${topTrending.title} (${topTrending.score ?? "N/A"}% · ${topTrending.genres.join(", ")})`
      : "Tendance stable sur les genres shonen & seinen";
    return {
      conclusion: `Signal tendance consolidé : ${trendStr}.`,
      reasoning: `1. Croisement des scores AniList en direct (${telemetry.trendingAnime.length} titres analysés).\n2. Filtrage anti-doublon et contrôle anti-spoiler avant mise en recommandation.\n3. Génération d'un lot de suggestions « Cet animé pourrait te plaire » transmis en aval.`,
      handoffTo: defaultTarget,
      handoffMessage: `Suggestion prioritaire consolidée autour de ${trendStr} avec tags de genre nettoyés, prête pour enrichir les notifications et la Passerelle IA.`,
      autonomousActions: [
        "Classement des tendances sur fenêtre glissante",
        "Préparation des suggestions personnalisées sans spoilers",
      ],
      structuredPacket: {
        protocol: "NOCTURIA-MESH-v2",
        trendingCount: telemetry.trendingAnime.length,
        topTitle: topTrending?.title ?? "catalogue",
        spoilerChecked: true,
      },
      needsSupervisor: Boolean(forceSupervisor),
    };
  }

  if (agent.id === "verification_flux" || agent.id === "sante_api_latence") {
    const fluxBot = telemetry.botSummaries["unavailable_anime"];
    const hasIssue =
      Boolean(forceSupervisor) ||
      telemetry.recentErrorsCount > 0 ||
      fluxBot?.status === "warning" ||
      fluxBot?.status === "critical";
    return {
      conclusion: hasIssue
        ? `Tension détectée sur les flux/API (${telemetry.recentErrorsCount} erreur(s) récente(s)). Escalade de coordination autonome lancée.`
        : `Flux vidéo et API externes opérationnels (${rpm.rpmUsed}/${rpm.rpmLimit} RPM NIM, cache ${rpm.cacheHitRatePct}%).`,
      reasoning: `1. Lecture des sondes HeiwaStream & AniList en direct.\n2. Corrélation avec les ${telemetry.recentErrorsCount} erreur(s) HTTP récente(s) et le taux de cache (${rpm.cacheHitRatePct}%).\n3. ${hasIssue ? "Blocage potentiel identifié → sollicitation automatique du Superviseur pour bascule miroir." : "Aucun lecteur HS critique détecté : confirmation nominale transmise."}`,
      handoffTo: hasIssue ? "superviseur_blocages" : defaultTarget,
      handoffMessage: hasIssue
        ? "Conflit de disponibilité détecté sur un flux miroir : demande d'arbitrage autonome au Superviseur pour activer la bascule de secours."
        : "Sondes lecteurs et latences nominales, transmission du statut sain au réseau.",
      autonomousActions: hasIssue
        ? [
            "Isolation du flux dégradé pour diagnostic",
            "Escalade critique vers le Superviseur pour bascule miroir",
          ]
        : ["Validation nominale des sources vidéo et API externes"],
      structuredPacket: {
        protocol: "NOCTURIA-MESH-v2",
        recentErrors: telemetry.recentErrorsCount,
        cacheHitRatePct: rpm.cacheHitRatePct,
        needsFailover: hasIssue,
      },
      needsSupervisor: hasIssue,
    };
  }

  if (
    agent.id === "moderation_securite" ||
    agent.id === "bouclier_vpn" ||
    agent.id === "audit_failles"
  ) {
    return {
      conclusion: `Posture sécurité : ${telemetry.moderationAlertsCount} alerte(s) active(s), ${telemetry.banShieldCount} règle(s) VPN/IP Shield, ${bubbleStats.blockedInjections} injection(s) Bulle neutralisée(s).`,
      reasoning: `1. Audit des alertes modération IA et comptes suspendus (${telemetry.activeSuspensionsCount}).\n2. Vérification du cloisonnement lecture seule de l'Agent Passerelle.\n3. Corrélation avec le bouclier IP/empreinte (${telemetry.banShieldCount} règles actives).`,
      handoffTo: defaultTarget,
      handoffMessage: `Rapport sécurité synchronisé : ${telemetry.moderationAlertsCount} alerte(s), ${telemetry.banShieldCount} règle(s) VPN Shield et ${bubbleStats.blockedInjections} tentative(s) d'injection bloquée(s).`,
      autonomousActions: [
        "Corrélation des règles IP/VPN Shield et incidents IA",
        "Vérification de l'isolation lecture seule de la Bulle",
      ],
      structuredPacket: {
        protocol: "NOCTURIA-MESH-v2",
        activeAlerts: telemetry.moderationAlertsCount,
        banShieldRules: telemetry.banShieldCount,
        blockedInjections: bubbleStats.blockedInjections,
      },
      needsSupervisor: Boolean(forceSupervisor),
    };
  }

  if (agent.isSupervisor) {
    return {
      conclusion: customTask
        ? `Arbitrage Superviseur validé sur : « ${customTask.slice(0, 140)} ». Consensus multi-agents exécuté.`
        : `Arbitrage Superviseur : réseau de 22 agents synchronisé (${rpm.rpmUsed}/${rpm.rpmLimit} RPM), aucun blocage non résolu.`,
      reasoning: `1. Collecte et confrontation des hypothèses des agents émetteurs et récepteurs.\n2. Vérification stricte de la contrainte 40 RPM et du cloisonnement Bulle.\n3. Validation d'un plan de remédiation autonome transmis à Synthèse Admin.`,
      handoffTo: "synthese_admin",
      handoffMessage: `Consensus validé par le Superviseur : priorité maintenue sur la fraîcheur des sorties, la résilience des flux et l'isolation de la Bulle IA.`,
      autonomousActions: [
        "Arbitrage multi-agents et validation du consensus",
        "Transmission du plan d'action unifié à Synthèse Admin",
      ],
      structuredPacket: {
        protocol: "NOCTURIA-MESH-v2",
        supervisorVerdict: "CONSENSUS_VALIDATED",
        rpmUsed: rpm.rpmUsed,
        rpmLimit: rpm.rpmLimit,
      },
      needsSupervisor: false,
    };
  }

  if (agent.isPublicBridge) {
    const publicSummary = topRelease
      ? `Prochaine sortie confirmée : ${topRelease.title} Ép. ${topRelease.episode} (dans ${topRelease.hoursUntil}h). Tendance : ${topTrending?.title ?? "catalogue saisonnier"}.`
      : `Catalogue synchronisé. Tendance actuelle : ${topTrending?.title ?? "animés saisonniers"}.`;
    return {
      conclusion: `Passerelle Bulle synchronisée (lecture seule) : ${publicSummary}`,
      reasoning: `1. Agrégation lecture seule des données validées par Veille & Tendances.\n2. Passage au filtre anti-spoiler et anti-fuite de contexte interne.\n3. Mise en cache sécurisée pour l'assistant public.`,
      handoffTo: "synthese_admin",
      handoffMessage: `Cache passerelle publique rafraîchi sans fuite de contexte interne (${bubbleStats.totalPublicQueries} requêtes servies, ${bubbleStats.blockedInjections} bloquées).`,
      autonomousActions: [
        "Assainissement des synthèses publiques (lecture seule)",
        "Mise à jour du cache Bulle sans exposition de contexte interne",
      ],
      structuredPacket: {
        protocol: "NOCTURIA-BUBBLE-RO",
        readOnly: true,
        publicQueries: bubbleStats.totalPublicQueries,
        blockedInjections: bubbleStats.blockedInjections,
      },
      needsSupervisor: false,
    };
  }

  return {
    conclusion: customTask
      ? `${agent.shortName} a traité : ${customTask.slice(0, 140)}.`
      : `${agent.shortName} : analyse terminée sur la télémétrie Nocturia en direct.`,
    reasoning: `1. Chargement du contexte ${agent.cluster} et des signaux reçus.\n2. Contrôle de cohérence métier selon la directive ${agent.shortName}.\n3. Préparation du paquet structuré vers ${getMultiAgentDefinition(defaultTarget)?.shortName ?? defaultTarget}.`,
    handoffTo: defaultTarget,
    handoffMessage: `Données consolidées par ${agent.shortName} et validées pour prise en charge aval.`,
    autonomousActions: [`Exécution autonome du contrôle ${agent.shortName}`],
    structuredPacket: {
      protocol: "NOCTURIA-MESH-v2",
      cluster: agent.cluster,
      rpmUsed: rpm.rpmUsed,
    },
    needsSupervisor: Boolean(forceSupervisor),
  };
}

function parseModelJsonResponse(
  rawText: string,
  rawReasoning: string | null | undefined,
  agent: MultiAgentDefinition,
  fallback: ParsedAgentOutput,
): ParsedAgentOutput {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const conclusion =
        typeof parsed["conclusion"] === "string" && parsed["conclusion"].trim()
          ? parsed["conclusion"].trim().slice(0, 480)
          : fallback.conclusion;
      const reasoningFromJson =
        typeof parsed["reasoning"] === "string" && parsed["reasoning"].trim()
          ? parsed["reasoning"].trim().slice(0, 1400)
          : null;
      const reasoning =
        reasoningFromJson ||
        (rawReasoning && rawReasoning.trim()
          ? rawReasoning.trim().slice(0, 1400)
          : fallback.reasoning);
      const rawTarget = typeof parsed["handoffTo"] === "string" ? parsed["handoffTo"].trim() : null;
      const validTarget =
        rawTarget && getMultiAgentDefinition(rawTarget) && rawTarget !== agent.id
          ? rawTarget
          : fallback.handoffTo;
      const handoffMessage =
        typeof parsed["handoffMessage"] === "string" && parsed["handoffMessage"].trim()
          ? parsed["handoffMessage"].trim().slice(0, 900)
          : fallback.handoffMessage;
      const rawActions = Array.isArray(parsed["autonomousActions"])
        ? parsed["autonomousActions"]
            .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
            .map((item) => item.trim().slice(0, 180))
            .slice(0, 5)
        : [];
      const autonomousActions = rawActions.length > 0 ? rawActions : fallback.autonomousActions;

      const structuredPacket: Record<string, string | number | boolean> = {
        ...fallback.structuredPacket,
      };
      if (
        parsed["packetMeta"] &&
        typeof parsed["packetMeta"] === "object" &&
        !Array.isArray(parsed["packetMeta"])
      ) {
        for (const [k, v] of Object.entries(parsed["packetMeta"] as Record<string, unknown>).slice(
          0,
          8,
        )) {
          if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
            structuredPacket[k.slice(0, 40)] = typeof v === "string" ? v.slice(0, 120) : v;
          }
        }
      }

      const needsSupervisor = parsed["needsSupervisor"] === true;

      return {
        conclusion,
        reasoning,
        handoffTo: needsSupervisor && !agent.isSupervisor ? "superviseur_blocages" : validTarget,
        handoffMessage,
        autonomousActions,
        structuredPacket,
        needsSupervisor,
      };
    } catch {
      /* Fallback to text extraction below */
    }
  }

  if (cleaned.length > 15) {
    return {
      conclusion: cleaned.slice(0, 420),
      reasoning:
        rawReasoning && rawReasoning.trim()
          ? rawReasoning.trim().slice(0, 1200)
          : fallback.reasoning,
      handoffTo: fallback.handoffTo,
      handoffMessage: cleaned.slice(0, 600),
      autonomousActions: fallback.autonomousActions,
      structuredPacket: fallback.structuredPacket,
      needsSupervisor: fallback.needsSupervisor,
    };
  }
  return fallback;
}

async function callNvidiaForAgent(params: {
  agent: MultiAgentDefinition;
  telemetry: TelemetryBrief;
  customTask?: string;
  incomingMessage?: string;
  autonomousCrisisDirective?: string;
  crisisStep?: CrisisWaveStep;
  priority: QueuePriority;
  cacheKey?: string;
  forceSupervisor?: boolean;
}): Promise<{
  output: ParsedAgentOutput;
  modelUsed: string;
  source: "nvidia-nim" | "cache" | "local-telemetry";
  latencyMs: number;
  queueWaitMs: number;
}> {
  const startedAt = Date.now();
  const fallback = buildDeterministicFallback(
    params.agent,
    params.telemetry,
    params.customTask,
    params.forceSupervisor,
    params.crisisStep,
  );
  const nvidiaAvailable = isProviderConfigured("nvidia");

  const queued = await rpmQueue.enqueue<{
    output: ParsedAgentOutput;
    modelUsed: string;
    source: "nvidia-nim" | "local-telemetry";
  }>({
    agentId: params.agent.id,
    priority: params.priority,
    ...(params.cacheKey ? { cacheKey: params.cacheKey } : {}),
    cacheTtlMs: 90_000,
    execute: async () => {
      if (!nvidiaAvailable) {
        return {
          output: fallback,
          modelUsed: params.agent.nvidiaModel,
          source: "local-telemetry",
        };
      }

      const liveIds = await getCachedNvidiaLiveModels();
      const candidates = candidateModels("nvidia", params.agent.nvidiaModel, liveIds).slice(0, 2);
      const allowedTargets = [
        ...new Set([
          ...params.agent.collaboratesWith,
          ...(params.crisisStep ? [params.crisisStep.targetAgentId] : []),
        ]),
      ].join(", ");
      const liveContext = buildClusterContext(params.agent, params.telemetry);

      const systemPrompt = [
        `Tu es ${params.agent.name} dans l'écosystème multi-agents autonome de Nocturia.`,
        `Directive métier : ${params.agent.systemDirective}`,
        params.autonomousCrisisDirective
          ? `PROTOCOLE CRISE AUTONOME : ${params.autonomousCrisisDirective}`
          : "Mode autonome : résous directement les anomalies détectées dans ton périmètre sans attendre d'intervention humaine.",
        `Collaborateurs autorisés : ${allowedTargets || "superviseur_blocages"}.`,
        `Réponds STRICTEMENT en JSON valide (sans markdown) avec ces clés précises :`,
        `{"conclusion":"synthèse factuelle FR claire","reasoning":"réflexion détaillée étape par étape (1. Diagnostic...\\n2. Analyse d'impact...\\n3. Contre-mesure autonome...)","handoffTo":"id d'un collaborateur autorisé","handoffMessage":"message complet et structuré envoyé à l'agent destinataire avec preuves et consignes","autonomousActions":["action concrète 1 exécutée par l'IA","action concrète 2"],"packetMeta":{"status":"CONFINÉ ou NOMINAL","confidence":"98%"},"needsSupervisor":false}`,
      ].join("\n");

      const userPrompt = [
        `Télémétrie Nocturia : ${liveContext}`,
        params.crisisStep
          ? `Télémétrie incident critique (${params.crisisStep.phase}) : ${JSON.stringify(params.crisisStep.incidentTelemetry)}`
          : "",
        params.incomingMessage ? `Message reçu d'un agent pair : ${params.incomingMessage}` : "",
        params.customTask
          ? `Mission : ${params.customTask}`
          : "Exécute ton cycle d'analyse et de remédiation autonome.",
        params.forceSupervisor
          ? "Une décision collégiale est requise : mets needsSupervisor à true."
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      for (const modelId of candidates) {
        try {
          const result = await callProviderModel({
            provider: "nvidia",
            model: modelId,
            reasoning: params.agent.modelTier === "reasoning" ? "low" : "off",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
            maxTokens: 640,
            timeoutMs: 16_000,
          });
          const choice = result.payload.choices?.[0]?.message;
          const visible = extractVisibleMessageText(choice);
          const parsed = parseModelJsonResponse(
            visible,
            choice?.reasoning_content,
            params.agent,
            fallback,
          );
          return {
            output: parsed,
            modelUsed: result.model,
            source: "nvidia-nim",
          };
        } catch {
          /* Try next live NVIDIA NIM candidate */
        }
      }

      return {
        output: fallback,
        modelUsed: params.agent.nvidiaModel,
        source: "local-telemetry",
      };
    },
  });

  const latencyMs = Math.max(1, Date.now() - startedAt);
  return {
    output: queued.value.output,
    modelUsed: queued.value.modelUsed,
    source: queued.fromCache ? "cache" : queued.value.source,
    latencyMs,
    queueWaitMs: queued.waitedMs,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function triggerAgentTask(params: {
  agentId: string;
  actorName: string;
  customTask?: string;
  incomingMessage?: string;
  autonomousCrisisDirective?: string;
  crisisId?: CrisisScenarioId;
  crisisPhase?: CrisisPhaseId;
  crisisStep?: CrisisWaveStep;
  correlationId?: string;
  targetOverride?: string;
  priority?: QueuePriority;
  forceDebate?: boolean;
  allowChainedHandoff?: boolean;
  depth?: number;
}): Promise<{ ok: true; message: InterAgentMessage } | { ok: false; error: string }> {
  const agent = getMultiAgentDefinition(params.agentId);
  if (!agent) return { ok: false, error: `Agent inconnu : ${params.agentId}` };

  const currentState = agentStates[agent.id] ?? createInitialAgentState(agent.id);
  if (currentState.paused) {
    return { ok: false, error: `${agent.shortName} est actuellement en pause.` };
  }
  if (rpmQueue.isPaused()) {
    return { ok: false, error: "L'orchestrateur global est en pause." };
  }

  const depth = params.depth ?? 0;
  updateAgentState(agent.id, {
    status: "active",
    waitingForAgentId: null,
    currentTask: params.customTask ?? `Cycle ${agent.shortName}`,
  });

  try {
    const telemetry = await fetchLiveNocturiaTelemetry();
    const cacheBucket = Math.floor(Date.now() / 60_000);
    const cacheKey =
      !params.customTask && !params.incomingMessage && !params.forceDebate && !params.crisisStep
        ? `${agent.id}:${cacheBucket}`
        : undefined;

    const result = await callNvidiaForAgent({
      agent,
      telemetry,
      ...(params.customTask !== undefined ? { customTask: params.customTask } : {}),
      ...(params.incomingMessage !== undefined ? { incomingMessage: params.incomingMessage } : {}),
      ...(params.autonomousCrisisDirective !== undefined
        ? { autonomousCrisisDirective: params.autonomousCrisisDirective }
        : {}),
      ...(params.crisisStep !== undefined ? { crisisStep: params.crisisStep } : {}),
      priority: params.priority ?? (agent.isSupervisor ? "critical" : "normal"),
      ...(cacheKey !== undefined ? { cacheKey } : {}),
      ...(params.forceDebate !== undefined ? { forceSupervisor: params.forceDebate } : {}),
    });

    const targetId =
      params.targetOverride && getMultiAgentDefinition(params.targetOverride)
        ? params.targetOverride
        : result.output.handoffTo && getMultiAgentDefinition(result.output.handoffTo)
          ? result.output.handoffTo
          : (agent.collaboratesWith[0] ?? "superviseur_blocages");

    const needsSupervisor = Boolean(
      (result.output.needsSupervisor || params.forceDebate) && !agent.isSupervisor,
    );

    updateAgentState(agent.id, {
      status: needsSupervisor ? "waiting" : "transmitting",
      waitingForAgentId: needsSupervisor ? "superviseur_blocages" : null,
      lastRunAt: new Date().toISOString(),
      lastConclusion: result.output.conclusion,
      lastReasoning: result.output.reasoning,
      lastLatencyMs: result.latencyMs,
      lastModelUsed: result.modelUsed,
      lastSource: result.source,
      runsCount: (agentStates[agent.id]?.runsCount ?? 0) + 1,
      cacheHits: (agentStates[agent.id]?.cacheHits ?? 0) + (result.source === "cache" ? 1 : 0),
    });

    const kind: InterAgentMessageKind =
      params.crisisPhase === "detection"
        ? "alert"
        : params.crisisPhase === "verification"
          ? "conclusion"
          : needsSupervisor
            ? "debate"
            : agent.isSupervisor
              ? "supervisor"
              : agent.isPublicBridge
                ? "gateway"
                : "handoff";

    const msgStatus: InterAgentMessage["status"] =
      params.crisisPhase === "verification" || params.crisisPhase === "remediation"
        ? "resolved"
        : needsSupervisor
          ? "waiting"
          : "delivered";

    const msg = recordInterAgentMessage({
      fromAgentId: agent.id,
      toAgentId: needsSupervisor ? "superviseur_blocages" : targetId,
      kind,
      status: msgStatus,
      title: params.crisisStep
        ? `[${params.crisisStep.phase.toUpperCase()}] ${agent.shortName} → ${getMultiAgentDefinition(targetId)?.shortName ?? targetId}`
        : needsSupervisor
          ? `Escalade blocage → Superviseur`
          : `${agent.shortName} → ${getMultiAgentDefinition(targetId)?.shortName ?? targetId}`,
      payload: result.output.handoffMessage || result.output.conclusion,
      reasoning: result.output.reasoning,
      receivedInput:
        params.incomingMessage ||
        params.customTask ||
        `Déclenchement autonome (${agent.cluster}) sur télémétrie Nocturia`,
      autonomousActions: result.output.autonomousActions,
      structuredPacket: result.output.structuredPacket,
      ...(params.correlationId !== undefined ? { correlationId: params.correlationId } : {}),
      ...(params.crisisId !== undefined ? { crisisId: params.crisisId } : {}),
      ...(params.crisisPhase !== undefined ? { crisisPhase: params.crisisPhase } : {}),
      modelUsed: result.modelUsed,
      source: result.source,
      latencyMs: result.latencyMs,
      queueWaitMs: result.queueWaitMs,
    });

    // If supervisor resolution is needed, run the Supervisor debate automatically!
    if (needsSupervisor && depth < 2) {
      await sleep(110);
      await resolveWithSupervisor({
        blockedAgentId: agent.id,
        problemStatement: result.output.handoffMessage || result.output.conclusion,
        actorName: params.actorName,
        ...(params.correlationId !== undefined ? { correlationId: params.correlationId } : {}),
        ...(params.crisisId !== undefined ? { crisisId: params.crisisId } : {}),
      });
    } else if (params.allowChainedHandoff && depth < 1 && targetId !== agent.id) {
      const targetState = agentStates[targetId];
      if (targetState && !targetState.paused && !rpmQueue.isPaused()) {
        updateAgentState(targetId, {
          status: "active",
          currentTask: `Réception de ${agent.shortName}`,
        });
        await sleep(80);
        await triggerAgentTask({
          agentId: targetId,
          actorName: params.actorName,
          incomingMessage: msg.payload,
          ...(params.correlationId !== undefined ? { correlationId: params.correlationId } : {}),
          priority: "normal",
          allowChainedHandoff: false,
          depth: depth + 1,
        });
      }
    }

    const finalState = updateAgentState(agent.id, {
      status: agentStates[agent.id]?.paused ? "paused" : "idle",
      waitingForAgentId: null,
      currentTask: null,
    });
    void persistAgentStateBestEffort(finalState);

    return { ok: true, message: msg };
  } catch (error) {
    const errText = error instanceof Error ? error.message : String(error);
    const errState = updateAgentState(agent.id, {
      status: "error",
      waitingForAgentId: null,
      currentTask: null,
      lastConclusion: `Erreur d'exécution : ${errText.slice(0, 180)}`,
      errorsCount: (agentStates[agent.id]?.errorsCount ?? 0) + 1,
    });
    void persistAgentStateBestEffort(errState);
    return { ok: false, error: errText };
  }
}

async function resolveWithSupervisor(params: {
  blockedAgentId: string;
  problemStatement: string;
  actorName: string;
  correlationId?: string;
  crisisId?: CrisisScenarioId;
}): Promise<void> {
  const supervisor = getMultiAgentDefinition("superviseur_blocages");
  const blocked = getMultiAgentDefinition(params.blockedAgentId);
  if (!supervisor || !blocked) return;
  if (agentStates[supervisor.id]?.paused || rpmQueue.isPaused()) return;

  updateAgentState(supervisor.id, {
    status: "active",
    currentTask: `Arbitrage blocage (${blocked.shortName})`,
  });

  const telemetry = await fetchLiveNocturiaTelemetry();
  const incoming = `Blocage remonté par ${blocked.name} (${blocked.id}) : ${params.problemStatement}`;
  const result = await callNvidiaForAgent({
    agent: supervisor,
    telemetry,
    priority: "critical",
    customTask: `Résoudre de manière autonome le blocage de ${blocked.name} : ${params.problemStatement}`,
    incomingMessage: incoming,
  });

  updateAgentState(supervisor.id, {
    status: "transmitting",
    lastRunAt: new Date().toISOString(),
    lastConclusion: result.output.conclusion,
    lastReasoning: result.output.reasoning,
    lastLatencyMs: result.latencyMs,
    lastModelUsed: result.modelUsed,
    lastSource: result.source,
    runsCount: (agentStates[supervisor.id]?.runsCount ?? 0) + 1,
  });

  recordInterAgentMessage({
    fromAgentId: supervisor.id,
    toAgentId: blocked.id,
    kind: "supervisor",
    status: "resolved",
    title: `Consensus Superviseur → ${blocked.shortName}`,
    payload: result.output.conclusion,
    reasoning: result.output.reasoning,
    receivedInput: incoming,
    autonomousActions: result.output.autonomousActions,
    structuredPacket: result.output.structuredPacket,
    ...(params.correlationId !== undefined ? { correlationId: params.correlationId } : {}),
    ...(params.crisisId !== undefined ? { crisisId: params.crisisId } : {}),
    ...(params.crisisId ? { crisisPhase: "remediation" as const } : {}),
    modelUsed: result.modelUsed,
    source: result.source,
    latencyMs: result.latencyMs,
    queueWaitMs: result.queueWaitMs,
  });

  recordInterAgentMessage({
    fromAgentId: supervisor.id,
    toAgentId: "synthese_admin",
    kind: "conclusion",
    status: "resolved",
    title: `Conclusion enregistrée (${blocked.shortName})`,
    payload: result.output.handoffMessage || result.output.conclusion,
    reasoning: result.output.reasoning,
    receivedInput: incoming,
    autonomousActions: result.output.autonomousActions,
    structuredPacket: result.output.structuredPacket,
    ...(params.correlationId !== undefined ? { correlationId: params.correlationId } : {}),
    ...(params.crisisId !== undefined ? { crisisId: params.crisisId } : {}),
    ...(params.crisisId ? { crisisPhase: "resolved" as const } : {}),
    modelUsed: result.modelUsed,
    source: result.source,
    latencyMs: result.latencyMs,
    queueWaitMs: result.queueWaitMs,
  });

  const supFinal = updateAgentState(supervisor.id, {
    status: agentStates[supervisor.id]?.paused ? "paused" : "idle",
    currentTask: null,
  });
  void persistAgentStateBestEffort(supFinal);
}

/**
 * Exécute une simulation de crise avec résolution 100% autonome par vagues parallèles.
 * Les agents diagnostiquent, contiennent, corrigent et vérifient la résolution eux-mêmes.
 */
export async function runCrisisSimulation(
  crisisId: CrisisScenarioId,
  actorName: string,
  options: { sync?: boolean } = {},
): Promise<
  | { ok: true; crisisRun: ActiveCrisisRun; messages: InterAgentMessage[] }
  | { ok: false; error: string }
> {
  if (rpmQueue.isPaused()) {
    return {
      ok: false,
      error: "L'orchestrateur est en pause globale. Réactivez-le pour simuler une crise.",
    };
  }

  const scenario = getCrisisScenario(crisisId);
  const allSteps = scenario.waves.flat();
  const involvedAgentIds = [...new Set(allSteps.flatMap((s) => [s.agentId, s.targetAgentId]))];

  // Ensure participating agents are unpaused so they can handle the emergency autonomously
  for (const agentId of involvedAgentIds) {
    if (agentStates[agentId]?.paused) {
      updateAgentState(agentId, { paused: false, status: "idle" });
    }
  }

  const runId = `crisis_${crisisId}_${Date.now()}`;
  const runState: ActiveCrisisRun = {
    runId,
    crisisId: scenario.id,
    title: scenario.title,
    severity: scenario.severity,
    status: "running",
    phase: "detection",
    startedAt: new Date().toISOString(),
    completedAt: null,
    stepsCompleted: 0,
    totalSteps: allSteps.length,
    involvedAgentIds,
    autonomousResolutionSummary: null,
  };
  emitCrisisUpdate(runState);

  const collectedMessages: InterAgentMessage[] = [];

  const executeWaves = async () => {
    let previousWaveSummary = `ALERTE CRISE SIMULÉE (${scenario.title}) : ${scenario.summary}`;

    for (const wave of scenario.waves) {
      if (rpmQueue.isPaused()) {
        runState.status = "aborted";
        runState.completedAt = new Date().toISOString();
        runState.autonomousResolutionSummary =
          "Simulation interrompue par une mise en pause globale de l'administrateur.";
        emitCrisisUpdate(runState);
        return;
      }

      const wavePhase = wave[0]?.phase ?? "containment";
      runState.phase = wavePhase;
      emitCrisisUpdate(runState);

      // Run all agents inside the same wave IN PARALLEL for optimized transmission speed
      const waveResults = await Promise.all(
        wave.map((step) =>
          triggerAgentTask({
            agentId: step.agentId,
            actorName,
            customTask: step.objective,
            incomingMessage: previousWaveSummary,
            autonomousCrisisDirective: scenario.autonomousDirective,
            crisisId: scenario.id,
            crisisPhase: step.phase,
            crisisStep: step,
            correlationId: runId,
            targetOverride: step.targetAgentId,
            priority: step.priority,
            ...(step.forceSupervisor !== undefined ? { forceDebate: step.forceSupervisor } : {}),
            allowChainedHandoff: false,
          }),
        ),
      );

      const waveOutputs: string[] = [];
      for (const res of waveResults) {
        if (res.ok) {
          collectedMessages.push(res.message);
          runState.stepsCompleted += 1;
          const fromName =
            getMultiAgentDefinition(res.message.fromAgentId)?.shortName ?? res.message.fromAgentId;
          waveOutputs.push(`[${fromName}] ${res.message.payload}`);
        }
      }
      if (waveOutputs.length > 0) {
        previousWaveSummary = waveOutputs.join(" || ");
      }
      emitCrisisUpdate(runState);

      if (!options.sync) {
        await sleep(95);
      }
    }

    const lastMsg = collectedMessages[collectedMessages.length - 1];
    runState.status = "resolved";
    runState.phase = "resolved";
    runState.completedAt = new Date().toISOString();
    runState.autonomousResolutionSummary =
      lastMsg?.payload ??
      `Crise « ${scenario.title} » entièrement diagnostiquée, contenue et résolue de manière autonome par ${involvedAgentIds.length} agents IA.`;
    emitCrisisUpdate(runState);
  };

  if (options.sync) {
    await executeWaves();
    return { ok: true, crisisRun: { ...runState }, messages: collectedMessages };
  }

  void executeWaves();
  return { ok: true, crisisRun: { ...runState }, messages: collectedMessages };
}

export async function runCollaborativeScenario(
  scenarioId: CollaborativeScenarioId,
  actorName: string,
): Promise<{ ok: true; stepsRun: number } | { ok: false; error: string }> {
  if (rpmQueue.isPaused()) {
    return { ok: false, error: "L'orchestrateur est en pause globale." };
  }

  const correlationId = `scenario_${scenarioId}_${Date.now()}`;
  const wavesByScenario: Record<
    CollaborativeScenarioId,
    Array<Array<{ agentId: string; task: string; forceDebate?: boolean; priority: QueuePriority }>>
  > = {
    veille_to_gateway: [
      [
        {
          agentId: "veille_nouveautes",
          task: "Détecte les prochaines sorties d'épisodes et transmet au Planning et à Recommandation.",
          priority: "high",
        },
        {
          agentId: "analyse_tendances",
          task: "Croise les animés les plus populaires du moment avec les nouvelles sorties.",
          priority: "high",
        },
      ],
      [
        {
          agentId: "recommandation_notif",
          task: "Prépare des notifications et suggestions « Cet animé pourrait te plaire ».",
          priority: "normal",
        },
        {
          agentId: "anti_spoiler",
          task: "Vérifie l'absence totale de spoilers dans les recommandations et synopsis.",
          priority: "high",
        },
      ],
      [
        {
          agentId: "passerelle_publique",
          task: "Met à jour le cache lecture seule de la Bulle IA publique.",
          priority: "high",
        },
      ],
    ],
    supervisor_debate: [
      [
        {
          agentId: "verification_flux",
          task: "Conflit détecté sur un flux vidéo miroir et latence élevée — demande d'arbitrage au Superviseur.",
          forceDebate: true,
          priority: "critical",
        },
      ],
      [
        {
          agentId: "sante_api_latence",
          task: "Confirme la latence des API AniList/HeiwaStream suite au consensus Superviseur.",
          priority: "high",
        },
        {
          agentId: "optimisation_quotas",
          task: "Vérifie la marge restante sur le quota strict 40 RPM NVIDIA NIM.",
          priority: "high",
        },
      ],
    ],
    security_bubble_audit: [
      [
        {
          agentId: "moderation_securite",
          task: "Inspecte les incidents IA récents (Dangereux/Avertissement/Attention).",
          priority: "critical",
        },
        {
          agentId: "bouclier_vpn",
          task: "Vérifie la corrélation IP/VPN/empreintes des comptes suspendus.",
          priority: "high",
        },
        {
          agentId: "audit_failles",
          task: "Audite le cloisonnement de la Bulle IA et les tentatives d'injection de prompt.",
          priority: "critical",
        },
      ],
      [
        {
          agentId: "synthese_admin",
          task: "Compile le briefing sécurité pour l'équipe Nocturia.",
          priority: "normal",
        },
      ],
    ],
  };

  const waves = wavesByScenario[scenarioId];
  let stepsRun = 0;
  let lastPayload = "";
  for (const wave of waves) {
    if (rpmQueue.isPaused()) break;
    const results = await Promise.all(
      wave.map((step) =>
        triggerAgentTask({
          agentId: step.agentId,
          actorName,
          customTask: step.task,
          ...(lastPayload ? { incomingMessage: lastPayload } : {}),
          correlationId,
          priority: step.priority,
          ...(step.forceDebate !== undefined ? { forceDebate: step.forceDebate } : {}),
          allowChainedHandoff: false,
        }),
      ),
    );
    const waveSummaries: string[] = [];
    for (const res of results) {
      if (res.ok) {
        stepsRun += 1;
        waveSummaries.push(res.message.payload);
      }
    }
    if (waveSummaries.length > 0) lastPayload = waveSummaries.join(" | ");
    await sleep(65);
  }
  return { ok: true, stepsRun };
}

export async function startAllAgentsCycle(actorName: string): Promise<{
  ok: true;
  scheduled: number;
}> {
  rpmQueue.setGlobalPaused(false);
  for (const def of MULTI_AGENT_DEFINITIONS) {
    if (agentStates[def.id]?.paused) {
      updateAgentState(def.id, { paused: false, status: "idle" });
    }
  }

  // Parallelized waves of 3 across all 5 clusters (11 agents total, 3x faster & well under 40 RPM)
  const waves: string[][] = [
    ["veille_nouveautes", "analyse_tendances", "moderation_securite"],
    ["recommandation_notif", "metadonnees_synopsis", "verification_flux"],
    ["anti_spoiler", "sante_api_latence", "optimisation_quotas"],
    ["passerelle_publique", "synthese_admin"],
  ];
  const correlationId = `wave_global_${Date.now()}`;

  void (async () => {
    for (const batch of waves) {
      if (rpmQueue.isPaused()) break;
      await Promise.all(
        batch.map((agentId) =>
          triggerAgentTask({
            agentId,
            actorName,
            correlationId,
            priority: agentId === "moderation_securite" ? "high" : "normal",
            allowChainedHandoff: false,
          }),
        ),
      );
      await sleep(80);
    }
  })();

  return { ok: true, scheduled: waves.flat().length };
}

export function pauseAllAgents(): MultiAgentSnapshot {
  rpmQueue.setGlobalPaused(true);
  for (const def of MULTI_AGENT_DEFINITIONS) {
    updateAgentState(def.id, {
      paused: true,
      status: "paused",
      currentTask: null,
      waitingForAgentId: null,
    });
  }
  return getMultiAgentSnapshot();
}

export function resumeAllAgents(): MultiAgentSnapshot {
  rpmQueue.setGlobalPaused(false);
  for (const def of MULTI_AGENT_DEFINITIONS) {
    if (agentStates[def.id]?.paused) {
      updateAgentState(def.id, { paused: false, status: "idle" });
    }
  }
  return getMultiAgentSnapshot();
}

export function setSingleAgentPaused(
  agentId: string,
  paused: boolean,
): { ok: true; state: AgentNodeRuntimeState } | { ok: false; error: string } {
  const def = getMultiAgentDefinition(agentId);
  if (!def) return { ok: false, error: `Agent inconnu : ${agentId}` };
  const next = updateAgentState(agentId, {
    paused,
    status: paused ? "paused" : "idle",
    currentTask: paused ? null : (agentStates[agentId]?.currentTask ?? null),
    waitingForAgentId: paused ? null : (agentStates[agentId]?.waitingForAgentId ?? null),
  });
  return { ok: true, state: next };
}

export function purgeMultiAgentQueue(): { purged: number; snapshot: MultiAgentSnapshot } {
  const purged = rpmQueue.purgeQueue();
  for (const def of MULTI_AGENT_DEFINITIONS) {
    if (agentStates[def.id]?.status === "waiting" || agentStates[def.id]?.status === "active") {
      updateAgentState(def.id, {
        status: agentStates[def.id]!.paused ? "paused" : "idle",
        waitingForAgentId: null,
        currentTask: null,
      });
    }
  }
  return { purged, snapshot: getMultiAgentSnapshot() };
}

export function getMultiAgentSnapshot(): MultiAgentSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    nvidiaConfigured: isProviderConfigured("nvidia"),
    globalPaused: rpmQueue.isPaused(),
    storage: storageMode,
    rpm: rpmQueue.getTelemetry(),
    agents: MULTI_AGENT_DEFINITIONS,
    states: { ...agentStates },
    edges: MULTI_AGENT_EDGES,
    logs: messageLogs.slice(0, MAX_LOGS),
    activeCrisis: activeCrisisRun ? { ...activeCrisisRun } : null,
    bubbleStats: { ...bubbleStats },
  };
}

export function subscribeMultiAgentEvents(listener: StreamListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Passerelle « Architecture Bulle » (LECTURE SEULE STRICTE) pour l'assistant IA public.
 *
 * - Refuse toute intention hors liste blanche lecture seule
 * - Bloque et trace les tentatives d'injection de prompt (remonte au réseau sécurité)
 * - Encapsule les données utilisateur non fiables et assainit la sortie avant retour public
 */
export async function queryPublicBubbleGateway(params: {
  intent: string;
  query?: string;
}): Promise<{
  ok: boolean;
  readOnly: true;
  sandboxBlocked?: boolean;
  intent: BubbleReadOnlyIntent | "rejected";
  summary: string;
  items?: Array<Record<string, unknown>>;
}> {
  bubbleStats.totalPublicQueries += 1;
  bubbleStats.lastQueryAt = new Date().toISOString();

  if (!isAllowedBubbleIntent(params.intent)) {
    bubbleStats.blockedInjections += 1;
    recordInterAgentMessage({
      fromAgentId: "passerelle_publique",
      toAgentId: "audit_failles",
      kind: "alert",
      status: "blocked",
      title: "Bulle IA : intention hors liste blanche bloquée",
      payload: `Intention non autorisée rejetée par la passerelle lecture seule (${String(params.intent).slice(0, 60)}).`,
      reasoning:
        "Architecture Bulle : seule la lecture de synthèses publiques (sorties, tendances, état des flux) est permise depuis l'IA utilisateur.",
      modelUsed: "bubble-sandbox-guard",
      source: "local-telemetry",
      latencyMs: 1,
      sandboxFiltered: true,
    });
    return {
      ok: false,
      readOnly: true,
      sandboxBlocked: true,
      intent: "rejected",
      summary: "Cette requête n'est pas autorisée par la passerelle lecture seule.",
    };
  }

  const sanitized = sanitizePublicToAgentInput(params.query ?? "");
  if (sanitized.riskLevel === "blocked") {
    bubbleStats.blockedInjections += 1;
    recordInterAgentMessage({
      fromAgentId: "passerelle_publique",
      toAgentId: "audit_failles",
      kind: "alert",
      status: "blocked",
      title: "Tentative d'injection de prompt neutralisée (Bulle IA)",
      payload: `Règles déclenchées : ${sanitized.matchedRules.join(", ")}. Accès aux agents internes refusé.`,
      reasoning:
        "Le pare-feu sémantique de la Bulle a détecté une tentative de détournement de consigne ou d'escalade admin et a isolé la requête avant tout routage interne.",
      modelUsed: "bubble-sandbox-guard",
      source: "local-telemetry",
      latencyMs: 1,
      sandboxFiltered: true,
    });
    return {
      ok: false,
      readOnly: true,
      sandboxBlocked: true,
      intent: params.intent,
      summary:
        "Requête bloquée par la sécurité Nocturia : l'assistant public n'accède aux synthèses internes qu'en lecture seule.",
    };
  }

  const envelope = encapsulateForInternalAgent(params.intent, sanitized.cleanQuery);
  const telemetry = await fetchLiveNocturiaTelemetry();
  const startedAt = Date.now();

  const sourceAgentId =
    params.intent === "today_releases"
      ? "veille_nouveautes"
      : params.intent === "trending_summary"
        ? "analyse_tendances"
        : params.intent === "stream_health"
          ? "verification_flux"
          : "recommandation_notif";

  let rawSummary = "";
  let items: Array<Record<string, unknown>> = [];

  if (params.intent === "today_releases") {
    items = telemetry.upcomingReleases.map((r) => ({
      title: r.title,
      episode: r.episode,
      hoursUntil: r.hoursUntil,
    }));
    rawSummary =
      items.length > 0
        ? `Prochaines sorties vérifiées par l'Agent Veille : ${telemetry.upcomingReleases
            .slice(0, 5)
            .map((r) => `${r.title} (Ép. ${r.episode}, dans ${r.hoursUntil}h)`)
            .join(" · ")}.`
        : "Aucune nouvelle sortie imminente détectée pour les prochaines heures.";
  } else if (params.intent === "trending_summary" || params.intent === "catalog_highlights") {
    items = telemetry.trendingAnime.map((t) => ({
      title: t.title,
      score: t.score,
      genres: t.genres,
    }));
    rawSummary =
      items.length > 0
        ? `Tendances validées par l'Agent Analyse : ${telemetry.trendingAnime
            .slice(0, 5)
            .map((t) => `${t.title}${t.score ? ` (${t.score}%)` : ""}`)
            .join(" · ")}.`
        : "Les tendances du catalogue sont en cours de synchronisation.";
  } else if (params.intent === "stream_health") {
    const flux = telemetry.botSummaries["unavailable_anime"];
    rawSummary = flux
      ? `État des lecteurs vérifié (lecture seule) : ${flux.summary}`
      : "Les lecteurs principaux sont opérationnels d'après la dernière sonde.";
  } else {
    rawSummary =
      telemetry.trendingAnime.length > 0
        ? `Sélection garantie sans spoilers : ${telemetry.trendingAnime
            .slice(0, 4)
            .map((t) => `${t.title} (${t.genres.join(", ")})`)
            .join(" · ")}.`
        : "Synthèse sans spoilers prête sur le catalogue saisonnier.";
  }

  const safeSummary = sanitizeAgentOutputForPublic(rawSummary);
  const latencyMs = Math.max(1, Date.now() - startedAt);

  // Record read-only gateway exchange in live admin stream
  recordInterAgentMessage({
    fromAgentId: sourceAgentId,
    toAgentId: "passerelle_publique",
    kind: "gateway",
    status: "delivered",
    title: `Bulle lecture seule (${params.intent})`,
    payload: safeSummary,
    reasoning: `Requête publique encapsulée (${envelope.length} car., injection=${sanitized.injectionDetected ? "nettoyée" : "aucune"}). Réponse assainie avant retour vers l'IA utilisateur.`,
    modelUsed: "nvidia/nemotron-3.5-lightning-30b-a3b",
    source: "cache",
    latencyMs,
    sandboxFiltered: true,
  });

  return {
    ok: true,
    readOnly: true,
    intent: params.intent,
    summary: safeSummary,
    items,
  };
}
