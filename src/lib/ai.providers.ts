/**
 * Nocturia — appels aux fournisseurs IA (Groq et NVIDIA Build).
 *
 * Les deux services exposent une API compatible OpenAI, seules l'URL, la clé
 * et les paramètres de raisonnement changent. Les clés restent côté serveur.
 */
import {
  findModel,
  reasoningProfile,
  type DirectProviderId,
  type ReasoningLevel,
} from "./ai.catalog";

export const PROVIDER_URLS: Record<DirectProviderId, string> = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  nvidia: "https://integrate.api.nvidia.com/v1/chat/completions",
};

export const PROVIDER_LABELS: Record<DirectProviderId, string> = {
  groq: "Groq",
  nvidia: "NVIDIA Build",
};

export function providerLabel(provider: DirectProviderId): string {
  return PROVIDER_LABELS[provider];
}

function env(): Record<string, string | undefined> {
  return (typeof process !== "undefined" ? process.env : {}) as Record<string, string | undefined>;
}

export function getProviderKey(provider: DirectProviderId): string | undefined {
  const e = env();
  if (provider === "groq") {
    return e["GROQ_API_KEY"] || e["VITE_GROQ_API_KEY"] || e["GROQ_KEY"] || undefined;
  }
  return (
    e["NVIDIA_API_KEY"] ||
    e["NVIDIA_NIM_API_KEY"] ||
    e["VITE_NVIDIA_API_KEY"] ||
    e["NVIDIA_BUILD_API_KEY"] ||
    undefined
  );
}

/** Fournisseurs IA actifs (NVIDIA Build en priorité, Groq en secours). */
export function getAvailableProviders(): DirectProviderId[] {
  const list: DirectProviderId[] = [];
  if (getProviderKey("nvidia")) list.push("nvidia");
  if (getProviderKey("groq")) list.push("groq");
  return list;
}

export function isProviderConfigured(provider: DirectProviderId): boolean {
  return Boolean(getProviderKey(provider));
}

export interface ProviderToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ProviderMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ProviderToolCall[];
  tool_call_id?: string;
}

export interface ProviderUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export interface ProviderResponse {
  choices?: {
    message?: {
      role?: string;
      content?: string | null;
      reasoning_content?: string | null;
      tool_calls?: ProviderToolCall[];
    };
  }[];
  usage?: ProviderUsage;
  error?: { message?: string };
  detail?: string;
}

/**
 * Extrait le texte visible d'un message IA en retirant d'éventuels blocs <think>...</think>
 * émis par des modèles de raisonnement.
 */
export function extractVisibleMessageText(
  message?: { content?: string | null; reasoning_content?: string | null } | null,
): string {
  const raw = typeof message?.content === "string" ? message.content : "";
  if (!raw) return "";
  const withoutClosedThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (withoutClosedThink) return withoutClosedThink;
  return raw.replace(/<think>[\s\S]*/gi, "").trim();
}

export interface ProviderCallInput {
  provider: DirectProviderId;
  model: string;
  reasoning: ReasoningLevel;
  messages: ProviderMessage[];
  tools?: unknown;
  maxTokens?: number | null;
  timeoutMs?: number;
}

export interface ProviderCallResult {
  payload: ProviderResponse;
  provider: DirectProviderId;
  model: string;
}

const QUOTA_ERROR = /(429|rate limit|rate_limit|too many requests|quota|credits|402)/i;
/**
 * Modèle inutilisable chez ce fournisseur. NVIDIA répond 410 Gone avec une date
 * de fin de vie quand un modèle est retiré : c'est le cas le plus fréquent.
 */
const MODEL_UNAVAILABLE =
  /(410|decommission|de-commission|not found|does not exist|no longer supported|unsupported model|invalid model|model_not_found|not supported|404|end of life|end-of-life|\beol\b|retired|deprecat)/i;

