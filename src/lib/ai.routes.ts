import { getSessionFromRequest } from "./auth.server";
import {
  AI_MODELS,
  DEFAULT_PROVIDER,
  DEFAULT_REASONING,
  PROVIDER_OPTIONS,
  REASONING_LEVELS,
  mergeModels,
} from "./ai.catalog";
import { getAvailableProviders, isProviderConfigured, listProviderModels } from "./ai.providers";
import {
  AI_MODEL,
  getActiveModel,
  getGroqKey,
  loadAccountSnapshot,
  runAgent,
  type AiEvent,
} from "./ai.server";
import { getAnimeInsight, getRecommendations } from "./ai.insights.server";
import type { AnimeInsightInput, TasteItem } from "./ai.insight.types";

const NO_STORE = "no-store, no-cache, must-revalidate";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": NO_STORE },
  });
}

/** Temps de rechargement minimum entre deux requêtes pour préserver le quota Groq. */
export const AI_COOLDOWN_MS = 8_000;

/** Limite simple en mémoire pour protéger la clé Groq. */
const buckets = new Map<string, { count: number; resetAt: number }>();
const lastRequestAt = new Map<string, number>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 8;

function clientKey(request: Request): string {
  const session = getSessionFromRequest(request);
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return session?.discordId ?? forwarded.split(",")[0]?.trim() ?? "anon";
}

function cooldownRemainingMs(key: string): number {
  const previous = lastRequestAt.get(key);
  if (!previous) return 0;
  return Math.max(0, AI_COOLDOWN_MS - (Date.now() - previous));
}

function touchCooldown(key: string): void {
  const now = Date.now();
  lastRequestAt.set(key, now);
  if (lastRequestAt.size > 2000) {
    for (const [entryKey, ts] of lastRequestAt) {
      if (now - ts > AI_COOLDOWN_MS * 4) lastRequestAt.delete(entryKey);
    }
  }
}

function rateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  if (buckets.size > 2000) {
    for (const [entryKey, value] of buckets) if (value.resetAt < now) buckets.delete(entryKey);
  }
  return bucket.count > MAX_PER_WINDOW;
}

interface ChatBody {
  messages?: { role?: unknown; content?: unknown }[];
  /** "auto" | "groq" | "nvidia" */
  provider?: unknown;
  /** Identifiant de modèle du catalogue. */
  model?: unknown;
  /** "off" | "low" | "medium" | "high" */
  reasoning?: unknown;
}

function parseHistory(body: ChatBody): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(body.messages)) return [];
  return body.messages
    .filter((message) => message && (message.role === "user" || message.role === "assistant"))
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: typeof message.content === "string" ? message.content : "",
    }))
    .filter((message) => message.content.trim().length > 0)
    .slice(-16);
}

async function handleChat(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);

  const session = getSessionFromRequest(request);
  if (session) {
    const { getOptionalSupabaseServer } = await import("./supabase.server");
    const supabase = getOptionalSupabaseServer();
    if (supabase) {
      const { data } = await supabase
        .from("users")
        .select("is_banned")
        .eq("discord_id", session.discordId)
        .maybeSingle();
      if (data?.is_banned) return json({ ok: false, error: "ACCOUNT_BANNED" }, 403);
    }
  }

  const key = clientKey(request);
  const remainingMs = cooldownRemainingMs(key);
  if (remainingMs > 0) {
    const seconds = Math.ceil(remainingMs / 1000);
    return new Response(
      JSON.stringify({
        ok: false,
        error: `Temps de rechargement en cours (${seconds} s) pour préserver Groq.`,
        retryAfterMs: remainingMs,
        cooldownMs: AI_COOLDOWN_MS,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": NO_STORE,
          "Retry-After": String(seconds),
        },
      },
    );
  }

  if (rateLimited(key)) {
    return json(
      {
        ok: false,
        error: "Trop de requêtes sur une courte durée. Patiente un instant avant de relancer.",
        retryAfterMs: AI_COOLDOWN_MS,
        cooldownMs: AI_COOLDOWN_MS,
      },
      429,
    );
  }

  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return json({ ok: false, error: "Corps de requête invalide" }, 400);
  }

  const history = parseHistory(body);
  const lastMessage = history[history.length - 1];
  if (!lastMessage || lastMessage.role !== "user") {
    return json({ ok: false, error: "Aucun message utilisateur" }, 400);
  }
  if (lastMessage.content.length > 4000) {
    return json({ ok: false, error: "Message trop long (4000 caractères max)" }, 413);
  }

  touchCooldown(key);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: AiEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };
      try {
        await runAgent(request, history, send, {
          provider: "groq",
          reasoning: "low",
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        console.error("[AI] Échec de l'assistant:", detail);
        const lower = detail.toLowerCase();
        let message = "L'assistant est momentanément indisponible. Réessaie dans un instant.";
        if (lower.includes("401") || lower.includes("invalid api key")) {
          message =
            "La clé Groq est refusée. Vérifie GROQ_API_KEY dans les variables d'environnement.";
        } else if (
          lower.includes("429") ||
          lower.includes("rate limit") ||
          lower.includes("quota")
        ) {
          message =
            "La limite temporaire de Groq est atteinte. Patiente quelques secondes avant de relancer.";
        } else if (lower.includes("403")) {
          message = "Accès refusé par Groq (403).";
        } else if (lower.includes("decommission") || lower.includes("model")) {
          message = "Le modèle Groq est en cours de mise à jour. Réessaie dans un instant.";
        } else if (lower.includes("timeout") || lower.includes("aborted")) {
          message = "Groq met trop de temps à répondre. Réessaie avec une question plus courte.";
        }
        send({ type: "error", message, detail: detail.slice(0, 300) });
        send({ type: "done" });
      } finally {
        touchCooldown(key);
        closed = true;
        try {
          controller.close();
        } catch {
          /* déjà fermé */
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": NO_STORE,
      "X-Accel-Buffering": "no",
    },
  });
}

