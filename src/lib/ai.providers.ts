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

/** Fournisseurs réellement utilisables (clé présente dans l'environnement). */
export function getAvailableProviders(): DirectProviderId[] {
  return (["groq", "nvidia"] as DirectProviderId[]).filter((provider) =>
    Boolean(getProviderKey(provider)),
  );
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

export interface ProviderResponse {
  choices?: {
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: ProviderToolCall[];
    };
  }[];
  error?: { message?: string };
}

export interface ProviderCallInput {
  provider: DirectProviderId;
  model: string;
  reasoning: ReasoningLevel;
  messages: ProviderMessage[];
  tools?: unknown;
  timeoutMs?: number;
}

export interface ProviderCallResult {
  payload: ProviderResponse;
  provider: DirectProviderId;
  model: string;
}

const QUOTA_ERROR = /(429|rate limit|rate_limit|too many requests|quota|credits|402)/i;
const MODEL_UNAVAILABLE =
  /(decommission|de-commission|not found|does not exist|no longer supported|unsupported model|invalid model|model_not_found|not supported|404)/i;

/** Quota / limite de débit : inutile d'insister, il faut changer de fournisseur. */
export function isQuotaError(message: string): boolean {
  return QUOTA_ERROR.test(message);
}

/** Modèle retiré ou inconnu : on essaie le suivant chez le même fournisseur. */
export function isModelUnavailableError(message: string): boolean {
  return MODEL_UNAVAILABLE.test(message);
}

/**
 * Appelle un modèle précis. Le niveau de réflexion ajuste la longueur de
 * réponse, la température et, si le modèle le gère, `reasoning_effort`.
 */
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
    max_tokens: profile.maxTokens,
    stream: false,
  };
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
    const payload = (await response.json().catch(() => ({}))) as ProviderResponse;
    return { response, payload };
  };

  let result = await send(body);
  // Certains modèles NVIDIA refusent `reasoning_effort` : on réessaie sans.
  if (!result.response.ok && withReasoning && result.response.status === 400) {
    const fallbackBody = { ...base };
    result = await send(fallbackBody);
  }

  if (!result.response.ok) {
    const detail = result.payload.error?.message ?? `HTTP ${result.response.status}`;
    throw new Error(`${PROVIDER_LABELS[input.provider]} ${result.response.status}: ${detail}`);
  }

  return { payload: result.payload, provider: input.provider, model: input.model };
}
