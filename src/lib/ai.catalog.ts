/**
 * Nocturia — catalogue des modèles IA et logique du mode « Auto ».
 *
 * Module volontairement pur (aucun secret, aucune dépendance Node) : il est
 * importé à la fois par le serveur (routage des requêtes) et par l'interface
 * (sélecteurs de modèle / niveau de réflexion).
 */

export type ProviderId = "auto" | "groq" | "nvidia";
export type DirectProviderId = "groq" | "nvidia";
export type ReasoningLevel = "off" | "low" | "medium" | "high";

export interface AiModelInfo {
  id: string;
  label: string;
  provider: DirectProviderId;
  blurb: string;
  /** Le modèle accepte les appels d'outils (recherche, fiche, compte). */
  tools: boolean;
  /** Le modèle accepte un paramètre de réflexion. */
  reasoning: boolean;
  /** Modèle léger, adapté aux petites questions. */
  fast: boolean;
}

export const AI_MODELS: AiModelInfo[] = [
  {
    id: "llama-3.3-70b-versatile",
    label: "Llama 3.3 70B",
    provider: "groq",
    blurb: "Polyvalent et très rapide",
    tools: true,
    reasoning: false,
    fast: false,
  },
  {
    id: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B",
    provider: "groq",
    blurb: "Raisonnement, outils, réponses posées",
    tools: true,
    reasoning: true,
    fast: false,
  },
  {
    id: "llama-3.1-8b-instant",
    label: "Llama 3.1 8B Instant",
    provider: "groq",
    blurb: "Ultra rapide, petites questions",
    tools: true,
    reasoning: false,
    fast: true,
  },
  {
    id: "qwen/qwen3-32b",
    label: "Qwen 3 32B",
    provider: "groq",
    blurb: "Bon équilibre analyse / vitesse",
    tools: true,
    reasoning: true,
    fast: false,
  },
  {
    id: "nvidia/nemotron-3.5-lightning-30b-a3b",
    label: "Nemotron 3.5 Lightning",
    provider: "nvidia",
    blurb: "Ultra rapide, idéal pour discuter sans attente",
    tools: true,
    reasoning: false,
    fast: true,
  },
  {
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    label: "Nemotron 3 Nano",
    provider: "nvidia",
    blurb: "Rapide et polyvalent, hébergé par NVIDIA",
    tools: true,
    reasoning: true,
    fast: true,
  },
  {
    id: "meta/llama-3.3-70b-instruct",
    label: "Llama 3.3 70B (NVIDIA)",
    provider: "nvidia",
    blurb: "Précis sur les outils et recommandations",
    tools: true,
    reasoning: false,
    fast: false,
  },
  {
    id: "meta/llama-3.1-8b-instruct",
    label: "Llama 3.1 8B (NVIDIA)",
    provider: "nvidia",
    blurb: "Léger et réactif",
    tools: true,
    reasoning: false,
    fast: true,
  },
  {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    label: "Nemotron 3 Ultra",
    provider: "nvidia",
    blurb: "Analyse poussée, recommandations fines",
    tools: true,
    reasoning: true,
    fast: false,
  },
  {
    id: "mistralai/mistral-large-4-1t-a52b",
    label: "Mistral Large 4",
    provider: "nvidia",
    blurb: "Rédaction et synthèse soignées",
    tools: true,
    reasoning: false,
    fast: false,
  },
];

export interface ReasoningOption {
  id: ReasoningLevel;
  label: string;
  hint: string;
  maxTokens: number;
  temperature: number;
}

export const REASONING_LEVELS: ReasoningOption[] = [
  {
    id: "off",
    label: "Direct",
    hint: "Réponse immédiate, sans détour",
    maxTokens: 2048,
    temperature: 0.7,
  },
  {
    id: "low",
    label: "Léger",
    hint: "Un peu de recul, reste rapide",
    maxTokens: 4096,
    temperature: 0.6,
  },
  {
    id: "medium",
    label: "Standard",
    hint: "Analyse équilibrée",
    maxTokens: 8192,
    temperature: 0.5,
  },
  {
    id: "high",
    label: "Approfondi",
    hint: "Analyse poussée, plus lent",
    maxTokens: 16384,
    temperature: 0.35,
  },
];

export const PROVIDER_OPTIONS: { id: ProviderId; label: string; hint: string }[] = [
  { id: "nvidia", label: "NVIDIA Build", hint: "Rapide, 40 requêtes/minute, sans attente" },
  {
    id: "auto",
    label: "Auto",
    hint: "NVIDIA Build pour les réponses et l'analyse",
  },
  { id: "groq", label: "Groq", hint: "Fournisseur de secours" },
];

