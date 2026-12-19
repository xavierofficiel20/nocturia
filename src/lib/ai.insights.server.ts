/**
 * Nocturia — analyses de fiches et recommandations personnalisées.
 *
 * Deux objectifs :
 *  1. produire un résumé éditorial d'un animé (bouton « Analyse IA » des fiches) ;
 *  2. proposer des animés à partir de la liste et de l'historique du compte.
 *
 * Le plan gratuit impose de ménager les quotas : NVIDIA est essayé en premier,
 * chaque analyse est mise en cache 24 h, les recommandations 30 min, et un
 * budget horaire global coupe les appels sortants au-delà de la limite. Quand
 * l'IA n'est pas disponible, un repli local (données AniList) prend le relais :
 * l'interface affiche toujours quelque chose d'utile.
 */
import {
  callProviderModel,
  getAvailableProviders,
  isModelUnavailableError,
  isQuotaError,
  listProviderModels,
  type ProviderMessage,
} from "./ai.providers";
import { AI_MODELS, type DirectProviderId } from "./ai.catalog";
import { compactMessagesToBudget, globalAiTokenLedger } from "./ai-token-budget";
import { buildAnimeCanonicalPath } from "./seo";
import type { AccountSnapshot } from "./ai.server";
import type {
  AnimeInsight,
  AnimeInsightInput,
  ProactiveAiMessage,
  ProactiveAnimeSummary,
  ProactiveKind,
  RecommendationItem,
  RecommendationResult,
  TasteItem,
} from "./ai.insight.types";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

const INSIGHT_TTL_MS = 24 * 60 * 60 * 1000;
const RECO_TTL_MS = 30 * 60 * 1000;
/** Appels IA sortants autorisés par heure (toutes fonctions annexes confondues). */
const HOURLY_AI_BUDGET = 240;

/* ------------------------------------------------------------- Fournisseurs */

const PROVIDER_ORDER: DirectProviderId[] = ["nvidia", "groq"];

const PREFERRED_MODELS: Record<DirectProviderId, string[]> = {
  nvidia: [
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    "meta/llama-3.1-8b-instruct",
    "meta/llama-3.3-70b-instruct",
  ],
  groq: ["llama-3.1-8b-instant", "llama-3.3-70b-versatile"],
};

const aiCalls: number[] = [];

function takeBudget(): boolean {
  const now = Date.now();
  while (aiCalls.length > 0 && now - (aiCalls[0] ?? now) > 60 * 60 * 1000) aiCalls.shift();
  if (aiCalls.length >= HOURLY_AI_BUDGET) return false;
  aiCalls.push(now);
  return true;
}

async function pickModel(provider: DirectProviderId): Promise<string | null> {
  const live = await listProviderModels(provider).catch(() => [] as string[]);
  const catalog = AI_MODELS.filter((model) => model.provider === provider).map((model) => model.id);
  const pool = [...PREFERRED_MODELS[provider], ...catalog];
  if (live.length === 0) return pool[0] ?? null;
  const served = pool.filter((id) => live.includes(id));
  return served[0] ?? live[0] ?? null;
}

interface AiText {
  text: string;
  provider: DirectProviderId;
  model: string;
}

/**
 * Appel texte court protégé par le plafond global de 6 000 tokens/minute.
 * Si le quota minute est presque plein, bascule immédiatement sur le repli local.
 */
async function callAi(system: string, user: string, maxTokens: number): Promise<AiText | null> {
  const available = getAvailableProviders();
  if (available.length === 0) return null;

  const baseMessages: ProviderMessage[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const compactedForGroq = compactMessagesToBudget({
    messages: baseMessages,
    desiredMaxTokens: maxTokens,
    minCompletionTokens: 160,
  });

  const primaryProvider = PROVIDER_ORDER.find((p) => available.includes(p)) ?? available[0];
  if (
    primaryProvider === "groq" &&
    !globalAiTokenLedger.canFitNow(compactedForGroq.estimatedTotalTokens)
  ) {
    return null;
  }
  if (!takeBudget()) return null;

  for (const provider of PROVIDER_ORDER) {
    if (!available.includes(provider)) continue;
    const model = await pickModel(provider);
    if (!model) continue;

    const isGroq = provider === "groq";
    const messagesToSend = isGroq ? compactedForGroq.messages : baseMessages;
    const estimated = isGroq ? compactedForGroq.estimatedTotalTokens : Math.max(256, maxTokens);
    const reservation = globalAiTokenLedger.reserve(estimated);
    try {
      const result = await callProviderModel({
        provider,
        model,
        reasoning: "off",
        messages: messagesToSend,
        ...(isGroq ? { maxTokens: compactedForGroq.maxTokens } : {}),
        timeoutMs: 30_000,
      });
      reservation.finalize(result.payload.usage?.total_tokens);
      const text = result.payload.choices?.[0]?.message?.content?.trim();
      if (text) return { text, provider, model };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (isQuotaError(message)) {
        reservation.finalize(estimated);
        break;
      }
      reservation.release();
      if (isModelUnavailableError(message)) continue;
      console.warn("[IA] appel ignoré:", message.slice(0, 180));
    }
  }
  return null;
}

function extractJson<T>(text: string): T | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

function cleanLine(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1).trimEnd()}…` : trimmed;
}

function cleanList(value: unknown, max: number, maxLength = 90): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => cleanLine(entry, maxLength))
    .filter((entry): entry is string => Boolean(entry))
    .slice(0, max);
}

/* ------------------------------------------------------------------- AniList */

interface AniListMedia {
  id: number;
  title: { romaji: string | null; english: string | null; native: string | null };
  genres: string[];
  averageScore: number | null;
  popularity: number | null;
  coverImage: { large: string | null; extraLarge: string | null };
  bannerImage: string | null;
  format: string | null;
  seasonYear: number | null;
  episodes: number | null;
}

const CANDIDATE_FIELDS = `
  id
  title { romaji english native }
  genres
  averageScore
  popularity
  coverImage { large extraLarge }
  bannerImage
  format
  seasonYear
  episodes