/* ------------------------------------------------- Analyses et recommandations */

/** Limiteur dédié : les analyses partent aussi en arrière-plan, il reste souple. */
const insightBuckets = new Map<string, { count: number; resetAt: number }>();
const INSIGHT_WINDOW_MS = 60_000;
const INSIGHT_MAX_PER_WINDOW = 30;

function insightRateLimited(request: Request): boolean {
  const session = getSessionFromRequest(request);
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const key = `insight:${session?.discordId ?? forwarded.split(",")[0]?.trim() ?? "anon"}`;
  const now = Date.now();
  const bucket = insightBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    insightBuckets.set(key, { count: 1, resetAt: now + INSIGHT_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  if (insightBuckets.size > 2000) {
    for (const [entryKey, value] of insightBuckets)
      if (value.resetAt < now) insightBuckets.delete(entryKey);
  }
  return bucket.count > INSIGHT_MAX_PER_WINDOW;
}

function optionalText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function optionalNumber(value: unknown): number | null {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

interface InsightBody {
  anime?: {
    animeId?: unknown;
    title?: unknown;
    genres?: unknown;
    synopsis?: unknown;
    episodes?: unknown;
    year?: unknown;
    score?: unknown;
    studio?: unknown;
    format?: unknown;
    status?: unknown;
  };
  force?: unknown;
}

async function handleInsight(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);
  if (insightRateLimited(request)) {
    return json({ ok: false, error: "Trop d'analyses demandées. Réessaie dans une minute." }, 429);
  }

  let body: InsightBody;
  try {
    body = (await request.json()) as InsightBody;
  } catch {
    return json({ ok: false, error: "Corps de requête invalide" }, 400);
  }

  const raw = body.anime ?? {};
  const animeId = optionalNumber(raw.animeId);
  if (!animeId || !Number.isInteger(animeId) || animeId <= 0) {
    return json({ ok: false, error: "Identifiant d'animé invalide" }, 400);
  }
  const title = optionalText(raw.title, 160);
  if (!title) return json({ ok: false, error: "Titre manquant" }, 400);

  const genres = Array.isArray(raw.genres)
    ? raw.genres.filter((genre): genre is string => typeof genre === "string").slice(0, 8)
    : [];

  const insight = await getAnimeInsight(
    {
      animeId,
      title,
      genres,
      synopsis: optionalText(raw.synopsis, 1600),
      episodes: optionalNumber(raw.episodes),
      year: optionalNumber(raw.year),
      score: optionalNumber(raw.score),
      studio: optionalText(raw.studio, 120),
      format: optionalText(raw.format, 40),
      status: optionalText(raw.status, 40),
    },
    { force: body.force === true },
  );

  return json({ ok: true, insight });
}

interface RecommendationBody {
  items?: {
    id?: unknown;
    title?: unknown;
    favorite?: unknown;
    status?: unknown;
    score?: unknown;
    episode?: unknown;
    totalEpisodes?: unknown;
  }[];
  force?: unknown;
}

async function handleRecommendations(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);
  if (insightRateLimited(request)) {
    return json({ ok: false, error: "Trop de demandes. Réessaie dans une minute." }, 429);
  }

  let body: RecommendationBody;
  try {
    body = (await request.json()) as RecommendationBody;
  } catch {
    return json({ ok: false, error: "Corps de requête invalide" }, 400);
  }

  const items = (Array.isArray(body.items) ? body.items : [])
    .slice(0, 60)
    .map((item) => ({
      id: optionalNumber(item?.id) ?? 0,
      title: optionalText(item?.title, 160) ?? "",
      favorite: item?.favorite === true,
      status: optionalText(item?.status, 40),
      score: optionalNumber(item?.score),
      episode: optionalNumber(item?.episode),
      totalEpisodes: optionalNumber(item?.totalEpisodes),
    }))
    .filter((item) => item.id > 0);

  const result = await getRecommendations(items, { force: body.force === true });
  return json({ ok: true, ...result });
}

export async function handleAiRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;

  if (path === "/api/ai/status") {
    const session = getSessionFromRequest(request);
    const account = session ? await loadAccountSnapshot(request) : null;
    const groqConfigured = isProviderConfigured("groq");
    const groqLive = groqConfigured ? await listProviderModels("groq") : ([] as string[]);
    const liveCatalog = mergeModels("groq", groqLive);
    return json({
      ok: true,
      configured: groqConfigured,
      provider: "groq",
      cooldownMs: AI_COOLDOWN_MS,
      model: getActiveModel(),
      providers: {
        groq: groqConfigured,
        nvidia: false,
        available: groqConfigured ? ["groq"] : [],
      },
      models: liveCatalog.length > 0 ? liveCatalog : AI_MODELS.filter((m) => m.provider === "groq"),
      authenticated: Boolean(session),
      account: account
        ? {
            profiles: account.profiles?.length ?? 0,
            historyEntries: account.stats?.historyEntries ?? 0,
            listEntries: account.list?.length ?? 0,
            favorites: account.stats?.favorites ?? 0,
            tables: account.diagnostics?.tables ?? {},
          }
        : null,
    });
  }

  if (path === "/api/ai/chat") return handleChat(request);
  if (path === "/api/ai/insight") return handleInsight(request);
  if (path === "/api/ai/recommendations") return handleRecommendations(request);

  return null;
}
