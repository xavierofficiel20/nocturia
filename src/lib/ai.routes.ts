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
  AI_TOOL_COOLDOWN_MS,
  AI_TOOL_COUNT,
  getActiveModel,
  getGroqKey,
  loadAccountSnapshot,
  mergeAccountWithClientContext,
  runAgent,
  type AiEvent,
} from "./ai.server";
import {
  generateProactiveMessage,
  getAnimeInsight,
  getRecommendations,
} from "./ai.insights.server";
import type { AnimeInsightInput, ClientUserContext, TasteItem } from "./ai.insight.types";
import { logSiteActivity } from "./site-logger.server";
import { ensureAdminConfigLoaded, getAdminFeatureValue } from "./admin-config.server";
import { OWNER_DISCORD_ID, type AdminRole } from "./admin-features";
import { extractClientIpFromHeaders } from "./ip-ban";
import { AI_SAFETY_RULES_CATALOG, assessAiPromptSafety, type AiSafetyNotice } from "./ai-safety";
import { checkAiAccessStatus, recordAiSafetyIncident } from "./moderation-bot.server";
import { MAX_TRANSCRIBE_AUDIO_BYTES, MIN_TRANSCRIBE_AUDIO_BYTES } from "./ai-transcribe";
import {
  TranscribeServiceError,
  isAudioTranscriptionConfigured,
  transcribeAudioBuffer,
} from "./ai.transcribe.server";

const NO_STORE = "no-store, no-cache, must-revalidate";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": NO_STORE },
  });
}

/** Aucun temps d'attente entre requêtes sur NVIDIA Build (40 appels/minute autorisés). */
export const AI_COOLDOWN_MS = 0;

/** Limite par minute alignée sur le quota NVIDIA Build (40 appels/minute). */
const buckets = new Map<string, { count: number; resetAt: number }>();
const lastRequestAt = new Map<string, number>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 40;

function clientKey(request: Request): string {
  const session = getSessionFromRequest(request);
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const firstForwarded = forwarded.split(",")[0]?.trim();
  return (
    session?.discordId || firstForwarded || extractClientIpFromHeaders(request.headers) || "anon"
  );
}

function cooldownRemainingMs(key: string, cooldownMs: number): number {
  if (cooldownMs <= 0) return 0;
  const previous = lastRequestAt.get(key);
  if (!previous) return 0;
  return Math.max(0, cooldownMs - (Date.now() - previous));
}

function touchCooldown(key: string, cooldownMs: number): void {
  const now = Date.now();
  lastRequestAt.set(key, now);
  if (lastRequestAt.size > 2000) {
    const cutoff = Math.max(4000, cooldownMs * 4);
    for (const [entryKey, ts] of lastRequestAt) {
      if (now - ts > cutoff) lastRequestAt.delete(entryKey);
    }
  }
}

function rateLimited(key: string, maxPerWindow = MAX_PER_WINDOW): boolean {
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
  return bucket.count > maxPerWindow;
}

interface ChatBody {
  messages?: { role?: unknown; content?: unknown }[];
  /** "auto" | "groq" | "nvidia" */
  provider?: unknown;
  /** Identifiant de modèle du catalogue. */
  model?: unknown;
  /** "off" | "low" | "medium" | "high" */
  reasoning?: unknown;
  /** Mode actif choisi dans le compositeur. */
  mode?: unknown;
  /** URL d'image jointe pour la reconnaissance de scène. */
  imageUrl?: unknown;
  clientContext?: unknown;
}