export const DEFAULT_PROVIDER: ProviderId = "nvidia";
export const DEFAULT_REASONING: ReasoningLevel = "off";

/** Modèles utilisés quand l'utilisateur laisse le choix automatique. */
export const AUTO_GROQ_MODEL = "llama-3.3-70b-versatile";
export const AUTO_NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

/** Seuils du mode Auto : en dessous, on reste sur Groq. */
export const AUTO_SMALL_MAX_CHARS = 220;
export const AUTO_SMALL_MAX_TURNS = 8;

const HEAVY_INTENT =
  /(analyse|analyser|compare|comparer|explique|expliquer|r[ée]sume|r[ée]sumer|d[ée]taille|d[ée]tailler|pourquoi|recommand|conseille|classement|palmar[èe]s|top\s*\d+|liste|plan|strat[ée]gie)/i;

export function modelsForProvider(provider: DirectProviderId): AiModelInfo[] {
  return AI_MODELS.filter((model) => model.provider === provider);
}

export function findModel(id: string | null | undefined): AiModelInfo | undefined {
  if (!id) return undefined;
  return AI_MODELS.find((model) => model.id === id);
}

export function normalizeProvider(value: unknown): ProviderId {
  return value === "groq" || value === "nvidia" || value === "auto" ? value : DEFAULT_PROVIDER;
}

export function normalizeReasoning(value: unknown): ReasoningLevel {
  return value === "off" || value === "low" || value === "medium" || value === "high"
    ? value
    : DEFAULT_REASONING;
}

export function reasoningProfile(level: ReasoningLevel): ReasoningOption {
  return REASONING_LEVELS.find((option) => option.id === level) ?? REASONING_LEVELS[1]!;
}

export function otherProvider(provider: DirectProviderId): DirectProviderId {
  return provider === "groq" ? "nvidia" : "groq";
}

/**
 * Une « petite requête » : question courte, conversation courte et pas
 * d'intention lourde (analyse, comparaison, recommandation…).
 */
export function isAutoSmallRequest(lastUserMessage: string, turns: number): boolean {
  const text = lastUserMessage.trim();
  if (text.length === 0) return true;
  if (text.length > AUTO_SMALL_MAX_CHARS) return false;
  if (turns > AUTO_SMALL_MAX_TURNS) return false;
  return !HEAVY_INTENT.test(text);
}

export type PlanReason = "manuel" | "auto-petite" | "auto-volumineuse" | "repli";

export interface AiPlan {
  provider: DirectProviderId;
  model: string;
  reasoning: ReasoningLevel;
  reason: PlanReason;
  requestedProvider: ProviderId;
}

export interface PlanInput {
  provider?: unknown;
  model?: unknown;
  reasoning?: unknown;
  lastUserMessage: string;
  turns: number;
  /** Fournisseurs réellement configurés (clé présente). */
  available: DirectProviderId[];
}

/**
 * Choisit le fournisseur et le modèle :
 *  - mode manuel : le fournisseur demandé (repli si sa clé manque) ;
 *  - mode Auto : Groq pour une petite requête, NVIDIA dès que la demande
 *    devient volumineuse — et bascule d'un fournisseur à l'autre si besoin.
 */
export function resolvePlan(input: PlanInput): AiPlan {
  const requested = normalizeProvider(input.provider);
  const reasoning = normalizeReasoning(input.reasoning);
  const available: DirectProviderId[] = input.available.length > 0 ? input.available : ["nvidia"];

  let provider: DirectProviderId;
  let reason: PlanReason;

  if (requested === "auto") {
    const small = isAutoSmallRequest(input.lastUserMessage, input.turns);
    const preferred: DirectProviderId = small ? "groq" : "nvidia";
    provider = available.includes(preferred) ? preferred : available[0]!;
    reason = small ? "auto-petite" : "auto-volumineuse";
  } else {
    provider = requested;
    reason = "manuel";
    if (!available.includes(provider)) {
      provider = available[0]!;
      reason = "repli";
    }
  }

  const explicit = findModel(typeof input.model === "string" ? input.model : undefined);
  const fallbackModel = provider === "groq" ? AUTO_GROQ_MODEL : AUTO_NVIDIA_MODEL;
  const model = explicit && explicit.provider === provider ? explicit.id : fallbackModel;

  return { provider, model, reasoning, reason, requestedProvider: requested };
}

/** Ordre des modèles à essayer chez un même fournisseur. */
export const MODEL_FALLBACKS: Record<DirectProviderId, string[]> = {
  groq: [
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-120b",
    "llama-3.1-8b-instant",
    "qwen/qwen3-32b",
  ],
  nvidia: [
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    "meta/llama-3.3-70b-instruct",
    "meta/llama-3.1-8b-instruct",
    "mistralai/mistral-large-4-1t-a52b",
    "nvidia/nemotron-3-ultra-550b-a55b",
  ],
};