/** Quota / limite de débit : inutile d'insister, il faut changer de fournisseur. */
export function isQuotaError(message: string): boolean {
  return QUOTA_ERROR.test(message);
}

/** Modèle retiré ou inconnu : on essaie le suivant chez le même fournisseur. */
export function isModelUnavailableError(message: string): boolean {
  return MODEL_UNAVAILABLE.test(message);
}

/**
 * Liste des modèles réellement servis par le fournisseur.
 *
 * Indispensable pour NVIDIA : le catalogue change souvent et un modèle retiré
 * répond 410 Gone. On interroge donc `GET /v1/models` (cache 10 min) pour ne
 * proposer et n'essayer que des identifiants encore vivants.
 */
const modelsCache = new Map<DirectProviderId, { at: number; ids: string[] }>();
const MODELS_TTL_MS = 10 * 60 * 1000;

export async function listProviderModels(
  provider: DirectProviderId,
  timeoutMs = 12_000,
): Promise<string[]> {
  const cached = modelsCache.get(provider);
  if (cached && Date.now() - cached.at < MODELS_TTL_MS) return cached.ids;

  const key = getProviderKey(provider);
  if (!key) return cached?.ids ?? [];

  const url = PROVIDER_URLS[provider].replace(/\/chat\/completions$/, "/models");
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return cached?.ids ?? [];
    const payload = (await response.json()) as { data?: { id?: unknown }[] };
    const ids = (payload.data ?? [])
      .map((entry) => entry?.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    if (ids.length > 0) modelsCache.set(provider, { at: Date.now(), ids });
    return ids;
  } catch {
    return cached?.ids ?? [];
  }
}
export async function callProviderModel(input: ProviderCallInput): Promise<ProviderCallResult> {
  const key = getProviderKey(input.provider);
  if (!key) {
    throw new Error(`${PROVIDER_LABELS[input.provider]} n'est pas configuré : clé API absente.`);
  }

  const info = findModel(input.model);
  const profile = reasoningProfile(input.reasoning);
  const base: Record<string, unknown> = {
    model: input.model,
    messages: input.messages,
    temperature: profile.temperature,
    stream: false,
  };
  if (
    typeof input.maxTokens === "number" &&
    Number.isFinite(input.maxTokens) &&
    input.maxTokens > 0
  ) {
    base["max_tokens"] = Math.max(64, Math.floor(input.maxTokens));
  }
  if (input.tools && info?.tools !== false) {
    base["tools"] = input.tools;
    base["tool_choice"] = "auto";
  }

  const withReasoning = input.reasoning !== "off" && info?.reasoning === true;
  const body: Record<string, unknown> = withReasoning
    ? { ...base, reasoning_effort: input.reasoning }
    : base;

  const send = async (payloadBody: Record<string, unknown>) => {
    const response = await fetch(PROVIDER_URLS[input.provider], {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(payloadBody),
      signal: AbortSignal.timeout(input.timeoutMs ?? 45_000),
    });
    const raw = await response.text().catch(() => "");
    let payload: ProviderResponse = {};
    try {
      payload = JSON.parse(raw) as ProviderResponse;
    } catch {
      payload = {};
    }
    return { response, payload, raw };
  };

  let result = await send(body);
  // Certains modèles NVIDIA refusent `reasoning_effort` : on réessaie sans.
  if (
    !result.response.ok &&
    withReasoning &&
    (result.response.status === 400 || result.response.status === 422)
  ) {
    const fallbackBody = { ...base };
    result = await send(fallbackBody);
  }

  if (!result.response.ok) {
    const detail =
      result.payload.error?.message ??
      result.payload.detail ??
      (result.raw ? result.raw.replace(/\s+/g, " ").slice(0, 220) : "") ??
      `HTTP ${result.response.status}`;
    throw new Error(
      `${PROVIDER_LABELS[input.provider]} ${result.response.status}: ${detail || `HTTP ${result.response.status}`}`,
    );
  }

  return { payload: result.payload, provider: input.provider, model: input.model };
}