function sanitizeClientContext(raw: unknown): ClientUserContext | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const timeValues = new Set(["matin", "après-midi", "soir", "nuit"]);
  const rawArcade =
    obj["arcade"] && typeof obj["arcade"] === "object"
      ? (obj["arcade"] as Record<string, unknown>)
      : null;

  const tagsByAnime: Record<string, string[]> = {};
  if (obj["tagsByAnime"] && typeof obj["tagsByAnime"] === "object") {
    for (const [key, val] of Object.entries(obj["tagsByAnime"] as Record<string, unknown>).slice(
      0,
      80,
    )) {
      if (Array.isArray(val)) {
        const clean = val
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t) => t.trim().slice(0, 40))
          .slice(0, 8);
        if (clean.length > 0) tagsByAnime[key.slice(0, 20)] = clean;
      }
    }
  }

  const timeOfDay =
    typeof obj["timeOfDay"] === "string" && timeValues.has(obj["timeOfDay"])
      ? (obj["timeOfDay"] as ClientUserContext["timeOfDay"])
      : undefined;
  const streakDays = optionalNumber(obj["streakDays"]);
  const bestStreakDays = optionalNumber(obj["bestStreakDays"]);
  const yearlyGoalEpisodes = optionalNumber(obj["yearlyGoalEpisodes"]);
  const collections = Array.isArray(obj["collections"])
    ? obj["collections"]
        .slice(0, 12)
        .map((c) => {
          const rec = (c ?? {}) as Record<string, unknown>;
          return {
            name: optionalText(rec["name"], 60) ?? "",
            count: optionalNumber(rec["count"]) ?? 0,
          };
        })
        .filter((c) => c.name.length > 0)
    : undefined;
  const recentlyViewed = Array.isArray(obj["recentlyViewed"])
    ? obj["recentlyViewed"]
        .slice(0, 12)
        .map((r) => {
          const rec = (r ?? {}) as Record<string, unknown>;
          return {
            id: optionalNumber(rec["id"]) ?? 0,
            title: optionalText(rec["title"], 160) ?? "",
            score: optionalNumber(rec["score"]),
            year: optionalNumber(rec["year"]),
          };
        })
        .filter((r) => r.id > 0 && r.title.length > 0)
    : undefined;
  const watchList = Array.isArray(obj["watchList"])
    ? obj["watchList"]
        .slice(0, 80)
        .map((w) => {
          const rec = (w ?? {}) as Record<string, unknown>;
          return {
            animeId: optionalNumber(rec["animeId"]) ?? 0,
            title: optionalText(rec["title"], 160) ?? "",
            status: optionalText(rec["status"], 40) ?? "plan_to_watch",
            isFavorite: rec["isFavorite"] === true,
            episode: optionalNumber(rec["episode"]) ?? 0,
            totalEpisodes: optionalNumber(rec["totalEpisodes"]) ?? 0,
          };
        })
        .filter((w) => w.animeId > 0 && w.title.length > 0)
    : undefined;
  const watchHistory = Array.isArray(obj["watchHistory"])
    ? obj["watchHistory"]
        .slice(0, 40)
        .map((h) => {
          const rec = (h ?? {}) as Record<string, unknown>;
          return {
            animeId: optionalNumber(rec["animeId"]) ?? 0,
            title: optionalText(rec["title"], 160) ?? "",
            season: optionalNumber(rec["season"]) ?? 1,
            episode: optionalNumber(rec["episode"]) ?? 1,
            totalEpisodes: optionalNumber(rec["totalEpisodes"]) ?? 0,
            updatedAt: optionalNumber(rec["updatedAt"]) ?? 0,
          };
        })
        .filter((h) => h.animeId > 0 && h.title.length > 0)
    : undefined;
  const notes = Array.isArray(obj["notes"])
    ? obj["notes"]
        .slice(0, 40)
        .map((n) => {
          const rec = (n ?? {}) as Record<string, unknown>;
          return {
            animeId: optionalNumber(rec["animeId"]) ?? 0,
            rating: optionalNumber(rec["rating"]),
            note: optionalText(rec["note"], 240) ?? "",
          };
        })
        .filter((n) => n.animeId > 0)
    : undefined;

  return {
    profileName: optionalText(obj["profileName"], 80),
    lastVisitAt: optionalNumber(obj["lastVisitAt"]),
    daysSinceLastVisit: optionalNumber(obj["daysSinceLastVisit"]),
    currentPath: optionalText(obj["currentPath"], 120),
    ...(timeOfDay ? { timeOfDay } : {}),
    preferredLanguage: optionalText(obj["preferredLanguage"], 20),
    theme: optionalText(obj["theme"], 40),
    ...(streakDays != null ? { streakDays } : {}),
    ...(bestStreakDays != null ? { bestStreakDays } : {}),
    ...(yearlyGoalEpisodes != null ? { yearlyGoalEpisodes } : {}),
    ...(rawArcade
      ? {
          arcade: {
            totalXp: optionalNumber(rawArcade["totalXp"]) ?? 0,
            gamesPlayed: optionalNumber(rawArcade["gamesPlayed"]) ?? 0,
            bestStreak: optionalNumber(rawArcade["bestStreak"]) ?? 0,
          },
        }
      : {}),
    ...(collections ? { collections } : {}),
    ...(recentlyViewed ? { recentlyViewed } : {}),
    ...(watchList ? { watchList } : {}),
    ...(watchHistory ? { watchHistory } : {}),
    ...(notes ? { notes } : {}),
    tagsByAnime,
  };
}