/** Identifiants qui ne sont pas des modèles de conversation. */
const NON_CHAT_MODEL =
  /(embed|rerank|retriev|guard|safety|moderation|parse|ocr|asr|whisper|tts|audio|diffusion|image|vision|vlm|-vl-|-vl$|clip|deplot|kosmos|reward|bge-|nemoretriever)/i;

export function isChatModelId(id: string): boolean {
  return typeof id === "string" && id.length > 0 && !NON_CHAT_MODEL.test(id);
}

/** Familles de modèles NVIDIA classées par intérêt (vitesse + outils) pour Nocturia. */
const NVIDIA_PRIORITY = [
  /nemotron-3\.5-lightning/i,
  /nemotron-3-nano/i,
  /nemotron/i,
  /llama-3\.3/i,
  /llama-3\.1-8b/i,
  /llama-4/i,
  /llama-3\.1/i,
  /qwen/i,
  /mistral/i,
  /deepseek/i,
  /gpt-oss/i,
  /gemma/i,
  /mixtral/i,
  /phi/i,
];

/** Trie les identifiants NVIDIA : les familles utiles d'abord. */
export function rankNvidiaModels(ids: string[]): string[] {
  return ids
    .map((id, index) => {
      const rank = NVIDIA_PRIORITY.findIndex((pattern) => pattern.test(id));
      return { id, index, rank: rank === -1 ? NVIDIA_PRIORITY.length : rank };
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.id);
}

/** Transforme `meta/llama-3.3-70b-instruct` en libellé lisible. */
export function humanizeModelId(id: string): string {
  const base = id.split("/").pop() ?? id;
  return base
    .replace(/[-_]+/g, " ")
    .replace(/\b([a-z])/g, (match) => match.toUpperCase())
    .replace(/\b(b|bw|instruct|chat)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Liste des modèles réellement servis par le fournisseur (réponse `/v1/models`).
 * Les identifiants connus gardent leurs libellés soignés.
 */
export function liveModels(provider: DirectProviderId, ids: string[]): AiModelInfo[] {
  const chat =
    provider === "nvidia" ? rankNvidiaModels(ids.filter(isChatModelId)) : ids.filter(isChatModelId);
  return chat.map((id) => {
    const curated = AI_MODELS.find((model) => model.id === id);
    if (curated) return curated;
    return {
      id,
      label: humanizeModelId(id),
      provider,
      blurb: provider === "nvidia" ? "Hébergé par NVIDIA Build" : "Servi par Groq",
      tools: true,
      reasoning: /(reason|think|r1|qwq|oss|nemotron|deepseek)/i.test(id),
      fast: /(instant|8b|mini|small|flash|lightning)/i.test(id),
    };
  });
}

/**
 * Catalogue effectif d'un fournisseur : on garde les entrées soignées qui
 * existent encore, puis on ajoute les modèles vivants non répertoriés.
 * Si la liste réelle est indisponible, on retombe sur le catalogue statique.
 */
export function mergeModels(provider: DirectProviderId, liveIds: string[]): AiModelInfo[] {
  const curated = AI_MODELS.filter((model) => model.provider === provider);
  if (liveIds.length === 0) return curated;
  const live = liveModels(provider, liveIds);
  const liveIdsSet = new Set(live.map((model) => model.id));
  const kept = curated.filter((model) => liveIdsSet.has(model.id));
  const extras = live.filter((model) => !curated.some((entry) => entry.id === model.id));
  return [...kept, ...extras].slice(0, 12);
}

/**
 * Chaîne d'essais pour un fournisseur : le modèle voulu, puis les modèles
 * vivants, puis les identifiants connus. Un modèle retiré (410 Gone) est
 * ainsi évité d'emblée quand la liste réelle est disponible.
 */
export function candidateModels(
  provider: DirectProviderId,
  preferred: string,
  liveIds: string[],
): string[] {
  const chat =
    provider === "nvidia"
      ? rankNvidiaModels(liveIds.filter(isChatModelId))
      : liveIds.filter(isChatModelId);
  const curated = MODEL_FALLBACKS[provider];
  const first =
    chat.length === 0 || chat.includes(preferred)
      ? preferred
      : (curated.find((model) => chat.includes(model)) ?? chat[0]!);
  const rest = provider === "nvidia" ? [...chat, ...curated] : [...curated, ...chat];
  return [first, ...rest].filter(
    (model, index, list) =>
      typeof model === "string" && model.length > 0 && list.indexOf(model) === index,
  );
}