`;

async function anilistFetch<T>(
  query: string,
  variables: Record<string, unknown>,
): Promise<T | null> {
  try {
    const response = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(9_000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: T; errors?: { message?: string }[] };
    if (payload.errors?.length || !payload.data) return null;
    return payload.data;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------- Analyse d'un animé */

interface CachedInsight {
  at: number;
  insight: AnimeInsight;
}

const insightCache = new Map<number, CachedInsight>();
const insightInflight = new Map<number, Promise<AnimeInsight>>();

const INSIGHT_SYSTEM = `Tu écris pour Nocturia, un site français de streaming et de découverte d'animés.
Tu rédiges des fiches courtes, utiles et naturelles, comme un passionné qui conseille un ami.
Règles absolues :
- français simple, pas de jargon marketing, pas d'emoji, pas de superlatif creux ;
- jamais de formule robotique du type "plongeons dans", "dans cet article", "en résumé" ;
- tu t'appuies uniquement sur les informations fournies ;
- tu réponds STRICTEMENT en JSON valide, sans texte autour, sans bloc de code.
Format attendu :
{"accroche":"une phrase de 90 caractères max","resume":"2 à 3 phrases","points_forts":["3 à 4 éléments"],"reserves":["0 à 2 éléments"],"ambiance":["2 à 3 mots-clés"],"public":"pour qui, une phrase","similaires":["2 à 3 titres proches"]}`;

function localInsight(input: AnimeInsightInput): AnimeInsight {
  const genres = (input.genres ?? []).slice(0, 3);
  const synopsis = (input.synopsis ?? "").replace(/\s+/g, " ").trim();
  const firstSentences = synopsis
    .split(/(?<=[.!?])\s+/)
    .slice(0, 2)
    .join(" ")
    .slice(0, 320);
  const genreText = genres.length > 0 ? genres.join(", ").toLowerCase() : "animation japonaise";
  const length =
    input.episodes && input.episodes > 0
      ? `${input.episodes} épisodes`
      : "un format court à découvrir";

  return {
    animeId: input.animeId,
    title: input.title,
    hook: genres.length > 0 ? `${genres[0]} assumé, sans détour.` : "À voir au moins une fois.",
    summary:
      firstSentences ||
      `${input.title} mise sur ${genreText} et sur ${length}. Le synopsis officiel reste discret, mais la fiche donne déjà le ton.`,
    strengths: [
      genres.length > 0 ? `Registre ${genreText}` : "Style visuel travaillé",
      input.score ? `Note publique de ${input.score}/100` : `${length}`,
      input.studio ? `Produit par ${input.studio}` : "Production soignée",
    ],
    caveats: input.status === "RELEASING" ? ["Diffusion encore en cours"] : [],
    mood: genres.slice(0, 3),
    audience:
      genres.length > 0
        ? `À conseiller aux amateurs de ${genreText}.`
        : "À conseiller aux curieux d'animation japonaise.",
    similar: [],
    source: "local",
    provider: null,
    model: null,
    generatedAt: new Date().toISOString(),
    cached: false,
  };
}

function mergeInsight(
  input: AnimeInsightInput,
  ai: AiText,
  parsed: {
    accroche?: unknown;
    resume?: unknown;
    points_forts?: unknown;
    reserves?: unknown;
    ambiance?: unknown;
    public?: unknown;
    similaires?: unknown;
  },
): AnimeInsight {
  const fallback = localInsight(input);
  return {
    animeId: input.animeId,
    title: input.title,
    hook: cleanLine(parsed.accroche, 140) ?? fallback.hook,
    summary: cleanLine(parsed.resume, 640) ?? fallback.summary,
    strengths: cleanList(parsed.points_forts, 4).length
      ? cleanList(parsed.points_forts, 4)
      : fallback.strengths,
    caveats: cleanList(parsed.reserves, 2),
    mood: cleanList(parsed.ambiance, 3, 40).length
      ? cleanList(parsed.ambiance, 3, 40)
      : fallback.mood,
    audience: cleanLine(parsed.public, 220) ?? fallback.audience,
    similar: cleanList(parsed.similaires, 3, 80),
    source: "ai",
    provider: ai.provider,
    model: ai.model,
    generatedAt: new Date().toISOString(),
    cached: false,
  };
}

async function buildInsight(input: AnimeInsightInput): Promise<AnimeInsight> {
  const fallback = localInsight(input);
  const details = [
    `Titre : ${input.title}`,
    input.year ? `Année : ${input.year}` : null,
    input.format ? `Format : ${input.format}` : null,
    input.episodes ? `Épisodes : ${input.episodes}` : null,
    input.studio ? `Studio : ${input.studio}` : null,
    input.score ? `Note publique : ${input.score}/100` : null,
    input.status ? `Statut : ${input.status}` : null,
    input.genres?.length ? `Genres : ${input.genres.join(", ")}` : null,
    input.synopsis ? `Synopsis officiel : ${input.synopsis.slice(0, 1200)}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const ai = await callAi(
    INSIGHT_SYSTEM,
    `Analyse cette fiche et renvoie le JSON demandé.\n\n${details}`,
    620,
  );
  if (!ai) return fallback;

  const parsed = extractJson<Parameters<typeof mergeInsight>[2]>(ai.text);
  if (!parsed) return fallback;
  return mergeInsight(input, ai, parsed);
}