function parseHistory(
  body: ChatBody,
  maxMessages = 20,
): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(body.messages)) return [];
  return body.messages
    .filter((message) => message && (message.role === "user" || message.role === "assistant"))
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: typeof message.content === "string" ? message.content : "",
    }))
    .filter((message) => message.content.trim().length > 0)
    .slice(-Math.max(2, Math.min(50, maxMessages)));
}

async function resolveCallerRoleAndBan(
  discordId: string | undefined,
): Promise<{ isBanned: boolean; role: AdminRole }> {
  if (!discordId) return { isBanned: false, role: "user" };
  if (discordId === OWNER_DISCORD_ID) return { isBanned: false, role: "founder" };
  const { getOptionalSupabaseServer } = await import("./supabase.server");
  const supabase = getOptionalSupabaseServer();
  if (!supabase) return { isBanned: false, role: "user" };
  const { data } = await supabase
    .from("users")
    .select("is_banned, role")
    .eq("discord_id", discordId)
    .maybeSingle();
  const role: AdminRole = data?.role === "founder" || data?.role === "staff" ? data.role : "user";
  return { isBanned: Boolean(data?.is_banned), role };
}

async function handleChat(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);

  const session = getSessionFromRequest(request);
  const { isBanned, role } = await resolveCallerRoleAndBan(session?.discordId);
  if (isBanned) return json({ ok: false, error: "ACCOUNT_BANNED" }, 403);

  if (getAdminFeatureValue("ai_enabled_global") === false) {
    return json(
      { ok: false, error: "L'assistant IA est temporairement désactivé par l'administration." },
      503,
    );
  }
  if (getAdminFeatureValue("ai_require_auth_for_chat") === true && !session) {
    return json(
      { ok: false, error: "Connexion Discord requise pour utiliser l'assistant IA." },
      401,
    );
  }

  const key = clientKey(request);
  const ip = extractClientIpFromHeaders(request.headers);
  const currentAiAccess = await checkAiAccessStatus({
    userId: session?.discordId ?? null,
    clientKey: key,
    ip,
    role,
  });
  if (currentAiAccess.suspended) {
    return json(
      {
        ok: false,
        code: "AI_SUSPENDED",
        error:
          currentAiAccess.suspension?.preventionMessage ??
          "Votre accès à l'assistant IA est temporairement suspendu.",
        suspension: currentAiAccess.suspension,
        aiAccessStatus: currentAiAccess,
      },
      403,
    );
  }

  const configuredCooldownMs = Math.max(
    0,
    Number(getAdminFeatureValue("ai_cooldown_ms") ?? AI_COOLDOWN_MS) || 0,
  );
  const configuredRpm = Math.max(
    5,
    Math.min(
      120,
      Number(getAdminFeatureValue("ai_rate_limit_rpm") ?? MAX_PER_WINDOW) || MAX_PER_WINDOW,
    ),
  );
  const configuredMaxHistory = Math.max(
    4,
    Math.min(50, Number(getAdminFeatureValue("ai_max_history_messages") ?? 20) || 20),
  );

  const remainingMs = configuredCooldownMs > 0 ? cooldownRemainingMs(key, configuredCooldownMs) : 0;
  if (remainingMs > 0) {
    const seconds = Math.ceil(remainingMs / 1000);
    return new Response(
      JSON.stringify({
        ok: false,
        error: `Temps de rechargement en cours (${seconds} s).`,
        retryAfterMs: remainingMs,
        cooldownMs: configuredCooldownMs,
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

  if (rateLimited(key, configuredRpm)) {
    logSiteActivity({
      category: "ai",
      level: "warning",
      eventType: "ai:rate_limited",
      userId: session?.discordId ?? null,
      username: session?.username ?? null,
      path: "/api/ai/chat",
      method: "POST",
      statusCode: 429,
      details: `Limite de requêtes IA atteinte (${configuredRpm}/min)`,
    });
    return json(
      {
        ok: false,
        error: "Trop de requêtes sur une courte durée. Patiente un instant avant de relancer.",
        retryAfterMs: configuredCooldownMs,
        cooldownMs: configuredCooldownMs,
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

  const history = parseHistory(body, configuredMaxHistory);
  const lastMessage = history[history.length - 1];
  if (!lastMessage || lastMessage.role !== "user") {
    return json({ ok: false, error: "Aucun message utilisateur" }, 400);
  }
  if (lastMessage.content.length > 24_000) {
    return json({ ok: false, error: "Message trop long (24 000 caractères max)" }, 413);
  }

  const safetyAssessment = assessAiPromptSafety(lastMessage.content, {
    imageUrl: typeof body.imageUrl === "string" ? body.imageUrl : null,
    history,
  });

  let attentionSafetyNotice: AiSafetyNotice | null = null;
  if (safetyAssessment.triggered) {
    const safetyOutcome = await recordAiSafetyIncident({
      assessment: safetyAssessment,
      userId: session?.discordId ?? null,
      username: session?.username ?? null,
      role,
      clientKey: key,
      ip,
    });

    if (safetyAssessment.shouldBlockRequest) {
      return json(
        {
          ok: false,
          code: safetyOutcome.accessStatus.suspended ? "AI_SUSPENDED" : "AI_SAFETY_BLOCKED",
          error: safetyOutcome.notice.preventionMessage,
          safety: safetyOutcome.notice,
          suspension: safetyOutcome.accessStatus.suspension,
          aiAccessStatus: safetyOutcome.accessStatus,
        },
        403,
      );
    }

    attentionSafetyNotice = safetyOutcome.notice;
  }

  touchCooldown(key, configuredCooldownMs);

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
        if (attentionSafetyNotice) {
          send({ type: "safety", safety: attentionSafetyNotice });
        }
        const clientContext = sanitizeClientContext(body.clientContext);
        const configuredProvider = getAdminFeatureValue("ai_primary_provider");
        const resolvedProvider =
          typeof body.provider === "string" && body.provider !== "auto"
            ? body.provider
            : typeof configuredProvider === "string"
              ? configuredProvider
              : "nvidia";
        logSiteActivity({
          category: "ai",
          level: "info",
          eventType: "ai:chat",
          userId: session?.discordId ?? null,
          username: session?.username ?? null,
          path: "/api/ai/chat",
          method: "POST",
          statusCode: 200,
          details: `Requête assistant IA (${resolvedProvider})`,
          metadata: {
            provider: resolvedProvider,
            model: typeof body.model === "string" ? body.model : AI_MODEL,
            mode: typeof body.mode === "string" ? body.mode : "chat",
            hasImage: typeof body.imageUrl === "string" && body.imageUrl.length > 0,
            historyLength: history.length,
          },
        });
        await runAgent(request, history, send, {
          provider: resolvedProvider,
          ...(typeof body.model === "string" ? { model: body.model.slice(0, 120) } : {}),
          reasoning: body.reasoning ?? "off",
          ...(typeof body.mode === "string" ? { mode: body.mode.slice(0, 40) } : {}),
          ...(typeof body.imageUrl === "string" ? { imageUrl: body.imageUrl.slice(0, 2048) } : {}),
          ...(safetyAssessment.extraSystemInstruction
            ? { extraSafetyInstruction: safetyAssessment.extraSystemInstruction }
            : {}),
          ...(clientContext ? { clientContext } : {}),
        });
      } catch (error) {
        if (request.signal.aborted) {
          send({ type: "done" });
          return;
        }
        const detail = error instanceof Error ? error.message : String(error);
        console.error("[AI] Échec de l'assistant:", detail);
        logSiteActivity({
          category: "ai",
          level: "error",
          eventType: "ai:error",
          userId: session?.discordId ?? null,
          username: session?.username ?? null,
          path: "/api/ai/chat",
          method: "POST",
          statusCode: 500,
          details: `Erreur assistant IA : ${detail.slice(0, 260)}`,
        });
        const lower = detail.toLowerCase();
        let message = "L'assistant est momentanément indisponible. Réessayez dans un instant.";
        if (lower.includes("401") || lower.includes("invalid api key")) {
          message =
            "L'assistant est temporairement indisponible. Merci de réessayer un peu plus tard.";
        } else if (
          lower.includes("429") ||
          lower.includes("rate limit") ||
          lower.includes("quota") ||
          lower.includes("trop de demandes")
        ) {
          message =
            "Beaucoup de demandes en ce moment. Patientez quelques secondes avant de relancer.";
        } else if (lower.includes("403")) {
          message = "Le service de l'assistant ne répond pas pour le moment.";
        } else if (lower.includes("decommission") || lower.includes("model")) {
          message = "L'assistant est en cours de mise à jour. Réessayez dans un instant.";
        } else if (lower.includes("timeout") || lower.includes("aborted")) {
          message =
            "La réponse prend plus de temps que prévu. Essayez avec une demande plus courte.";
        }
        send({ type: "error", message, detail: detail.slice(0, 300) });
        send({ type: "done" });
      } finally {
        touchCooldown(key, configuredCooldownMs);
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
  const firstForwarded = forwarded.split(",")[0]?.trim();
  const key = `insight:${session?.discordId || firstForwarded || "anon"}`;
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

async function ensureAiAccessNotSuspended(request: Request): Promise<Response | null> {
  const session = getSessionFromRequest(request);
  const { role, isBanned } = await resolveCallerRoleAndBan(session?.discordId);
  if (isBanned && role !== "founder") {
    return json({ ok: false, code: "ACCOUNT_BANNED", error: "Votre compte est suspendu." }, 403);
  }
  const access = await checkAiAccessStatus({
    userId: session?.discordId ?? null,
    clientKey: clientKey(request),
    ip: extractClientIpFromHeaders(request.headers),
    role,
  });
  if (!access.suspended) return null;
  return json(
    {
      ok: false,
      code: "AI_SUSPENDED",
      error:
        access.suspension?.preventionMessage ??
        "Votre accès à l'assistant IA est temporairement suspendu.",
      suspension: access.suspension,
      aiAccessStatus: access,
    },
    403,
  );
}

async function handleInsight(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);
  const suspendedResponse = await ensureAiAccessNotSuspended(request);
  if (suspendedResponse) return suspendedResponse;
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
  const suspendedResponse = await ensureAiAccessNotSuspended(request);
  if (suspendedResponse) return suspendedResponse;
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

interface ProactiveBody {
  clientContext?: unknown;
  force?: unknown;
  excludeAnimeIds?: unknown;
}

async function handleProactive(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);
  const suspendedResponse = await ensureAiAccessNotSuspended(request);
  if (suspendedResponse) return suspendedResponse;
  if (insightRateLimited(request)) {
    return json({ ok: false, error: "Trop de demandes. Réessaie dans une minute." }, 429);
  }

  let body: ProactiveBody = {};
  try {
    body = (await request.json()) as ProactiveBody;
  } catch {
    body = {};
  }

  const clientContext = sanitizeClientContext(body.clientContext);
  const excludeAnimeIds = Array.isArray(body.excludeAnimeIds)
    ? body.excludeAnimeIds
        .map((id) => optionalNumber(id))
        .filter((id): id is number => id != null && Number.isInteger(id) && id > 0)
        .slice(0, 30)
    : [];

  const rawAccount = await loadAccountSnapshot(request);
  const mergedAccount = mergeAccountWithClientContext(rawAccount, clientContext);

  const proactive = await generateProactiveMessage(mergedAccount, {
    force: body.force === true,
    excludeAnimeIds,
  });

  return json({ ok: true, proactive });
}

const transcribeBuckets = new Map<string, { count: number; resetAt: number }>();
const TRANSCRIBE_WINDOW_MS = 60_000;
const TRANSCRIBE_MAX_PER_WINDOW = 20;

function transcribeRateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = transcribeBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    transcribeBuckets.set(key, { count: 1, resetAt: now + TRANSCRIBE_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  if (transcribeBuckets.size > 2000) {
    for (const [entryKey, value] of transcribeBuckets) {
      if (value.resetAt < now) transcribeBuckets.delete(entryKey);
    }
  }
  return bucket.count > TRANSCRIBE_MAX_PER_WINDOW;
}

async function handleTranscribe(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Méthode non autorisée" }, 405);

  const session = getSessionFromRequest(request);
  const suspendedResponse = await ensureAiAccessNotSuspended(request);
  if (suspendedResponse) return suspendedResponse;

  if (getAdminFeatureValue("ai_require_auth_for_chat") === true && !session) {
    return json(
      { ok: false, error: "Connexion Discord requise pour utiliser la dictée vocale." },
      401,
    );
  }

  const key = `transcribe:${clientKey(request)}`;
  if (transcribeRateLimited(key)) {
    return json(
      { ok: false, error: "Trop de transcriptions en peu de temps. Patiente quelques secondes." },
      429,
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return json(
      { ok: false, error: "Format de requête invalide (multipart/form-data requis)." },
      400,
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ ok: false, error: "Impossible de lire les données audio envoyées." }, 400);
  }

  const audioField = formData.get("audio");
  if (!audioField || typeof audioField === "string") {
    return json({ ok: false, error: "Aucun fichier audio reçu." }, 400);
  }

  if (audioField.size < MIN_TRANSCRIBE_AUDIO_BYTES) {
    return json({ ok: false, error: "Enregistrement audio vide ou trop court." }, 400);
  }
  if (audioField.size > MAX_TRANSCRIBE_AUDIO_BYTES) {
    return json({ ok: false, error: "L'enregistrement dépasse 12 Mo." }, 413);
  }

  const languageField = formData.get("language");
  const language = typeof languageField === "string" ? languageField : "fr";
  const mimeType = audioField.type || "audio/webm";

  try {
    const arrayBuffer = await audioField.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await transcribeAudioBuffer({
      buffer,
      mimeType,
      language,
    });
    return json({ ok: true, text: result.text, provider: result.provider });
  } catch (error) {
    if (error instanceof TranscribeServiceError) {
      return json({ ok: false, code: error.code, error: error.message }, error.status);
    }
    const detail = error instanceof Error ? error.message : String(error);
    console.error("[AI Transcribe] Erreur inattendue:", detail);
    return json(
      {
        ok: false,
        error: "La transcription vocale est momentanément indisponible. Réessaie dans un instant.",
      },
      502,
    );
  }
}

export async function handleAiRoutes(request: Request): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/ai/")) return null;

  await ensureAdminConfigLoaded();
  const aiEnabled = getAdminFeatureValue("ai_enabled_global") !== false;

  if (path === "/api/ai/status") {
    const session = getSessionFromRequest(request);
    const { role } = await resolveCallerRoleAndBan(session?.discordId);
    const aiAccessStatus = await checkAiAccessStatus({
      userId: session?.discordId ?? null,
      clientKey: clientKey(request),
      ip: extractClientIpFromHeaders(request.headers),
      role,
    });
    const account = session ? await loadAccountSnapshot(request) : null;
    const available = getAvailableProviders();
    const nvidiaConfigured = isProviderConfigured("nvidia");
    const groqConfigured = isProviderConfigured("groq");
    const preferredProvider = getAdminFeatureValue("ai_primary_provider");
    const activeProvider =
      typeof preferredProvider === "string" &&
      (preferredProvider === "nvidia" || preferredProvider === "groq") &&
      available.includes(preferredProvider)
        ? preferredProvider
        : (available[0] ?? "nvidia");
    const configured = available.length > 0;
    const liveIds = configured
      ? await listProviderModels(activeProvider).catch(() => [] as string[])
      : ([] as string[]);
    const liveCatalog = mergeModels(activeProvider, liveIds);
    const configuredCooldownMs = Math.max(
      0,
      Number(getAdminFeatureValue("ai_cooldown_ms") ?? AI_COOLDOWN_MS) || 0,
    );
    const rawMaxTokens = Number(getAdminFeatureValue("ai_max_tokens_per_reply") ?? 0);
    const configuredMaxTokens =
      Number.isFinite(rawMaxTokens) && rawMaxTokens > 0 ? Math.floor(rawMaxTokens) : null;
    return json({
      ok: true,
      enabled: aiEnabled,
      requireAuth: getAdminFeatureValue("ai_require_auth_for_chat") === true,
      configured,
      transcriptionConfigured: isAudioTranscriptionConfigured(),
      provider: activeProvider,
      cooldownMs: configuredCooldownMs,
      toolCooldownMs: AI_TOOL_COOLDOWN_MS,
      maxTokensLimit: configuredMaxTokens,
      toolsCount: AI_TOOL_COUNT,
      model: getActiveModel(),
      providers: {
        groq: groqConfigured,
        nvidia: nvidiaConfigured,
        available,
      },
      models:
        liveCatalog.length > 0
          ? liveCatalog
          : AI_MODELS.filter((m) => m.provider === activeProvider),
      authenticated: Boolean(session),
      aiAccessStatus,
      aiSafetyRules: AI_SAFETY_RULES_CATALOG,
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
  if (path === "/api/ai/transcribe") {
    if (!aiEnabled) {
      return json({ ok: false, error: "Assistant IA désactivé par l'administration." }, 503);
    }
    return handleTranscribe(request);
  }
  if (path === "/api/ai/insight") {
    if (!aiEnabled || getAdminFeatureValue("ai_enable_proactive_insights") === false) {
      return json({ ok: false, error: "Analyses IA désactivées par l'administration." }, 503);
    }
    return handleInsight(request);
  }
  if (path === "/api/ai/recommendations") {
    if (!aiEnabled) {
      return json({ ok: false, error: "Assistant IA désactivé par l'administration." }, 503);
    }
    return handleRecommendations(request);
  }
  if (path === "/api/ai/proactive") {
    if (!aiEnabled || getAdminFeatureValue("ai_enable_proactive_insights") === false) {
      return json({ ok: false, error: "Compagnon proactif désactivé par l'administration." }, 503);
    }
    return handleProactive(request);
  }

  return null;
}
