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
} from "./ai.providers";
import { AI_MODELS, type DirectProviderId } from "./ai.catalog";
import type {
  AnimeInsight,
  AnimeInsightInput,
  RecommendationItem,
  RecommendationResult,
  TasteItem,
} from "./ai.insight.types";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

const INSIGHT_TTL_MS = 24 * 60 * 60 * 1000;
const RECO_TTL_MS = 30 * 60 * 1000;
/** Appels IA sortants autorisés par heure (toutes fonctions confondues). */
const HOURLY_AI_BUDGET = 40;

/* ------------------------------------------------------------- Fournisseurs */

const PROVIDER_ORDER: DirectProviderId[] = ["nvidia", "groq"];

const PREFERRED_MODELS: Record<DirectProviderId, string[]> = {
  nvidia: [
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    "nvidia/nemotron-3-ultra-550b-a55b",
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

/** Appel texte court, NVIDIA d'abord, sans jamais faire échouer la requête HTTP. */
async function callAi(system: string, user: string, maxTokens: number): Promise<AiText | null> {
  const available = getAvailableProviders();
  if (available.length === 0) return null;
  if (!takeBudget()) return null;

  for (const provider of PROVIDER_ORDER) {
    if (!available.includes(provider)) continue;
    const model = await pickModel(provider);
    if (!model) continue;
    try {
      const result = await callProviderModel({
        provider,
        model,
        reasoning: "off",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        timeoutMs: 30_000,
      });
      const text = result.payload.choices?.[0]?.message?.content?.trim();
      if (text) return { text, provider, model };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // Quota épuisé : on tente l'autre fournisseur. Modèle retiré : idem.
      if (isQuotaError(message) || isModelUnavailableError(message)) continue;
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

async function anilistFetch<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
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