/** Analyse d'une fiche animé, servie depuis le cache quand il est chaud. */
export async function getAnimeInsight(
  input: AnimeInsightInput,
  options: { force?: boolean } = {},
): Promise<AnimeInsight> {
  const cached = insightCache.get(input.animeId);
  if (!options.force && cached && Date.now() - cached.at < INSIGHT_TTL_MS) {
    return { ...cached.insight, cached: true };
  }
  const pending = insightInflight.get(input.animeId);
  if (pending) return pending;

  const task = (async () => {
    try {
      const insight = await buildInsight(input);
      insightCache.set(input.animeId, { at: Date.now(), insight });
      if (insightCache.size > 400) {
        const oldest = [...insightCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) insightCache.delete(oldest[0]);
      }
      return insight;
    } finally {
      insightInflight.delete(input.animeId);
    }
  })();
  insightInflight.set(input.animeId, task);
  return task;
}

/* ------------------------------------------------------- Recommandations */

interface CachedRecommendations {
  at: number;
  result: RecommendationResult;
}

const recoCache = new Map<string, CachedRecommendations>();
const recoInflight = new Map<string, Promise<RecommendationResult>>();

const STATUS_WEIGHT: Record<string, number> = {
  completed: 2.2,
  favoris: 3,
  watching: 1.4,
  current: 1.4,
  planned: 0.8,
  paused: 0.2,
  dropped: -2,
};

const RECO_SYSTEM = `Tu conseilles des animés sur Nocturia, un site français.
On te donne les goûts d'un spectateur (titres aimés) puis une liste de candidats déjà filtrés par affinité.
Choisis au maximum 8 candidats et écris pour chacun une raison courte et concrète en français (140 caractères max).
La raison doit relier le candidat à un titre précis déjà vu par la personne, sans répéter le titre du candidat.
Pas d'emoji, pas de superlatif creux, pas de "plongeons".
Réponds STRICTEMENT en JSON : {"choix":[{"id":123,"raison":"..."}]}`;

function tasteSignature(items: TasteItem[]): string {
  return items
    .slice(0, 60)
    .map((item) => `${item.id}:${item.favorite ? "f" : ""}${item.score ?? ""}${item.status ?? ""}`)
    .join("|")
    .slice(0, 900);
}

function buildAffinity(medias: AniListMedia[], items: TasteItem[]): Map<string, number> {
  const byId = new Map<number, TasteItem>();
  for (const item of items) byId.set(Number(item.id), item);
  const affinity = new Map<string, number>();

  for (const media of medias) {
    const item = byId.get(media.id);
    const status = (item?.status ?? "").toLowerCase();
    let weight = STATUS_WEIGHT[status] ?? 1;
    if (item?.favorite) weight = Math.max(weight, 3);
    if (typeof item?.score === "number" && item.score > 0) weight += (item.score - 6.5) / 2;
    if (weight <= 0) continue;
    for (const genre of media.genres ?? []) {
      affinity.set(genre, (affinity.get(genre) ?? 0) + weight);
    }
  }
  return affinity;
}

function scoreCandidate(media: AniListMedia, affinity: Map<string, number>): number {
  const genreScore = (media.genres ?? []).reduce(
    (total, genre) => total + (affinity.get(genre) ?? 0),
    0,
  );
  const quality = ((media.averageScore ?? 60) / 100) * 6;
  const reach = Math.log10((media.popularity ?? 1000) + 10);
  return genreScore * 1.8 + quality + reach;
}

async function popularFallback(): Promise<RecommendationItem[]> {
  const data = await anilistFetch<{ Page: { media: AniListMedia[] } }>(
    `query { Page(perPage: 12) { media(type: ANIME, isAdult: false, sort: TRENDING_DESC) { ${CANDIDATE_FIELDS} } } }`,
    {},
  );
  const media = data?.Page.media ?? [];
  return media.map((entry) => ({
    animeId: entry.id,
    title: entry.title.english ?? entry.title.romaji ?? "Sans titre",
    coverImage: entry.coverImage.extraLarge ?? entry.coverImage.large ?? null,
    bannerImage: entry.bannerImage,
    reason: "Parmi les animés les plus suivis en ce moment.",
    genres: entry.genres ?? [],
    averageScore: entry.averageScore,
    format: entry.format,
    seasonYear: entry.seasonYear,
    episodes: entry.episodes,
  }));
}

async function buildRecommendations(items: TasteItem[]): Promise<RecommendationResult> {
  const empty: RecommendationResult = {
    items: [],
    tasteGenres: [],
    anchors: [],
    personalized: false,
    source: "local",
    provider: null,
    model: null,
  };

  const usable = items.filter((item) => Number.isFinite(Number(item.id)) && Number(item.id) > 0);
  if (usable.length === 0) {
    return { ...empty, items: await popularFallback() };
  }

  const ids = [...new Set(usable.map((item) => Number(item.id)))].slice(0, 50);
  const tasteData = await anilistFetch<{ Page: { media: AniListMedia[] } }>(
    `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { ${CANDIDATE_FIELDS} } } }`,
    { ids },
  );
  const tasteMedia = tasteData?.Page.media ?? [];
  if (tasteMedia.length === 0) {
    return { ...empty, items: await popularFallback() };
  }

  const affinity = buildAffinity(tasteMedia, usable);
  const topGenres = [...affinity.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([genre]) => genre);

  const seen = new Set(ids);
  const candidateData = await anilistFetch<{ Page: { media: AniListMedia[] } }>(
    `query ($genres: [String], $exclude: [Int]) {
      Page(perPage: 45) {
        media(type: ANIME, isAdult: false, genre_in: $genres, id_not_in: $exclude, sort: POPULARITY_DESC) { ${CANDIDATE_FIELDS} }
      }
    }`,
    { genres: topGenres.length > 0 ? topGenres : undefined, exclude: [...seen].slice(0, 50) },
  );

  const candidates = (candidateData?.Page.media ?? [])
    .filter((media) => !seen.has(media.id))
    .map((media) => ({ media, score: scoreCandidate(media, affinity) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  if (candidates.length === 0) {
    return {
      ...empty,
      items: await popularFallback(),
      tasteGenres: topGenres,
      anchors: tasteMedia.slice(0, 3).map((m) => m.title.english ?? m.title.romaji ?? ""),
    };
  }

  const anchors = [...tasteMedia]
    .sort((a, b) => {
      const left = usable.find((item) => item.id === a.id);
      const right = usable.find((item) => item.id === b.id);
      const leftWeight = left?.favorite ? 3 : (left?.score ?? 0);
      const rightWeight = right?.favorite ? 3 : (right?.score ?? 0);
      return rightWeight - leftWeight;
    })
    .slice(0, 4)
    .map((media) => media.title.english ?? media.title.romaji ?? "")
    .filter(Boolean);

  const reasonFromGenre = (media: AniListMedia): string => {
    const shared = (media.genres ?? []).find((genre) => topGenres.includes(genre));
    if (anchors[0] && shared) {
      return `Même terrain que ${anchors[0]} : ${shared.toLowerCase()}, avec une note solide.`;
    }
    if (shared) return `Dans le registre ${shared.toLowerCase()}, qui ressort de vos favoris.`;
    return "Proche de ce que vous regardez en ce moment.";
  };

  const baseItems: RecommendationItem[] = candidates.map(({ media }) => ({
    animeId: media.id,
    title: media.title.english ?? media.title.romaji ?? "Sans titre",
    coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
    bannerImage: media.bannerImage,
    reason: reasonFromGenre(media),
    genres: media.genres ?? [],
    averageScore: media.averageScore,
    format: media.format,
    seasonYear: media.seasonYear,
    episodes: media.episodes,
  }));

  const ai = await callAi(
    RECO_SYSTEM,
    `Titres aimés : ${anchors.join(", ") || "non précisé"}
Genres dominants : ${topGenres.join(", ") || "non précisé"}
Candidats :
${candidates
  .map(({ media }) => {
    const title = media.title.english ?? media.title.romaji ?? media.id;
    return `- id ${media.id} | ${title} | ${(media.genres ?? []).join("/")} | note ${media.averageScore ?? "?"}`;
  })
  .join("\n")}`,
    700,
  );

  if (!ai) {
    return {
      items: baseItems.slice(0, 10),
      tasteGenres: topGenres,
      anchors,
      personalized: true,
      source: "local",
      provider: null,
      model: null,
    };
  }

  const parsed = extractJson<{ choix?: { id?: unknown; raison?: unknown }[] }>(ai.text);
  const picks = Array.isArray(parsed?.choix) ? parsed.choix : [];
  const reasonById = new Map<number, string>();
  for (const pick of picks) {
    const id = Number(pick?.id);
    const reason = cleanLine(pick?.raison, 160);
    if (Number.isFinite(id) && reason) reasonById.set(id, reason);
  }

  const ordered = baseItems
    .map((item) => ({ item, reason: reasonById.get(item.animeId) }))
    .filter((entry) => entry.reason)
    .map((entry) => ({ ...entry.item, reason: entry.reason as string }));

  const picked = ordered.length > 0 ? ordered : baseItems.slice(0, 10);

  return {
    items: picked.slice(0, 10),
    tasteGenres: topGenres,
    anchors,
    personalized: true,
    source: ordered.length > 0 ? "ai" : "local",
    provider: ordered.length > 0 ? ai.provider : null,
    model: ordered.length > 0 ? ai.model : null,
  };
}

/** Recommandations personnalisées, mises en cache par profil de goûts. */
export async function getRecommendations(
  items: TasteItem[],
  options: { force?: boolean } = {},
): Promise<RecommendationResult> {
  const signature = tasteSignature(items);
  const cached = recoCache.get(signature);
  if (!options.force && cached && Date.now() - cached.at < RECO_TTL_MS) {
    return cached.result;
  }
  const pending = recoInflight.get(signature);
  if (pending) return pending;

  const task = (async () => {
    try {
      const result = await buildRecommendations(items);
      recoCache.set(signature, { at: Date.now(), result });
      if (recoCache.size > 120) {
        const oldest = [...recoCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) recoCache.delete(oldest[0]);
      }
      return result;
    } finally {
      recoInflight.delete(signature);
    }
  })();
  recoInflight.set(signature, task);
  return task;
}

/* ----------------------------------------------------- Compagnon IA proactif */

const PROACTIVE_TTL_MS = 10 * 60 * 1000;

interface CachedProactive {
  at: number;
  message: ProactiveAiMessage;
}

const proactiveCache = new Map<string, CachedProactive>();

const PROACTIVE_SYSTEM = `Tu es Yume (qui signifie « rêve » en japonais), le compagnon attentionné du site Nocturia (streaming et catalogue d'animés en français).
Tu viens spontanément parler à l'utilisateur avec un commentaire court, naturel et chaleureux (tutoiement).
Exemples de ton : "Ça faisait longtemps que tu n'étais pas venu !", "Cet animé pourrait vraiment te plaire vu ce que tu aimes", "Tu reprends ta série en cours ce soir ?".
Règles absolues :
- français fluide et vivant, jamais robotique, sans jargon technique ni nom de modèle ;
- 1 à 2 phrases maximum dans "message" (190 caractères max), et un titre court dans "headline" (55 caractères max) ;
- appuie-toi uniquement sur les données utilisateur et les candidats fournis ;
- si tu proposes un animé, choisis OBLIGATOIREMENT un identifiant présent dans les candidats fournis ;
- réponds STRICTEMENT en JSON valide, sans texte autour :
{"kind":"comeback|recommendation|resume|milestone|discovery","headline":"...","message":"...","animeId":123,"ctaLabel":"...","followUpPrompt":"..."}`;

function toProactiveAnimeSummary(media: AniListMedia): ProactiveAnimeSummary {
  return {
    id: media.id,
    title: media.title.english ?? media.title.romaji ?? media.title.native ?? `Anime #${media.id}`,
    coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
    averageScore: media.averageScore,
    genres: (media.genres ?? []).slice(0, 3),
    seasonYear: media.seasonYear,
    episodes: media.episodes,
  };
}

function proactiveSignature(account: AccountSnapshot): string {
  const userKey = account.discordId ?? account.activeProfile ?? "guest";
  const absence = account.daysSinceLastVisit ?? account.daysSinceLastLogin ?? 0;
  const lastWatched = account.recentHistory?.[0]?.anilistId ?? 0;
  const listCount = account.list?.length ?? 0;
  const notesCount = account.notes?.length ?? 0;
  return `${userKey}:${absence}:${lastWatched}:${listCount}:${notesCount}:${account.streakDays ?? 0}`;
}

function collectTasteItemsFromAccount(account: AccountSnapshot): TasteItem[] {
  const map = new Map<number, TasteItem>();

  for (const item of account.list ?? []) {
    if (!item.anilistId) continue;
    map.set(item.anilistId, {
      id: item.anilistId,
      title: item.title,
      favorite: item.favorite,
      status: item.status,
      score: item.score,
    });
  }

  for (const item of account.favorites ?? []) {
    if (!item.anilistId) continue;
    const prev = map.get(item.anilistId);
    map.set(item.anilistId, {
      id: item.anilistId,
      title: item.title,
      favorite: true,
      status: prev?.status ?? "completed",
      score: prev?.score ?? null,
    });
  }

  for (const item of account.recentHistory ?? []) {
    if (!item.anilistId) continue;
    if (!map.has(item.anilistId)) {
      map.set(item.anilistId, {
        id: item.anilistId,
        title: item.title,
        status: "watching",
        episode: item.episode,
      });
    }
  }

  for (const item of account.recentlyViewed ?? []) {
    if (!item.id) continue;
    if (!map.has(item.id)) {
      map.set(item.id, {
        id: item.id,
        title: item.title,
        status: "planned",
        score: item.score ? item.score / 10 : null,
      });
    }
  }

  for (const note of account.notes ?? []) {
    if (!note.animeId) continue;
    const prev = map.get(note.animeId);
    if (prev) {
      if (note.rating != null) prev.score = note.rating;
    } else {
      map.set(note.animeId, {
        id: note.animeId,
        title: note.title ?? `Anime #${note.animeId}`,
        score: note.rating,
        favorite: (note.rating ?? 0) >= 9,
      });
    }
  }

  return [...map.values()].slice(0, 60);
}

function buildLocalProactiveMessage(params: {
  kind: ProactiveKind;
  account: AccountSnapshot;
  absenceDays: number;
  picked: AniListMedia | null;
  resumeTarget: { id: number; title: string; episode?: number | null } | null;
  anchorTitle: string | null;
  topGenre: string | null;
}): ProactiveAiMessage {
  const { kind, account, absenceDays, picked, resumeTarget, anchorTitle, topGenre } = params;
  const displayName = account.activeProfile ?? account.globalName ?? account.username ?? null;
  const greeting = displayName ? `${displayName}, ` : "";
  const anime = picked ? toProactiveAnimeSummary(picked) : null;
  const genreLabel = topGenre ? topGenre.toLowerCase() : null;

  let headline = "Une pépite pour ce soir";
  let message = anime
    ? `Cet animé pourrait vraiment te plaire : ${anime.title}.`
    : "Tu cherches quoi regarder ce soir ? Je peux te trouver une série sur mesure.";
  let ctaLabel = anime ? "Voir la fiche" : "Ouvrir le catalogue";
  let ctaTo = anime ? buildAnimeCanonicalPath(anime.id, anime.title) : "/catalogue";
  let followUpPrompt = anime
    ? `Pourquoi me conseilles-tu ${anime.title} par rapport à mes goûts ?`
    : "Conseille-moi un animé pour ce soir selon mes goûts.";

  if (kind === "comeback") {
    headline =
      absenceDays >= 7 ? "Ça faisait un bail !" : "Ça faisait longtemps qu'on ne t'avait pas vu";
    message = anime
      ? `${greeting}content de te revoir après ${absenceDays} jours ! Pendant ton absence, ${anime.title} pourrait bien te plaire.`
      : `${greeting}ça faisait ${absenceDays} jours ! Envie de reprendre un animé ou de découvrir une nouveauté ?`;
    followUpPrompt = anime
      ? `Je reviens après ${absenceDays} jours d'absence : que vaut ${anime.title} et qu'est-ce qui est sorti récemment ?`
      : `Je reviens après ${absenceDays} jours d'absence, recommande-moi les meilleurs animés du moment.`;
  } else if (kind === "resume" && resumeTarget) {
    headline = "Reprendre ta séance ?";
    const epText = resumeTarget.episode ? ` (épisode ${resumeTarget.episode})` : "";
    message = `${greeting}tu t'étais arrêté sur ${resumeTarget.title}${epText}. On continue, ou tu préfères tenter autre chose ?`;
    ctaLabel = "Reprendre la fiche";
    ctaTo = buildAnimeCanonicalPath(resumeTarget.id, resumeTarget.title);
    followUpPrompt = `Je regarde ${resumeTarget.title}, conseille-moi la suite ou des animés dans la même ambiance.`;
  } else if (kind === "milestone") {
    const streak = account.streakDays ?? 0;
    const completed = account.stats?.completed ?? 0;
    const xp = account.arcade?.totalXp ?? 0;
    headline = streak >= 3 ? `Série de ${streak} jours !` : "Beau parcours sur Nocturia";
    if (streak >= 3 && anime) {
      message = `${greeting}${streak} jours d'affilée sur Nocturia ! Pour fêter ça, ${anime.title} colle parfaitement à tes goûts.`;
    } else if (completed >= 5 && anime) {
      message = `${greeting}déjà ${completed} animés terminés ! Vu ton historique, ${anime.title} mérite sa place dans ta liste.`;
    } else if (xp > 0 && anime) {
      message = `${greeting}${xp} XP en arcade ! Pour faire une pause entre deux parties, jette un œil à ${anime.title}.`;
    }
    followUpPrompt = anime
      ? `Vu mon parcours sur Nocturia, pourquoi ${anime.title} me correspond ?`
      : "Fais-moi un bilan de mes goûts et recommande-moi ma prochaine série.";
  } else if (kind === "recommendation" && anime) {
    headline = "Cet animé pourrait te plaire";
    if (anchorTitle && genreLabel) {
      message = `${greeting}comme tu as apprécié ${anchorTitle}, ${anime.title} (${genreLabel}) pourrait vraiment te parler.`;
    } else if (anchorTitle) {
      message = `${greeting}dans la lignée de ${anchorTitle}, je pense que ${anime.title} va beaucoup te plaire.`;
    } else if (genreLabel) {
      message = `${greeting}vu ton penchant pour le genre ${genreLabel}, ${anime.title} est un excellent choix.`;
    }
    followUpPrompt = `Parle-moi de ${anime.title} et propose-moi 2 autres titres similaires à mes goûts.`;
  } else if (anime) {
    headline = "À découvrir ce soir";
    message = `${greeting}cet animé cartonne en ce moment : ${anime.title}. Tu veux voir si c'est ton style ?`;
    followUpPrompt = `Est-ce que ${anime.title} vaut le coup pour une séance ce soir ?`;
  }

  return {
    id: `${kind}-${anime?.id ?? resumeTarget?.id ?? 0}-${Date.now()}`,
    kind,
    headline,
    message,
    anime,
    ctaLabel,
    ctaTo,
    followUpPrompt,
    source: "local",
    generatedAt: new Date().toISOString(),
  };
}

export async function generateProactiveMessage(
  account: AccountSnapshot,
  options: { force?: boolean; excludeAnimeIds?: number[] } = {},
): Promise<ProactiveAiMessage> {
  const excludeIds = new Set(
    (options.excludeAnimeIds ?? []).filter((id) => Number.isFinite(id) && id > 0),
  );
  const sig = proactiveSignature(account);

  if (!options.force && excludeIds.size === 0) {
    const cached = proactiveCache.get(sig);
    if (cached && Date.now() - cached.at < PROACTIVE_TTL_MS) {
      return cached.message;
    }
  }

  const tasteItems = collectTasteItemsFromAccount(account);
  const seenIds = new Set<number>([...tasteItems.map((item) => item.id), ...excludeIds]);

  let candidates: AniListMedia[] = [];
  let topGenres: string[] = [];
  let anchors: string[] = [];

  if (tasteItems.length > 0) {
    const ids = tasteItems.map((item) => item.id).slice(0, 45);
    const tasteData = await anilistFetch<{ Page: { media: AniListMedia[] } }>(
      `query ($ids: [Int]) { Page(perPage: 45) { media(id_in: $ids, type: ANIME) { ${CANDIDATE_FIELDS} } } }`,
      { ids },
    );
    const tasteMedia = tasteData?.Page.media ?? [];
    if (tasteMedia.length > 0) {
      const affinity = buildAffinity(tasteMedia, tasteItems);
      topGenres = [...affinity.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([genre]) => genre);

      anchors = [...tasteMedia]
        .sort((a, b) => {
          const left = tasteItems.find((item) => item.id === a.id);
          const right = tasteItems.find((item) => item.id === b.id);
          const leftScore = (left?.favorite ? 5 : 0) + (left?.score ?? 0);
          const rightScore = (right?.favorite ? 5 : 0) + (right?.score ?? 0);
          return rightScore - leftScore;
        })
        .slice(0, 3)
        .map((m) => m.title.english ?? m.title.romaji ?? "")
        .filter(Boolean);

      const candidateData = await anilistFetch<{ Page: { media: AniListMedia[] } }>(
        `query ($genres: [String], $exclude: [Int]) {
          Page(perPage: 30) {
            media(type: ANIME, isAdult: false, genre_in: $genres, id_not_in: $exclude, sort: POPULARITY_DESC) { ${CANDIDATE_FIELDS} }
          }
        }`,
        {
          genres: topGenres.length > 0 ? topGenres : undefined,
          exclude: [...seenIds].slice(0, 80),
        },
      );

      candidates = (candidateData?.Page.media ?? [])
        .filter((media) => !seenIds.has(media.id))
        .map((media) => ({ media, score: scoreCandidate(media, affinity) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map((entry) => entry.media);
    }
  }

  if (candidates.length === 0) {
    const trendingData = await anilistFetch<{ Page: { media: AniListMedia[] } }>(
      `query ($exclude: [Int]) {
        Page(perPage: 16) {
          media(type: ANIME, isAdult: false, id_not_in: $exclude, sort: TRENDING_DESC) { ${CANDIDATE_FIELDS} }
        }
      }`,
      { exclude: [...seenIds].slice(0, 80) },
    );
    candidates = (trendingData?.Page.media ?? []).filter((m) => !excludeIds.has(m.id)).slice(0, 8);
  }

  const watchingEntry =
    (account.list ?? []).find(
      (item) =>
        (item.status === "watching" || item.status === "current" || item.status === "paused") &&
        !excludeIds.has(item.anilistId),
    ) ?? null;

  const recentUnfinished =
    !watchingEntry && account.recentHistory?.length
      ? (account.recentHistory.find((entry) => {
          if (!entry.anilistId || excludeIds.has(entry.anilistId)) return false;
          const listEntry = (account.list ?? []).find((l) => l.anilistId === entry.anilistId);
          return !listEntry || listEntry.status !== "completed";
        }) ?? null)
      : null;

  const resumeTarget = watchingEntry
    ? {
        id: watchingEntry.anilistId,
        title: watchingEntry.title,
        episode:
          account.recentHistory?.find((h) => h.anilistId === watchingEntry.anilistId)?.episode ??
          null,
      }
    : recentUnfinished
      ? {
          id: recentUnfinished.anilistId,
          title: recentUnfinished.title,
          episode: recentUnfinished.episode,
        }
      : null;

  const absenceDays = account.daysSinceLastVisit ?? account.daysSinceLastLogin ?? 0;

  let kind: ProactiveKind = "discovery";
  if (!options.force && absenceDays >= 2) {
    kind = "comeback";
  } else if (!options.force && resumeTarget && (account.recentHistory?.length ?? 0) > 0) {
    kind = candidates.length > 0 && Math.random() > 0.55 ? "recommendation" : "resume";
  } else if (candidates.length > 0 && tasteItems.length > 0) {
    kind = "recommendation";
  } else if (
    (account.streakDays ?? 0) >= 3 ||
    (account.stats?.completed ?? 0) >= 5 ||
    (account.arcade?.gamesPlayed ?? 0) >= 3
  ) {
    kind = "milestone";
  }

  // Lorsque l'utilisateur demande "Autre idée", on évite de reprendre exactement le premier
  const picked =
    options.force && candidates.length > 1
      ? (candidates[Math.floor(Math.random() * Math.min(candidates.length, 4))] ??
        candidates[0] ??
        null)
      : (candidates[0] ?? null);

  let resumeMedia: AniListMedia | null = null;
  if (kind === "resume" && resumeTarget) {
    const res = await anilistFetch<{ Media: AniListMedia | null }>(
      `query ($id: Int) { Media(id: $id, type: ANIME) { ${CANDIDATE_FIELDS} } }`,
      { id: resumeTarget.id },
    );
    resumeMedia = res?.Media ?? null;
  }

  const localFallback = buildLocalProactiveMessage({
    kind,
    account,
    absenceDays,
    picked: kind === "resume" && resumeMedia ? resumeMedia : picked,
    resumeTarget,
    anchorTitle: anchors[0] ?? null,
    topGenre: topGenres[0] ?? null,
  });

  const userContextLines = [
    `Angle souhaité : ${kind}`,
    account.activeProfile || account.globalName || account.username
      ? `Prénom/pseudo : ${account.activeProfile ?? account.globalName ?? account.username}`
      : "Prénom/pseudo : visiteur",
    account.timeOfDay ? `Moment de la journée : ${account.timeOfDay}` : null,
    absenceDays > 0 ? `Absence depuis la dernière visite : ${absenceDays} jour(s)` : null,
    account.streakDays ? `Série de visites : ${account.streakDays} jour(s)` : null,
    account.stats
      ? `Stats : ${account.stats.completed} terminés, ${account.stats.watching} en cours, ${account.stats.episodesWatched} épisodes vus, ${account.stats.favorites} favoris`
      : null,
    account.arcade?.gamesPlayed
      ? `Mini-jeux : ${account.arcade.totalXp} XP en ${account.arcade.gamesPlayed} parties`
      : null,
    anchors.length > 0 ? `Titres appréciés : ${anchors.join(", ")}` : null,
    topGenres.length > 0 ? `Genres favoris : ${topGenres.join(", ")}` : null,
    resumeTarget
      ? `Animé en cours : id ${resumeTarget.id} | ${resumeTarget.title}${resumeTarget.episode ? ` (ép. ${resumeTarget.episode})` : ""}`
      : null,
    account.notes?.length
      ? `Notes perso : ${account.notes
          .slice(0, 4)
          .map((n) => `${n.title ?? `#${n.animeId}`} (${n.rating ?? "-"}/10)`)
          .join(", ")}`
      : null,
    candidates.length > 0
      ? `Candidats vérifiés :\n${candidates
          .slice(0, 5)
          .map(
            (c) =>
              `- id ${c.id} | ${c.title.english ?? c.title.romaji} | ${(c.genres ?? []).slice(0, 3).join("/")} | note ${c.averageScore ?? "?"}%`,
          )
          .join("\n")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const ai = await callAi(PROACTIVE_SYSTEM, userContextLines, 260);
  if (!ai) {
    if (!options.force && excludeIds.size === 0) {
      proactiveCache.set(sig, { at: Date.now(), message: localFallback });
    }
    return localFallback;
  }

  const parsed = extractJson<{
    kind?: unknown;
    headline?: unknown;
    message?: unknown;
    animeId?: unknown;
    ctaLabel?: unknown;
    followUpPrompt?: unknown;
  }>(ai.text);

  if (!parsed) {
    return localFallback;
  }

  const validKinds: ProactiveKind[] = [
    "comeback",
    "recommendation",
    "resume",
    "milestone",
    "discovery",
  ];
  const finalKind: ProactiveKind = validKinds.includes(parsed.kind as ProactiveKind)
    ? (parsed.kind as ProactiveKind)
    : kind;

  const requestedId = Number(parsed.animeId);
  const matchedCandidate = candidates.find((c) => c.id === requestedId) ?? null;
  const matchedResume =
    resumeMedia && resumeMedia.id === requestedId
      ? resumeMedia
      : finalKind === "resume"
        ? resumeMedia
        : null;
  const chosenMedia =
    matchedResume ?? matchedCandidate ?? (finalKind === "resume" ? resumeMedia : picked) ?? picked;

  const finalAnime = chosenMedia ? toProactiveAnimeSummary(chosenMedia) : localFallback.anime;
  const finalResult: ProactiveAiMessage = {
    id: `${finalKind}-${finalAnime?.id ?? 0}-${Date.now()}`,
    kind: finalKind,
    headline: cleanLine(parsed.headline, 65) ?? localFallback.headline,
    message: cleanLine(parsed.message, 220) ?? localFallback.message,
    anime: finalAnime,
    ctaLabel:
      cleanLine(parsed.ctaLabel, 30) ?? (finalAnime ? "Voir la fiche" : localFallback.ctaLabel),
    ctaTo: finalAnime
      ? buildAnimeCanonicalPath(finalAnime.id, finalAnime.title)
      : localFallback.ctaTo,
    followUpPrompt: cleanLine(parsed.followUpPrompt, 180) ?? localFallback.followUpPrompt,
    source: "ai",
    generatedAt: new Date().toISOString(),
  };

  if (!options.force && excludeIds.size === 0) {
    proactiveCache.set(sig, { at: Date.now(), message: finalResult });
    if (proactiveCache.size > 120) {
      const oldest = [...proactiveCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) proactiveCache.delete(oldest[0]);
    }
  }

  return finalResult;
}
