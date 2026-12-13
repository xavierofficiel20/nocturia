/**
 * Nocturia — moteur de l'assistant IA.
 *
 * Tout est exécuté côté serveur : la clé Groq ne quitte jamais le serveur.
 * L'assistant dispose d'outils qui couvrent réellement le site :
 *  - catalogue AniList complet (recherche, fiche, tendances, saison)
 *  - recherche web (DuckDuckGo + Wikipédia)
 *  - données du compte connecté (profil, historique, liste, paramètres)
 */
import { getSessionFromRequest } from "./auth.server";
import { getSupabaseServer } from "./supabase.server";
import type { ClientUserContext } from "./ai.insight.types";
import {
  AUTO_GROQ_MODEL,
  AUTO_NVIDIA_MODEL,
  candidateModels,
  otherProvider,
  resolvePlan,
  type AiPlan,
  type DirectProviderId,
} from "./ai.catalog";
import {
  callProviderModel,
  getAvailableProviders,
  getProviderKey,
  isModelUnavailableError,
  isQuotaError,
  listProviderModels,
  providerLabel,
  type ProviderMessage,
  type ProviderResponse,
} from "./ai.providers";
import {
  AI_TOOL_COOLDOWN_MS,
  computeAnimeComparison,
  createToolCooldownGate,
  pickRouletteCandidate,
  resolveSiteToolAction,
  type AiSiteAction,
} from "./ai-tools-engine";
import { computeWatchPlan, validatePublicImageUrl } from "./nocturia-tools";
import {
  fetchCrossIntelData,
  fetchLatestAnimeNewsData,
  searchAnimeThemesData,
  searchCharactersData,
  searchStudiosData,
  searchTraceSceneByUrl,
  type HubCharacter,
  type HubStudio,
  type HubThemeTrack,
} from "./external-apis.routes";

export { AI_TOOL_COOLDOWN_MS };

export const AI_MODEL = "llama-3.3-70b-versatile";

/**
 * Un fournisseur retire régulièrement des modèles. Si le modèle choisi n'existe
 * plus, l'assistant bascule sur le suivant du catalogue puis, en cas de quota
 * épuisé, sur l'autre fournisseur (Groq ↔ NVIDIA Build).
 */
let activeModel: string | null = null;
let activeProvider: DirectProviderId | null = null;

export function getActiveModel(): string {
  return activeModel ?? AI_MODEL;
}

export function getActiveProvider(): DirectProviderId | null {
  return activeProvider;
}

export function getGroqKey(): string | undefined {
  return getProviderKey("groq");
}

export function getNvidiaKey(): string | undefined {
  return getProviderKey("nvidia");
}

/** Choix envoyés par l'interface : fournisseur, modèle et niveau de réflexion. */
export interface AgentOptions {
  provider?: unknown;
  model?: unknown;
  reasoning?: unknown;
  clientContext?: ClientUserContext;
  /** Temps d'attente minimum (en ms) entre deux appels d'outils consécutifs par l'IA. */
  toolCooldownMs?: number;
}

/* ------------------------------------------------------------------ AniList */

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

const MEDIA_FIELDS = `
  id
  title { romaji english native }
  coverImage { large extraLarge color }
  bannerImage
  description(asHtml: false)
  averageScore
  meanScore
  popularity
  favourites
  genres
  episodes
  duration
  format
  status
  season
  seasonYear
  siteUrl
  isAdult
  nextAiringEpisode { episode timeUntilAiring }
  studios(isMain: true) { nodes { name } }
`;

async function anilistQuery<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`AniList a répondu ${response.status}`);
  const payload = (await response.json()) as { data?: T; errors?: { message?: string }[] };
  if (payload.errors?.length) throw new Error(payload.errors[0]?.message ?? "Erreur AniList");
  if (!payload.data) throw new Error("Réponse AniList vide");
  return payload.data;
}

export interface AiAnime {
  id: number;
  title: string;
  titleNative?: string | null;
  cover?: string | null;
  banner?: string | null;
  description?: string | null;
  score?: number | null;
  genres: string[];
  episodes?: number | null;
  duration?: number | null;
  format?: string | null;
  status?: string | null;
  year?: number | null;
  season?: string | null;
  studio?: string | null;
  siteUrl?: string | null;
  nextEpisode?: { episode: number; hoursUntil: number } | null;
}

interface RawMedia {
  id: number;
  title?: { romaji?: string | null; english?: string | null; native?: string | null };
  coverImage?: { large?: string | null; extraLarge?: string | null };
  bannerImage?: string | null;
  description?: string | null;
  averageScore?: number | null;
  popularity?: number | null;
  favourites?: number | null;
  genres?: string[] | null;
  episodes?: number | null;
  duration?: number | null;
  format?: string | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  siteUrl?: string | null;
  nextAiringEpisode?: { episode?: number; timeUntilAiring?: number } | null;
  studios?: { nodes?: { name?: string | null }[] | null } | null;
}

function stripHtml(value?: string | null): string | null {
  if (!value) return null;
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toAnime(media: RawMedia): AiAnime {
  const hours = media.nextAiringEpisode?.timeUntilAiring
    ? Math.max(0, Math.round(media.nextAiringEpisode.timeUntilAiring / 3600))
    : null;
  return {
    id: media.id,
    title:
      media.title?.english || media.title?.romaji || media.title?.native || `Anime #${media.id}`,
    titleNative: media.title?.native ?? null,
    cover: media.coverImage?.extraLarge ?? media.coverImage?.large ?? null,
    banner: media.bannerImage ?? null,
    description: stripHtml(media.description),
    score: media.averageScore ?? null,
    genres: (media.genres ?? []).filter(Boolean),
    episodes: media.episodes ?? null,
    duration: media.duration ?? null,
    format: media.format ?? null,
    status: media.status ?? null,
    year: media.seasonYear ?? null,
    season: media.season ?? null,
    studio: media.studios?.nodes?.[0]?.name ?? null,
    siteUrl: media.siteUrl ?? null,
    nextEpisode:
      media.nextAiringEpisode?.episode && hours != null
        ? { episode: media.nextAiringEpisode.episode, hoursUntil: hours }
        : null,
  };
}

const SORTS = new Set([
  "POPULARITY_DESC",
  "TRENDING_DESC",
  "SCORE_DESC",
  "START_DATE_DESC",
  "FAVOURITES_DESC",
  "TITLE_ROMAJI",
]);
const FORMATS = new Set(["TV", "TV_SHORT", "MOVIE", "OVA", "ONA", "SPECIAL"]);
const SEASONS = new Set(["WINTER", "SPRING", "SUMMER", "FALL"]);

async function searchAnime(args: {
  query?: string;
  genre?: string;
  year?: number;
  format?: string;
  season?: string;
  sort?: string;
  limit?: number;
}): Promise<AiAnime[]> {
  const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 20);
  const sort =
    args.sort && SORTS.has(args.sort) ? args.sort : args.query ? "SEARCH_MATCH" : "POPULARITY_DESC";
  const variables: Record<string, unknown> = {
    page: 1,
    perPage: limit,
    sort: [sort],
    type: "ANIME",
    ...(args.query ? { search: args.query } : {}),
    ...(args.genre ? { genre: args.genre } : {}),
    ...(args.year && Number.isFinite(args.year) ? { seasonYear: Math.trunc(args.year) } : {}),
    ...(args.format && FORMATS.has(args.format) ? { format: args.format } : {}),
    ...(args.season && SEASONS.has(args.season) ? { season: args.season } : {}),
  };

  const data = await anilistQuery<{ Page?: { media?: RawMedia[] } }>(
    `query ($page: Int, $perPage: Int, $type: MediaType, $search: String, $genre: String,
            $seasonYear: Int, $format: MediaFormat, $season: MediaSeason, $sort: [MediaSort]) {
       Page(page: $page, perPage: $perPage) {
         media(type: $type, search: $search, genre: $genre, seasonYear: $seasonYear,
               format: $format, season: $season, sort: $sort, isAdult: false) {
           ${MEDIA_FIELDS}
         }
       }
     }`,
    variables,
  );
  return (data.Page?.media ?? []).map(toAnime);
}

async function getAnimeDetails(id: number): Promise<{
  anime: AiAnime;
  characters: string[];
  recommendations: AiAnime[];
} | null> {
  const data = await anilistQuery<{
    Media?: RawMedia & {
      characters?: { nodes?: { name?: { full?: string | null } | null }[] | null } | null;
      recommendations?: { nodes?: { mediaRecommendation?: RawMedia | null }[] | null } | null;
    };
  }>(
    `query ($id: Int) {
       Media(id: $id, type: ANIME) {
         ${MEDIA_FIELDS}
         characters(perPage: 6, sort: [ROLE, RELEVANCE, ID]) {
           nodes { name { full } }
         }
         recommendations(perPage: 6, sort: [RATING_DESC, ID]) {
           nodes { mediaRecommendation { ${MEDIA_FIELDS} } }
         }
       }
     }`,
    { id: Math.trunc(id) },
  );
  const media = data.Media;
  if (!media) return null;
  return {
    anime: toAnime(media),
    characters: (media.characters?.nodes ?? [])
      .map((node) => node?.name?.full ?? "")
      .filter(Boolean),
    recommendations: (media.recommendations?.nodes ?? [])
      .map((node) => node?.mediaRecommendation)
      .filter((item): item is RawMedia => Boolean(item))
      .map(toAnime),
  };
}

async function animeByIds(ids: number[]): Promise<Map<number, AiAnime>> {
  const unique = [...new Set(ids.filter((id) => Number.isFinite(id)))].slice(0, 30);
  if (unique.length === 0) return new Map();
  const data = await anilistQuery<{ Page?: { media?: RawMedia[] } }>(
    `query ($ids: [Int]) {
       Page(page: 1, perPage: 30) {
         media(id_in: $ids, type: ANIME) { ${MEDIA_FIELDS} }
       }
     }`,
    { ids: unique },
  );
  const map = new Map<number, AiAnime>();
  for (const media of data.Page?.media ?? []) map.set(media.id, toAnime(media));
  return map;
}

/* -------------------------------------------------------------- Recherche web */

export interface WebResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

async function duckDuckGo(query: string): Promise<WebResult[]> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&t=nocturia`;
  const response = await fetch(url, {
    headers: { "User-Agent": "Nocturia/1.0 (+assistant)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`DuckDuckGo ${response.status}`);
  const payload = (await response.json()) as {
    AbstractText?: string;
    AbstractURL?: string;
    Heading?: string;
    RelatedTopics?: {
      Text?: string;
      FirstURL?: string;
      Topics?: { Text?: string; FirstURL?: string }[];
    }[];
  };
  const results: WebResult[] = [];
  if (payload.AbstractText && payload.AbstractURL) {
    results.push({
      title: payload.Heading || query,
      url: payload.AbstractURL,
      snippet: payload.AbstractText,
      source: "DuckDuckGo",
    });
  }
  const topics = (payload.RelatedTopics ?? []).flatMap((topic) =>
    topic.Topics?.length ? topic.Topics : [topic],
  );
  for (const topic of topics.slice(0, 6)) {
    if (!topic?.Text || !topic.FirstURL) continue;
    results.push({
      title: decodeEntities(topic.Text).split(" - ")[0]?.slice(0, 110) ?? query,
      url: topic.FirstURL,
      snippet: decodeEntities(topic.Text).slice(0, 320),
      source: "DuckDuckGo",
    });
  }
  return results;
}

async function wikipedia(query: string, language: "fr" | "en"): Promise<WebResult[]> {
  const url = `https://${language}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query,
  )}&srlimit=4&format=json&origin=*`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Wikipédia ${response.status}`);
  const payload = (await response.json()) as {
    query?: { search?: { title?: string; snippet?: string }[] };
  };
  return (payload.query?.search ?? []).map((item) => ({
    title: item.title ?? query,
    url: `https://${language}.wikipedia.org/wiki/${encodeURIComponent((item.title ?? query).replace(/ /g, "_"))}`,
    snippet: decodeEntities((item.snippet ?? "").replace(/<[^>]+>/g, "")).slice(0, 320),
    source: `Wikipédia ${language.toUpperCase()}`,
  }));
}

async function webSearch(query: string): Promise<WebResult[]> {
  const settled = await Promise.allSettled([duckDuckGo(query), wikipedia(query, "fr")]);
  const results: WebResult[] = [];
  for (const item of settled) if (item.status === "fulfilled") results.push(...item.value);
  if (results.length === 0) {
    const fallback = await Promise.allSettled([wikipedia(query, "en")]);
    for (const item of fallback) if (item.status === "fulfilled") results.push(...item.value);
  }
  const seen = new Set<string>();
  return results
    .filter((result) => {
      if (seen.has(result.url)) return false;
      seen.add(result.url);
      return true;
    })
    .slice(0, 8);
}

/* ------------------------------------------------------------ Données du compte */

export interface AccountSnapshot {
  authenticated: boolean;
  username?: string | null;
  globalName?: string | null;
  discordId?: string | null;
  avatar?: string | null;
  theme?: string | null;
  preferredLanguage?: string | null;
  autoplay?: boolean | null;
  activeProfile?: string | null;
  profiles?: string[];
  stats?: {
    historyEntries: number;
    completed: number;
    planned: number;
    watching: number;
    paused: number;
    dropped: number;
    favorites: number;
    episodesWatched: number;
    minutesWatched: number;
  };
  recentHistory?: {
    title: string;
    anilistId: number;
    episode: number | null;
    season: number | null;
    watchedAt: string | null;
  }[];
  list?: {
    title: string;
    anilistId: number;
    status: string;
    score: number | null;
    favorite: boolean;
  }[];
  favorites?: { title: string; anilistId: number }[];
  daysSinceLastLogin?: number | null;
  daysSinceLastVisit?: number | null;
  timeOfDay?: string | null;
  currentPath?: string | null;
  streakDays?: number;
  bestStreakDays?: number;
  yearlyGoalEpisodes?: number;
  arcade?: { totalXp: number; gamesPlayed: number; bestStreak: number };
  collections?: { name: string; count: number }[];
  recentlyViewed?: { id: number; title: string; score?: number | null; year?: number | null }[];
  notes?: { animeId: number; title?: string; rating: number | null; note: string }[];
  tagsByAnime?: Record<string, string[]>;
  /** Diagnostic technique (aucune donnée personnelle) pour vérifier l'accès aux données. */
  diagnostics?: { profileIds: number; tables: Record<string, string> };
}

type Row = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pickString(row: Row, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function pickNumber(row: Row, keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function pickBoolean(row: Row, keys: string[]): boolean {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "boolean") return value;
    if (typeof value === "string" && value.toLowerCase() === "true") return true;
    if (typeof value === "number" && value === 1) return true;
  }
  return false;
}

function rowAnilistId(row: Row): number | null {
  return pickNumber(row, ["anime_id", "anilist_id", "animeId", "anilistId", "media_id", "mediaId"]);
}

/**
 * Charge l'historique et la liste du compte connecté.
 *
 * Important : `watch_history` et `watch_list` sont rattachés à un PROFIL
 * (`profile_id`), pas directement au compte (`user_id`). On résout donc les
 * profils du compte Discord puis on interroge par `profile_id` — avec repli sur
 * `user_id` pour les éventuelles lignes historiques.
 */
export async function loadAccountSnapshot(request: Request): Promise<AccountSnapshot> {
  const session = getSessionFromRequest(request);
  if (!session) return { authenticated: false };
  const snapshot: AccountSnapshot = {
    authenticated: true,
    username: session.username,
    globalName: session.globalName ?? null,
    discordId: session.discordId,
    avatar: session.avatar ?? null,
  };
  const tables: Record<string, string> = {};
  try {
    const supabase = getSupabaseServer();
    const [settingsResult, profilesResult] = await Promise.all([
      supabase.from("user_settings").select("*").eq("user_id", session.discordId).maybeSingle(),
      supabase.from("profiles").select("*").eq("user_id", session.discordId),
    ]);
    if (settingsResult.error) tables["user_settings"] = settingsResult.error.message;
    if (profilesResult.error) tables["profiles"] = profilesResult.error.message;

    const settings = (settingsResult.data ?? null) as Row | null;
    const profiles = (profilesResult.data ?? []) as Row[];
    const profileIds = profiles
      .map((profile) => pickString(profile, ["id"]))
      .filter((id): id is string => id != null && UUID_RE.test(id));

    if (settings) {
      snapshot.theme = pickString(settings, ["theme"]);
      snapshot.preferredLanguage = pickString(settings, ["preferred_language", "language"]);
      snapshot.autoplay = pickBoolean(settings, ["autoplay"]);
    }
    const activeId = settings ? pickString(settings, ["active_profile_id"]) : null;
    const activeProfile =
      profiles.find((profile) => pickString(profile, ["id"]) === activeId) ?? profiles[0];
    snapshot.activeProfile = activeProfile
      ? pickString(activeProfile, ["name", "display_name"])
      : null;
    snapshot.profiles = profiles
      .map((profile) => pickString(profile, ["name", "display_name"]))
      .filter((name): name is string => Boolean(name));

    const scopedRows = async (table: string, limit: number): Promise<Row[]> => {
      const run = (byProfile: boolean) => {
        const query = supabase.from(table).select("*").limit(limit);
        const filtered =
          byProfile && profileIds.length > 0
            ? query.in("profile_id", profileIds)
            : query.eq("user_id", session.discordId);
        return filtered.order("updated_at", { ascending: false });
      };
      let result = await run(profileIds.length > 0);
      if (result.error && profileIds.length > 0) result = await run(false);
      if (result.error) tables[table] = result.error.message;
      return (result.data ?? []) as Row[];
    };

    const [history, list] = await Promise.all([
      scopedRows("watch_history", 80),
      scopedRows("watch_list", 300),
    ]);
    snapshot.diagnostics = { profileIds: profileIds.length, tables };

    const titleOfRow = (row: Row) =>
      pickString(row, ["title", "anime_title", "name"]) ?? `Anime #${rowAnilistId(row) ?? 0}`;
    const statusOf = (row: Row) => (pickString(row, ["status"]) ?? "plan_to_watch").toLowerCase();
    const countByStatus = (statuses: string[]) =>
      list.filter((row) => statuses.includes(statusOf(row))).length;
    const isFavorite = (row: Row) => pickBoolean(row, ["is_favorite", "favorite"]);

    const episodesWatched = history.reduce(
      (total, row) => total + (pickNumber(row, ["episode", "progress", "episodes_watched"]) ?? 0),
      0,
    );
    const secondsWatched = history.reduce(
      (total, row) => total + (pickNumber(row, ["progress_seconds", "watched_seconds"]) ?? 0),
      0,
    );

    snapshot.stats = {
      historyEntries: history.length,
      completed: countByStatus(["completed", "finished"]),
      planned: countByStatus(["plan_to_watch", "planned", "plan"]),
      watching: countByStatus(["watching", "current"]),
      paused: countByStatus(["paused", "on_hold"]),
      dropped: countByStatus(["dropped"]),
      favorites: list.filter(isFavorite).length,
      episodesWatched,
      minutesWatched: Math.round(secondsWatched / 60),
    };

    snapshot.recentHistory = history.slice(0, 15).map((row) => ({
      anilistId: rowAnilistId(row) ?? 0,
      title: titleOfRow(row),
      episode: pickNumber(row, ["episode", "progress", "episodes_watched"]),
      season: pickNumber(row, ["season"]),
      watchedAt: pickString(row, ["updated_at", "watched_at", "created_at"]),
    }));

    snapshot.list = list.slice(0, 60).map((row) => ({
      anilistId: rowAnilistId(row) ?? 0,
      title: titleOfRow(row),
      status: statusOf(row),
      score: pickNumber(row, ["score", "rating"]),
      favorite: isFavorite(row),
    }));

    snapshot.favorites = list
      .filter(isFavorite)
      .slice(0, 30)
      .map((row) => ({ anilistId: rowAnilistId(row) ?? 0, title: titleOfRow(row) }));

    // Données complémentaires optionnelles (sans altérer `diagnostics.tables`)
    try {
      const [userRowRes, arcadeRes] = await Promise.all([
        supabase
          .from("users")
          .select("last_login_at")
          .eq("discord_id", session.discordId)
          .maybeSingle(),
        supabase
          .from("arcade_stats")
          .select("total_xp, games_played, best_streak")
          .eq("user_id", session.discordId)
          .maybeSingle(),
      ]);

      const lastLoginAt = pickString((userRowRes.data ?? {}) as Row, ["last_login_at"]);
      if (lastLoginAt) {
        const ts = Date.parse(lastLoginAt);
        if (Number.isFinite(ts)) {
          snapshot.daysSinceLastLogin = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
        }
      }

      if (arcadeRes.data) {
        const arcadeRow = arcadeRes.data as Row;
        snapshot.arcade = {
          totalXp: pickNumber(arcadeRow, ["total_xp"]) ?? 0,
          gamesPlayed: pickNumber(arcadeRow, ["games_played"]) ?? 0,
          bestStreak: pickNumber(arcadeRow, ["best_streak"]) ?? 0,
        };
      }

      if (profileIds.length > 0) {
        const [extrasRes, recentRes, notesRes, tagsRes, collectionsRes] = await Promise.all([
          supabase
            .from("user_extras")
            .select("yearly_goal_episodes, streak_days, best_streak_days")
            .in("profile_id", profileIds)
            .limit(5),
          supabase
            .from("recently_viewed")
            .select("anime_id, title, score, year")
            .in("profile_id", profileIds)
            .order("viewed_at", { ascending: false })
            .limit(12),
          supabase
            .from("anime_notes")
            .select("anime_id, rating, note")
            .in("profile_id", profileIds)
            .limit(40),
          supabase
            .from("anime_tags")
            .select("anime_id, tags")
            .in("profile_id", profileIds)
            .limit(60),
          supabase
            .from("custom_collections")
            .select("name, custom_collection_items(anime_id)")
            .in("profile_id", profileIds)
            .limit(12),
        ]);

        const firstExtras = Array.isArray(extrasRes.data)
          ? ((extrasRes.data[0] ?? null) as Row | null)
          : null;
        if (firstExtras) {
          const streakDays = pickNumber(firstExtras, ["streak_days"]);
          const bestStreakDays = pickNumber(firstExtras, ["best_streak_days"]);
          const yearlyGoal = pickNumber(firstExtras, ["yearly_goal_episodes"]);
          if (streakDays != null) snapshot.streakDays = streakDays;
          if (bestStreakDays != null) snapshot.bestStreakDays = bestStreakDays;
          if (yearlyGoal != null) snapshot.yearlyGoalEpisodes = yearlyGoal;
        }

        if (Array.isArray(recentRes.data) && recentRes.data.length > 0) {
          snapshot.recentlyViewed = (recentRes.data as Row[])
            .map((row) => ({
              id: pickNumber(row, ["anime_id"]) ?? 0,
              title: pickString(row, ["title"]) ?? "",
              score: pickNumber(row, ["score"]),
              year: pickNumber(row, ["year"]),
            }))
            .filter((item) => item.id > 0 && item.title);
        }

        const titleById = new Map<number, string>();
        for (const item of snapshot.list ?? []) titleById.set(item.anilistId, item.title);
        for (const item of snapshot.recentHistory ?? []) titleById.set(item.anilistId, item.title);
        for (const item of snapshot.recentlyViewed ?? []) titleById.set(item.id, item.title);

        if (Array.isArray(notesRes.data) && notesRes.data.length > 0) {
          snapshot.notes = (notesRes.data as Row[])
            .map((row) => {
              const animeId = pickNumber(row, ["anime_id"]) ?? 0;
              return {
                animeId,
                title: titleById.get(animeId),
                rating: pickNumber(row, ["rating"]),
                note: pickString(row, ["note"]) ?? "",
              };
            })
            .filter((item) => item.animeId > 0 && (item.rating != null || item.note));
        }

        if (Array.isArray(tagsRes.data) && tagsRes.data.length > 0) {
          const tagsByAnime: Record<string, string[]> = {};
          for (const row of tagsRes.data as Row[]) {
            const animeId = pickNumber(row, ["anime_id"]);
            const rawTags = row["tags"];
            if (animeId && Array.isArray(rawTags)) {
              const clean = rawTags.filter(
                (t): t is string => typeof t === "string" && t.length > 0,
              );
              if (clean.length > 0) tagsByAnime[String(animeId)] = clean;
            }
          }
          if (Object.keys(tagsByAnime).length > 0) snapshot.tagsByAnime = tagsByAnime;
        }

        if (Array.isArray(collectionsRes.data) && collectionsRes.data.length > 0) {
          snapshot.collections = (collectionsRes.data as Row[])
            .map((row) => {
              const name = pickString(row, ["name"]) ?? "";
              const items = Array.isArray(row["custom_collection_items"])
                ? row["custom_collection_items"]
                : [];
              return { name, count: items.length };
            })
            .filter((c) => Boolean(c.name));
        }
      }
    } catch {
      /* tables optionnelles absentes ou ignorées */
    }
  } catch (error) {
    console.error("[AI] Snapshot du compte indisponible:", error);
    snapshot.diagnostics = {
      profileIds: 0,
      tables: { global: error instanceof Error ? error.message : String(error) },
    };
  }
  return snapshot;
}

export function mergeAccountWithClientContext(
  account: AccountSnapshot,
  clientContext?: ClientUserContext,
): AccountSnapshot {
  if (!clientContext) return account;

  const merged: AccountSnapshot = {
    ...account,
    activeProfile: account.activeProfile ?? clientContext.profileName ?? null,
    theme: account.theme ?? clientContext.theme ?? null,
    preferredLanguage: account.preferredLanguage ?? clientContext.preferredLanguage ?? null,
    daysSinceLastVisit: clientContext.daysSinceLastVisit ?? account.daysSinceLastLogin ?? null,
    timeOfDay: clientContext.timeOfDay ?? null,
    currentPath: clientContext.currentPath ?? null,
  };

  if (clientContext.streakDays || account.streakDays) {
    merged.streakDays = Math.max(account.streakDays ?? 0, clientContext.streakDays ?? 0);
  }
  if (clientContext.bestStreakDays || account.bestStreakDays) {
    merged.bestStreakDays = Math.max(
      account.bestStreakDays ?? 0,
      clientContext.bestStreakDays ?? 0,
    );
  }
  if (clientContext.yearlyGoalEpisodes || account.yearlyGoalEpisodes) {
    merged.yearlyGoalEpisodes = clientContext.yearlyGoalEpisodes ?? account.yearlyGoalEpisodes;
  }

  if (clientContext.arcade || account.arcade) {
    merged.arcade = {
      totalXp: Math.max(account.arcade?.totalXp ?? 0, clientContext.arcade?.totalXp ?? 0),
      gamesPlayed: Math.max(
        account.arcade?.gamesPlayed ?? 0,
        clientContext.arcade?.gamesPlayed ?? 0,
      ),
      bestStreak: Math.max(account.arcade?.bestStreak ?? 0, clientContext.arcade?.bestStreak ?? 0),
    };
  }

  if (clientContext.collections?.length) {
    const byName = new Map<string, number>();
    for (const c of account.collections ?? []) byName.set(c.name, c.count);
    for (const c of clientContext.collections) {
      if (c.name) byName.set(c.name, Math.max(byName.get(c.name) ?? 0, c.count));
    }
    merged.collections = [...byName.entries()].map(([name, count]) => ({ name, count }));
  }

  if (clientContext.recentlyViewed?.length) {
    const byId = new Map<
      number,
      { id: number; title: string; score?: number | null; year?: number | null }
    >();
    for (const item of clientContext.recentlyViewed) {
      if (item.id > 0 && item.title) byId.set(item.id, item);
    }
    for (const item of account.recentlyViewed ?? []) {
      if (item.id > 0 && item.title && !byId.has(item.id)) byId.set(item.id, item);
    }
    merged.recentlyViewed = [...byId.values()].slice(0, 12);
  }

  if (clientContext.watchHistory?.length) {
    const byId = new Map<
      number,
      {
        title: string;
        anilistId: number;
        episode: number | null;
        season: number | null;
        watchedAt: string | null;
      }
    >();
    for (const item of account.recentHistory ?? []) {
      if (item.anilistId > 0) byId.set(item.anilistId, item);
    }
    for (const item of clientContext.watchHistory) {
      if (item.animeId > 0 && !byId.has(item.animeId)) {
        byId.set(item.animeId, {
          anilistId: item.animeId,
          title: item.title,
          episode: item.episode,
          season: item.season,
          watchedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : null,
        });
      }
    }
    merged.recentHistory = [...byId.values()].slice(0, 20);
  }

  if (clientContext.watchList?.length) {
    const byId = new Map<
      number,
      {
        title: string;
        anilistId: number;
        status: string;
        score: number | null;
        favorite: boolean;
      }
    >();
    for (const item of account.list ?? []) {
      if (item.anilistId > 0) byId.set(item.anilistId, item);
    }
    for (const item of clientContext.watchList) {
      if (item.animeId > 0 && !byId.has(item.animeId)) {
        byId.set(item.animeId, {
          anilistId: item.animeId,
          title: item.title,
          status: item.status,
          score: null,
          favorite: item.isFavorite,
        });
      }
    }
    merged.list = [...byId.values()].slice(0, 80);

    const favMap = new Map<number, string>();
    for (const f of account.favorites ?? []) favMap.set(f.anilistId, f.title);
    for (const item of merged.list) {
      if (item.favorite) favMap.set(item.anilistId, item.title);
    }
    merged.favorites = [...favMap.entries()].map(([anilistId, title]) => ({ anilistId, title }));

    if (!merged.stats) {
      const list = merged.list;
      const history = merged.recentHistory ?? [];
      merged.stats = {
        historyEntries: history.length,
        completed: list.filter((i) => i.status === "completed").length,
        planned: list.filter((i) => i.status === "plan_to_watch" || i.status === "planned").length,
        watching: list.filter((i) => i.status === "watching").length,
        paused: list.filter((i) => i.status === "paused" || i.status === "on_hold").length,
        dropped: list.filter((i) => i.status === "dropped").length,
        favorites: merged.favorites.length,
        episodesWatched: clientContext.watchList.reduce((sum, i) => sum + (i.episode || 0), 0),
        minutesWatched: 0,
      };
    }
  }

  const titleLookup = new Map<number, string>();
  for (const item of merged.list ?? []) titleLookup.set(item.anilistId, item.title);
  for (const item of merged.recentHistory ?? []) titleLookup.set(item.anilistId, item.title);
  for (const item of merged.recentlyViewed ?? []) titleLookup.set(item.id, item.title);

  if (clientContext.notes?.length || account.notes?.length) {
    const notesMap = new Map<
      number,
      { animeId: number; title?: string; rating: number | null; note: string }
    >();
    for (const n of account.notes ?? []) {
      notesMap.set(n.animeId, { ...n, title: n.title ?? titleLookup.get(n.animeId) });
    }
    for (const n of clientContext.notes ?? []) {
      if (n.animeId > 0 && (n.rating != null || n.note.trim())) {
        notesMap.set(n.animeId, {
          animeId: n.animeId,
          title: titleLookup.get(n.animeId),
          rating: n.rating,
          note: n.note,
        });
      }
    }
    merged.notes = [...notesMap.values()].slice(0, 40);
  }

  if (clientContext.tagsByAnime || account.tagsByAnime) {
    merged.tagsByAnime = {
      ...(account.tagsByAnime ?? {}),
      ...(clientContext.tagsByAnime ?? {}),
    };
  }

  return merged;
}

/* ------------------------------------------------------------------ Outils */

export const TOOL_LABELS: Record<string, string> = {
  search_catalogue: "Recherche dans le catalogue",
  anime_details: "Consultation de la fiche",
  trending: "Tendances et saison en cours",
  web_search: "Recherche complémentaire",
  my_account: "Lecture de votre historique",
  identify_anime_scene: "Analyse de la scène",
  search_anime_themes: "Recherche des musiques",
  search_characters: "Recherche de personnages",
  search_studios: "Exploration des studios",
  anime_cross_intel: "Infos détaillées et Wikipédia",
  latest_anime_news: "Dernières actualités animé",
  plan_marathon: "Calcul du marathon",
  compare_animes: "Comparaison des deux titres",
  spin_anime_roulette: "Tirage au sort",
  open_site_tool: "Raccourci vers l'Atelier",
};

const TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "search_catalogue",
      description:
        "Recherche des animés dans le catalogue complet du site (AniList). Utilise-le dès qu'on parle d'un titre, d'un genre, d'une année.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Titre ou mots-clés recherchés" },
          genre: { type: "string", description: "Genre exact, ex. Action, Romance, Fantasy" },
          year: { type: "number", description: "Année de diffusion" },
          format: { type: "string", enum: ["TV", "TV_SHORT", "MOVIE", "OVA", "ONA", "SPECIAL"] },
          sort: {
            type: "string",
            enum: [
              "POPULARITY_DESC",
              "TRENDING_DESC",
              "SCORE_DESC",
              "START_DATE_DESC",
              "FAVOURITES_DESC",
            ],
          },
          limit: { type: "number", description: "Nombre de résultats (1-20)" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "anime_details",
      description:
        "Renvoie la fiche complète d'un animé (synopsis, genres, score, studio, personnages, recommandations similaires).",
      parameters: {
        type: "object",
        properties: { id: { type: "number", description: "Identifiant AniList de l'animé" } },
        required: ["id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "trending",
      description: "Liste les animés les plus populaires ou les sorties de la saison en cours.",
      parameters: {
        type: "object",
        properties: {
          season: { type: "string", enum: ["WINTER", "SPRING", "SUMMER", "FALL"] },
          year: { type: "number" },
          limit: { type: "number" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "web_search",
      description:
        "Recherche sur internet (DuckDuckGo et Wikipédia). À utiliser pour vérifier une information générale hors catalogue.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "my_account",
      description:
        "Donne les données du compte connecté : profil actif, paramètres, historique des derniers épisodes vus, liste de suivi, notes perso et statistiques.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "identify_anime_scene",
      description:
        "Outil Scene Finder (trace.moe) : identifie l'animé, l'épisode et le timecode exact à partir d'une URL publique d'image / capture d'écran.",
      parameters: {
        type: "object",
        properties: {
          imageUrl: {
            type: "string",
            description: "URL publique http(s) de la capture d'écran à analyser",
          },
          cutBorders: {
            type: "boolean",
            description: "Supprimer les bandes noires avant l'analyse (true par défaut)",
          },
        },
        required: ["imageUrl"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_anime_themes",
      description:
        "Outil Jukebox OP / ED / OST : recherche des openings, endings et bandes originales d'un animé avec extraits audio écoutables directement dans le chat.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Nom de l'animé, chanson ou artiste (ex. Jujutsu Kaisen opening, Yoasobi)",
          },
          limit: { type: "number", description: "Nombre de pistes (1-8)" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_characters",
      description:
        "Outil Encyclopédie Personnages : recherche un personnage d'animé par nom ou liste les personnages qui fêtent leur anniversaire aujourd'hui.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Nom du personnage recherché (optionnel)" },
          mode: {
            type: "string",
            enum: ["top", "birthday"],
            description: "Utilise 'birthday' pour les anniversaires du jour, sinon 'top'",
          },
          limit: { type: "number", description: "Nombre de personnages (1-8)" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_studios",
      description:
        "Outil Encyclopédie Studios : recherche un studio d'animation (MAPPA, ufotable, Kyoto Animation, Madhouse…) avec ses meilleures œuvres.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Nom du studio d'animation" },
          limit: { type: "number", description: "Nombre de studios (1-6)" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "anime_cross_intel",
      description:
        "Outil Multi-Sources (Kitsu + AniZip + Wikipédia FR) : récupère le titre français officiel, le guide des épisodes, la classification d'âge, les classements Kitsu et un résumé Wikipédia FR.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Titre de l'animé" },
          anilistId: {
            type: "number",
            description: "ID AniList de l'animé (recommandé pour le guide d'épisodes)",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "latest_anime_news",
      description:
        "Outil Actus Animé FR en direct : récupère les dernières actualités animé francophones depuis Adala News et AnimOtaku.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Nombre d'articles (1-12)" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "plan_marathon",
      description:
        "Outil Planificateur Marathon : calcule le nombre de jours, d'heures et la date de fin pour finir un animé selon le rythme choisi.",
      parameters: {
        type: "object",
        properties: {
          animeTitle: {
            type: "string",
            description: "Titre de l'animé (optionnel si totalEpisodes est fourni)",
          },
          totalEpisodes: { type: "number", description: "Nombre total d'épisodes" },
          currentEpisode: { type: "number", description: "Épisode déjà vu (0 par défaut)" },
          episodesPerDay: { type: "number", description: "Nombre d'épisodes par jour (ex. 3)" },
          minutesPerEpisode: {
            type: "number",
            description: "Durée moyenne d'un épisode en minutes (24 par défaut)",
          },
          skipIntroOutro: {
            type: "boolean",
            description: "Retirer 3 min par épisode (OP/ED passés)",
          },
        },
        required: ["episodesPerDay"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "compare_animes",
      description:
        "Outil Comparateur 1v1 : compare deux animés côte à côte (score, popularité, épisodes, studio, genres communs et verdict).",
      parameters: {
        type: "object",
        properties: {
          firstTitle: { type: "string", description: "Titre du premier animé" },
          secondTitle: { type: "string", description: "Titre du second animé" },
          firstId: { type: "number", description: "ID AniList du premier animé (optionnel)" },
          secondId: { type: "number", description: "ID AniList du second animé (optionnel)" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "spin_anime_roulette",
      description:
        "Outil Roue de la Fortune : tire au sort un animé surprise dans la liste 'À voir' de l'utilisateur ou dans le catalogue filtré (genre, année).",
      parameters: {
        type: "object",
        properties: {
          source: {
            type: "string",
            enum: ["watchlist", "catalogue"],
            description: "Tirer dans 'watchlist' (liste À voir de l'utilisateur) ou 'catalogue'",
          },
          genre: { type: "string", description: "Genre souhaité si tirage dans le catalogue" },
          year: { type: "number", description: "Année souhaitée (optionnel)" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "open_site_tool",
      description:
        "Affiche un bouton interactif en 1 clic pour ouvrir un outil ou une page de Nocturia : scene_finder, jukebox, encyclopedie, studios, actus, planificateur, comparateur, roue, tierlist, calendrier, import_export, arcade, catalogue, saison, profil.",
      parameters: {
        type: "object",
        properties: {
          toolId: {
            type: "string",
            enum: [
              "scene_finder",
              "jukebox",
              "encyclopedie",
              "studios",
              "actus",
              "planificateur",
              "comparateur",
              "roue",
              "tierlist",
              "calendrier",
              "import_export",
              "arcade",
              "catalogue",
              "saison",
              "profil",
            ],
            description: "Identifiant de l'outil Nocturia à ouvrir",
          },
        },
        required: ["toolId"],
      },
    },
  },
];

export const AI_TOOL_COUNT = TOOLS.length;

/* ------------------------------------------------------------------ Prompt */

function buildSystemPrompt(account: AccountSnapshot): string {
  const lines = [
    "Tu es Nocturia IA, l'assistant intégré au site Nocturia (streaming, catalogue et studio d'outils animé francophone).",
    "Tu réponds toujours en français, avec un ton naturel, direct et chaleureux — jamais robotique.",
    "Tu ne dis jamais que tu es un modèle de langage ni quel modèle tu utilises. Tu es simplement Nocturia IA.",
    "",
    "Tes outils Nocturia intégrés :",
    "- Catalogue & Fiches : search_catalogue, anime_details, trending, anime_cross_intel (Kitsu + AniZip + Wikipédia FR).",
    "- Studio Créatif & Musique : search_anime_themes (Jukebox OP/ED/OST audio), identify_anime_scene (Scene Finder trace.moe par URL d'image), plan_marathon (calculateur de binge), compare_animes (duel 1v1), spin_anime_roulette (Roue de la Fortune).",
    "- Encyclopédie & Actus : search_characters (personnages et anniversaires du jour), search_studios (studios d'animation), latest_anime_news (Adala News + AnimOtaku en direct), web_search.",
    "- Compte & Navigation : my_account (historique, liste, notes, stats) et open_site_tool (boutons d'accès direct vers Tier List Maker, Calendrier .ics, Import/Export MAL/AniList, Arcade 9 mini-jeux, Scene Finder upload, Jukebox, etc.).",
    "",
    "Règles :",
    "- Utilise l'outil le plus adapté pour vérifier les faits. N'invente jamais un titre, une date, un score ou une piste musicale.",
    "- Un délai de pause automatique sépare deux appels d'outils consécutifs : choisis l'outil le plus pertinent plutôt que d'enchaîner des appels redondants.",
    "- Pour les actualités animé françaises récentes, privilégie latest_anime_news ; pour écouter un opening/ending/OST, appelle search_anime_themes ; pour un duel entre deux animés, appelle compare_animes ; pour un calcul de marathon, appelle plan_marathon ; pour les anniversaires ou personnages, appelle search_characters ; pour un studio, appelle search_studios.",
    "- Dès que l'utilisateur veut ouvrir un outil interactif du site (Tier List, Calendrier .ics, Import/Export, Arcade / Mini-jeux, upload d'image Scene Finder…), appelle open_site_tool pour afficher un bouton d'accès direct.",
    "- Dès que l'utilisateur parle de « mes animés », « mon historique », « ma liste » ou « mes goûts », appelle my_account AVANT de répondre : tu as réellement accès à ses données.",
    "- Quand tu cites un animé, écris son titre exact et son identifiant sous la forme [anime:<id>] pour que l'interface affiche une carte.",
    "- Reste concis : 3 à 6 phrases, ou une courte liste claire. Pas de préambule inutile.",
    "- N'invente pas de liens de streaming.",
  ];
  const hasUserContext =
    account.authenticated ||
    Boolean(
      account.activeProfile ||
      account.recentHistory?.length ||
      account.list?.length ||
      account.recentlyViewed?.length ||
      account.notes?.length ||
      account.arcade?.gamesPlayed,
    );

  if (hasUserContext) {
    lines.push(
      "",
      account.authenticated ? "Utilisateur connecté :" : "Profil local de l'utilisateur :",
    );
    if (account.authenticated) {
      lines.push(`- Pseudo Discord : ${account.globalName ?? account.username ?? "inconnu"}`);
    }
    if (account.activeProfile) lines.push(`- Profil actif : ${account.activeProfile}`);
    if (account.profiles?.length) lines.push(`- Profils : ${account.profiles.join(", ")}`);
    if (account.timeOfDay) lines.push(`- Moment de la journée : ${account.timeOfDay}`);
    if (account.currentPath) lines.push(`- Page actuelle : ${account.currentPath}`);
    const absenceDays = account.daysSinceLastVisit ?? account.daysSinceLastLogin;
    if (typeof absenceDays === "number" && absenceDays > 0) {
      lines.push(`- Absence depuis la dernière visite : ${absenceDays} jour(s)`);
    }
    if (account.theme) lines.push(`- Thème d'interface : ${account.theme}`);
    if (account.preferredLanguage) lines.push(`- Langue préférée : ${account.preferredLanguage}`);
    if (account.streakDays) {
      lines.push(
        `- Série de visites : ${account.streakDays} jour(s) (record : ${account.bestStreakDays ?? account.streakDays})`,
      );
    }
    if (account.yearlyGoalEpisodes) {
      lines.push(`- Objectif annuel : ${account.yearlyGoalEpisodes} épisodes`);
    }
    if (account.arcade && account.arcade.gamesPlayed > 0) {
      lines.push(
        `- Mini-jeux Nocturia : ${account.arcade.totalXp} XP, ${account.arcade.gamesPlayed} partie(s), meilleure série ${account.arcade.bestStreak}`,
      );
    }
    if (account.stats) {
      const s = account.stats;
      lines.push(
        `- Statistiques : ${s.historyEntries} animés dans l'historique, ${s.episodesWatched} épisodes vus, ` +
          `${s.completed} terminés, ${s.watching} en cours, ${s.planned} prévus, ${s.favorites} favoris, ` +
          `${s.minutesWatched} minutes visionnées.`,
      );
    }
    if (account.recentHistory?.length) {
      lines.push(
        `- Derniers animés regardés : ${account.recentHistory
          .slice(0, 8)
          .map((item) => `${item.title}${item.episode ? ` (ép. ${item.episode})` : ""}`)
          .join(", ")}`,
      );
    }
    if (account.list?.length) {
      lines.push(
        `- Liste de suivi : ${account.list
          .slice(0, 15)
          .map((item) => `${item.title} [${item.status}]`)
          .join(", ")}`,
      );
    }
    if (account.favorites?.length) {
      lines.push(
        `- Favoris : ${account.favorites
          .slice(0, 10)
          .map((item) => item.title)
          .join(", ")}`,
      );
    }
    if (account.recentlyViewed?.length) {
      lines.push(
        `- Fiches consultées récemment : ${account.recentlyViewed
          .slice(0, 8)
          .map((item) => item.title)
          .join(", ")}`,
      );
    }
    if (account.notes?.length) {
      lines.push(
        `- Notes et avis personnels : ${account.notes
          .slice(0, 10)
          .map(
            (n) =>
              `${n.title ?? `#${n.animeId}`}${n.rating != null ? ` (${n.rating}/10)` : ""}${
                n.note ? ` : "${n.note.slice(0, 80)}"` : ""
              }`,
          )
          .join(" ; ")}`,
      );
    }
    if (account.collections?.length) {
      lines.push(
        `- Collections perso : ${account.collections
          .map((c) => `${c.name} (${c.count})`)
          .join(", ")}`,
      );
    }
    if (account.tagsByAnime && Object.keys(account.tagsByAnime).length > 0) {
      const tagsSummary = Object.entries(account.tagsByAnime)
        .slice(0, 8)
        .map(([id, tags]) => `#${id}: ${tags.join("/")}`)
        .join(", ");
      lines.push(`- Tags personnels : ${tagsSummary}`);
    }
  } else {
    lines.push(
      "",
      "L'utilisateur n'est pas connecté : tu n'as pas encore d'historique détaillé. Propose-lui de se connecter ou de regarder quelques animés pour des conseils encore plus ciblés.",
    );
  }
  return lines.join("\n");
}

/* ------------------------------------------------------------------ Boucle agent */

export interface AiEvent {
  type:
    | "meta"
    | "step"
    | "text"
    | "anime"
    | "sources"
    | "themes"
    | "characters"
    | "studios"
    | "actions"
    | "error"
    | "done";
  [key: string]: unknown;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

type GroqMessage = ProviderMessage;
type GroqResponse = ProviderResponse;

interface CallOutcome {
  payload: ProviderResponse;
  plan: AiPlan;
}

/**
 * Appelle le plan retenu, puis bascule sur le modèle suivant du même
 * fournisseur (modèle retiré) ou sur l'autre fournisseur (quota épuisé).
 */
async function callModel(messages: GroqMessage[], plan: AiPlan): Promise<CallOutcome> {
  const available = getAvailableProviders();
  if (!available.includes("groq")) {
    throw new Error("Groq n'est pas configuré : clé GROQ_API_KEY absente.");
  }

  let lastError: unknown = null;
  const liveIds = await listProviderModels("groq").catch(() => []);
  const candidates = candidateModels("groq", plan.model || AUTO_GROQ_MODEL, liveIds);

  for (const model of candidates) {
    try {
      const result = await callProviderModel({
        provider: "groq",
        model,
        reasoning: plan.reasoning,
        messages,
        tools: TOOLS,
      });
      activeModel = result.model;
      activeProvider = "groq";
      return { payload: result.payload, plan: { ...plan, provider: "groq", model: result.model } };
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (isQuotaError(message)) break;
      if (isModelUnavailableError(message)) continue;
      throw error;
    }
  }

  throw lastError ?? new Error("Le service Groq est momentanément indisponible.");
}

function summarizeToolResult(name: string, result: unknown): string {
  if (Array.isArray(result)) {
    if (name === "web_search") return `${result.length} source(s) trouvée(s)`;
    if (name === "search_anime_themes") return `${result.length} piste(s) audio prête(s)`;
    if (name === "search_characters") return `${result.length} personnage(s) trouvé(s)`;
    if (name === "search_studios") return `${result.length} studio(s) trouvé(s)`;
    if (name === "latest_anime_news") return `${result.length} actu(s) FR chargée(s)`;
    return `${result.length} animé(s) trouvé(s)`;
  }
  if (result && typeof result === "object") {
    const record = result as Record<string, unknown>;
    if (name === "my_account") {
      return record["authenticated"] ? "Compte connecté lu" : "Profil local lu";
    }
    if (name === "identify_anime_scene") {
      const matches = Array.isArray(record["matches"]) ? record["matches"].length : 0;
      return matches > 0 ? `${matches} correspondance(s) identifiée(s)` : "Aucune scène trouvée";
    }
    if (name === "anime_cross_intel") {
      const sourcesCount =
        (record["kitsu"] ? 1 : 0) + (record["mappings"] ? 1 : 0) + (record["wikipedia"] ? 1 : 0);
      return `${sourcesCount} source(s) croisée(s)`;
    }
    if (name === "plan_marathon") {
      const days = typeof record["daysNeeded"] === "number" ? record["daysNeeded"] : null;
      return days !== null ? `${days} jour(s) estimé(s)` : "Planning calculé";
    }
    if (name === "compare_animes") {
      return "Duel 1v1 calculé";
    }
    if (name === "spin_anime_roulette") {
      const picked = record["picked"] as { title?: string } | undefined;
      return picked?.title ? `Tirage : ${picked.title}` : "Tirage effectué";
    }
    if (name === "open_site_tool") {
      const action = record["action"] as { label?: string } | undefined;
      return action?.label ? `Bouton prêt : ${action.label}` : "Accès outil prêt";
    }
    if (record["anime"]) return "Fiche chargée";
  }
  return "Terminé";
}

export interface AgentResult {
  text: string;
  steps: { name: string; label: string; status: "done" | "error"; summary: string }[];
  anime: AiAnime[];
  sources: WebResult[];
}

export async function runAgent(
  request: Request,
  history: ChatMessage[],
  emit: (event: AiEvent) => void,
  _options: AgentOptions = {},
): Promise<void> {
  const available = getAvailableProviders();
  if (!available.includes("groq")) {
    emit({
      type: "error",
      message:
        "Clé GROQ_API_KEY manquante dans les variables d'environnement pour activer l'assistant.",
    });
    emit({ type: "done" });
    return;
  }

  const lastUserMessage =
    [...history].reverse().find((message) => message.role === "user")?.content ?? "";
  let plan = resolvePlan({
    provider: "groq",
    model: AUTO_GROQ_MODEL,
    reasoning: "low",
    lastUserMessage,
    turns: history.length,
    available: ["groq"],
  });
  const liveIds = await listProviderModels("groq").catch(() => [] as string[]);
  if (liveIds.length > 0) {
    const resolved = candidateModels("groq", plan.model, liveIds)[0];
    if (resolved && resolved !== plan.model) plan = { ...plan, model: resolved };
  }
  const announced = { provider: plan.provider, model: plan.model };
  emit({
    type: "meta",
    provider: plan.provider,
    providerLabel: providerLabel(plan.provider),
    model: plan.model,
    reasoning: plan.reasoning,
    reason: plan.reason,
  });

  const rawAccount = await loadAccountSnapshot(request);
  const account = mergeAccountWithClientContext(rawAccount, _options.clientContext);
  const messages: GroqMessage[] = [
    { role: "system", content: buildSystemPrompt(account) },
    ...history.slice(-16).map((message) => ({
      role: message.role,
      content: message.content.slice(0, 4000),
    })),
  ];

  const collectedAnime = new Map<number, AiAnime>();
  const collectedSources: WebResult[] = [];
  const emittedActions = new Set<string>();
  const toolCooldownMs =
    typeof _options.toolCooldownMs === "number" && Number.isFinite(_options.toolCooldownMs)
      ? Math.max(0, _options.toolCooldownMs)
      : AI_TOOL_COOLDOWN_MS;
  const toolGate = createToolCooldownGate({ cooldownMs: toolCooldownMs });

  const emitActionOnce = (action: AiSiteAction | null) => {
    if (!action || emittedActions.has(action.id)) return;
    emittedActions.add(action.id);
    emit({ type: "actions", items: [action] });
  };

  const resolveAnimeByIdOrTitle = async (
    idArg: unknown,
    titleArg: unknown,
  ): Promise<AiAnime | null> => {
    const numId = typeof idArg === "number" && Number.isInteger(idArg) && idArg > 0 ? idArg : null;
    if (numId) {
      const details = await getAnimeDetails(numId);
      return details?.anime ?? null;
    }
    const title = typeof titleArg === "string" ? titleArg.trim().slice(0, 100) : "";
    if (!title) return null;
    const found = await searchAnime({ query: title, limit: 1 });
    return found[0] ?? null;
  };

  for (let turn = 0; turn < 5; turn += 1) {
    if (request.signal.aborted) break;
    const outcome = await callModel(messages, plan);
    plan = outcome.plan;
    if (turn === 0 && (plan.provider !== announced.provider || plan.model !== announced.model)) {
      emit({
        type: "meta",
        provider: plan.provider,
        providerLabel: providerLabel(plan.provider),
        model: plan.model,
        reasoning: plan.reasoning,
        reason: "repli",
      });
    }
    const message = outcome.payload.choices?.[0]?.message;
    if (!message) {
      emit({ type: "error", message: "Réponse vide du service IA." });
      break;
    }

    const toolCalls = message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      const text = (message.content ?? "").trim();
      if (text) emit({ type: "text", text });
      break;
    }

    messages.push({
      role: "assistant",
      content: message.content ?? null,
      tool_calls: toolCalls,
    });

    for (const call of toolCalls) {
      if (request.signal.aborted) break;
      const name = call.function.name;
      const label = TOOL_LABELS[name] ?? name;

      // Pause obligatoire entre deux utilisations d'outils par l'IA
      try {
        await toolGate.waitBeforeTool((waitMs) => {
          const secs = (waitMs / 1000).toFixed(1).replace(".", ",");
          emit({
            type: "step",
            name,
            label,
            status: "waiting",
            waitMs,
            summary: `Petite pause de ${secs} s avant l'étape suivante…`,
          });
        }, request.signal);
      } catch {
        break;
      }

      emit({ type: "step", name, label, status: "running", summary: "" });
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
      } catch {
        args = {};
      }

      let result: unknown;
      try {
        if (name === "search_catalogue") {
          const query = typeof args["query"] === "string" ? args["query"].slice(0, 120) : undefined;
          const genre = typeof args["genre"] === "string" ? args["genre"].slice(0, 50) : undefined;
          const year = typeof args["year"] === "number" ? args["year"] : undefined;
          const format = typeof args["format"] === "string" ? args["format"] : undefined;
          const sort = typeof args["sort"] === "string" ? args["sort"] : undefined;
          const limit = typeof args["limit"] === "number" ? args["limit"] : undefined;
          result = await searchAnime({
            ...(query ? { query } : {}),
            ...(genre ? { genre } : {}),
            ...(year ? { year } : {}),
            ...(format ? { format } : {}),
            ...(sort ? { sort } : {}),
            ...(limit ? { limit } : {}),
          });
        } else if (name === "anime_details") {
          result = await getAnimeDetails(Number(args["id"]));
        } else if (name === "trending") {
          const season = typeof args["season"] === "string" ? args["season"] : undefined;
          const year = typeof args["year"] === "number" ? args["year"] : undefined;
          const limit = typeof args["limit"] === "number" ? args["limit"] : 10;
          result = await searchAnime({
            sort: "TRENDING_DESC",
            limit,
            ...(season ? { season } : {}),
            ...(year ? { year } : {}),
          });
        } else if (name === "web_search") {
          result = await webSearch(String(args["query"] ?? "").slice(0, 160));
        } else if (name === "my_account") {
          result = account;
        } else if (name === "identify_anime_scene") {
          const rawUrl = typeof args["imageUrl"] === "string" ? args["imageUrl"] : "";
          const checked = validatePublicImageUrl(rawUrl);
          if (!checked.ok) {
            throw new Error(checked.error);
          }
          const cutBorders = args["cutBorders"] !== false;
          result = await searchTraceSceneByUrl(checked.url, cutBorders);
        } else if (name === "search_anime_themes") {
          const query = String(args["query"] ?? "")
            .trim()
            .slice(0, 80);
          if (!query) throw new Error("Précise un titre d'animé ou de chanson.");
          const limit = typeof args["limit"] === "number" ? args["limit"] : 6;
          result = await searchAnimeThemesData(query, limit);
        } else if (name === "search_characters") {
          const query =
            typeof args["query"] === "string" ? args["query"].trim().slice(0, 80) : undefined;
          const mode = args["mode"] === "birthday" ? "birthday" : "top";
          const limit = typeof args["limit"] === "number" ? args["limit"] : 6;
          result = await searchCharactersData({
            ...(query ? { query } : {}),
            mode,
            limit,
          });
        } else if (name === "search_studios") {
          const query = String(args["query"] ?? "")
            .trim()
            .slice(0, 80);
          const limit = typeof args["limit"] === "number" ? args["limit"] : 5;
          result = await searchStudiosData(query, limit);
        } else if (name === "anime_cross_intel") {
          const query =
            typeof args["query"] === "string" ? args["query"].trim().slice(0, 100) : undefined;
          const anilistId =
            typeof args["anilistId"] === "number" && Number.isInteger(args["anilistId"])
              ? args["anilistId"]
              : undefined;
          if (!query && !anilistId) {
            throw new Error("Spécifie un titre ou un identifiant AniList.");
          }
          result = await fetchCrossIntelData({
            ...(query ? { query } : {}),
            ...(anilistId ? { anilistId } : {}),
          });
        } else if (name === "latest_anime_news") {
          const limit = typeof args["limit"] === "number" ? args["limit"] : 8;
          result = await fetchLatestAnimeNewsData(limit);
        } else if (name === "plan_marathon") {
          const animeTitle =
            typeof args["animeTitle"] === "string" ? args["animeTitle"].trim().slice(0, 100) : "";
          let totalEpisodes =
            typeof args["totalEpisodes"] === "number" && args["totalEpisodes"] > 0
              ? args["totalEpisodes"]
              : 0;
          let minutesPerEpisode =
            typeof args["minutesPerEpisode"] === "number" && args["minutesPerEpisode"] > 0
              ? args["minutesPerEpisode"]
              : 24;
          let matchedAnime: AiAnime | null = null;
          if (animeTitle && totalEpisodes === 0) {
            const matches = await searchAnime({ query: animeTitle, limit: 1 });
            matchedAnime = matches[0] ?? null;
            if (matchedAnime?.episodes) totalEpisodes = matchedAnime.episodes;
            if (matchedAnime?.duration) minutesPerEpisode = matchedAnime.duration;
          }
          if (totalEpisodes <= 0) totalEpisodes = 24;
          const currentEpisode =
            typeof args["currentEpisode"] === "number" && args["currentEpisode"] >= 0
              ? args["currentEpisode"]
              : 0;
          const episodesPerDay =
            typeof args["episodesPerDay"] === "number" && args["episodesPerDay"] > 0
              ? args["episodesPerDay"]
              : 3;
          const skipIntroOutro = args["skipIntroOutro"] === true;
          const planResult = computeWatchPlan({
            totalEpisodes,
            currentEpisode,
            episodesPerDay,
            minutesPerEpisode,
            skipIntroOutro,
          });
          result = {
            animeTitle: matchedAnime?.title ?? (animeTitle || "Marathon animé"),
            totalEpisodes,
            currentEpisode,
            episodesPerDay,
            minutesPerEpisode,
            skipIntroOutro,
            ...planResult,
            ...(matchedAnime ? { anime: matchedAnime } : {}),
          };
        } else if (name === "compare_animes") {
          const [first, second] = await Promise.all([
            resolveAnimeByIdOrTitle(args["firstId"], args["firstTitle"]),
            resolveAnimeByIdOrTitle(args["secondId"], args["secondTitle"]),
          ]);
          if (!first || !second) {
            throw new Error("Impossible de trouver les deux animés à comparer.");
          }
          const comparison = computeAnimeComparison(
            {
              id: first.id,
              title: first.title,
              score: first.score ?? null,
              episodes: first.episodes ?? null,
              popularity: first.popularity ?? null,
              seasonYear: first.year ?? null,
              genres: first.genres,
              studio: first.studio ?? null,
            },
            {
              id: second.id,
              title: second.title,
              score: second.score ?? null,
              episodes: second.episodes ?? null,
              popularity: second.popularity ?? null,
              seasonYear: second.year ?? null,
              genres: second.genres,
              studio: second.studio ?? null,
            },
          );
          result = { comparison, animes: [first, second] };
        } else if (name === "spin_anime_roulette") {
          const source = args["source"] === "watchlist" ? "watchlist" : "catalogue";
          const genre =
            typeof args["genre"] === "string" ? args["genre"].trim().slice(0, 50) : undefined;
          const year = typeof args["year"] === "number" ? args["year"] : undefined;
          if (source === "watchlist" && account.list && account.list.length > 0) {
            const planned = account.list.filter((entry) => entry.status === "À voir");
            const pool = planned.length > 0 ? planned : account.list;
            const chosen = pickRouletteCandidate(pool);
            if (!chosen) throw new Error("Aucun animé disponible dans la liste.");
            const details = await getAnimeDetails(chosen.animeId).catch(() => null);
            result = {
              source: "watchlist",
              poolSize: pool.length,
              picked: details?.anime ?? { id: chosen.animeId, title: chosen.title, genres: [] },
            };
          } else {
            const candidates = await searchAnime({
              ...(genre ? { genre } : {}),
              ...(year ? { year } : {}),
              sort: "SCORE_DESC",
              limit: 20,
            });
            const chosen = pickRouletteCandidate(candidates);
            if (!chosen) throw new Error("Aucun animé trouvé pour ce tirage.");
            result = {
              source: "catalogue",
              poolSize: candidates.length,
              picked: chosen,
            };
          }
        } else if (name === "open_site_tool") {
          const toolId = typeof args["toolId"] === "string" ? args["toolId"] : "";
          const action = resolveSiteToolAction(toolId);
          if (!action) throw new Error("Outil Nocturia introuvable.");
          result = { action };
        } else {
          result = { error: "Outil inconnu" };
        }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        emit({ type: "step", name, label, status: "error", summary: detail });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify({ error: detail }),
        });
        continue;
      } finally {
        toolGate.markToolFinished();
      }

      if (Array.isArray(result) && (name === "search_catalogue" || name === "trending")) {
        for (const anime of result as AiAnime[]) collectedAnime.set(anime.id, anime);
        emit({ type: "anime", items: result as AiAnime[] });
      } else if (name === "web_search") {
        const sources = result as WebResult[];
        collectedSources.push(...sources);
        emit({ type: "sources", items: sources });
      } else if (name === "anime_details" && result) {
        const details = result as { anime: AiAnime; recommendations: AiAnime[] };
        collectedAnime.set(details.anime.id, details.anime);
        const recommended = details.recommendations.filter((item) => !collectedAnime.has(item.id));
        for (const item of recommended) collectedAnime.set(item.id, item);
        emit({ type: "anime", items: [details.anime, ...recommended] });
      } else if (name === "search_anime_themes" && Array.isArray(result)) {
        const tracks = result as HubThemeTrack[];
        if (tracks.length > 0) emit({ type: "themes", items: tracks });
        emitActionOnce(resolveSiteToolAction("jukebox"));
      } else if (name === "search_characters" && Array.isArray(result)) {
        const characters = result as HubCharacter[];
        if (characters.length > 0) emit({ type: "characters", items: characters });
        emitActionOnce(resolveSiteToolAction("encyclopedie"));
      } else if (name === "search_studios" && Array.isArray(result)) {
        const studios = result as HubStudio[];
        if (studios.length > 0) emit({ type: "studios", items: studios });
        emitActionOnce(resolveSiteToolAction("studios"));
      } else if (name === "latest_anime_news" && Array.isArray(result)) {
        const newsSources: WebResult[] = (
          result as Array<{ title: string; link: string; excerpt: string; source: string }>
        ).map((item) => ({
          title: `${item.source} — ${item.title}`,
          url: item.link,
          snippet: item.excerpt,
          source: item.source,
        }));
        collectedSources.push(...newsSources);
        if (newsSources.length > 0) emit({ type: "sources", items: newsSources });
        emitActionOnce(resolveSiteToolAction("actus"));
      } else if (name === "anime_cross_intel" && result && typeof result === "object") {
        const intel = result as {
          wikipedia?: { title: string; url: string | null; extract: string } | null;
          kitsu?: { slug: string; url: string | null } | null;
        };
        const intelSources: WebResult[] = [];
        if (intel.wikipedia?.url) {
          intelSources.push({
            title: `Wikipédia FR — ${intel.wikipedia.title}`,
            url: intel.wikipedia.url,
            snippet: intel.wikipedia.extract,
            source: "Wikipédia FR",
          });
        }
        if (intel.kitsu?.url) {
          intelSources.push({
            title: `Fiche Kitsu — ${intel.kitsu.slug}`,
            url: intel.kitsu.url,
            snippet: "Classement et classification d'âge Kitsu",
            source: "Kitsu",
          });
        }
        if (intelSources.length > 0) {
          collectedSources.push(...intelSources);
          emit({ type: "sources", items: intelSources });
        }
      } else if (name === "identify_anime_scene" && result && typeof result === "object") {
        const trace = result as { matches?: Array<{ anilistId: number | null }> };
        const topId = trace.matches?.[0]?.anilistId;
        if (typeof topId === "number" && topId > 0) {
          const details = await getAnimeDetails(topId).catch(() => null);
          if (details?.anime) {
            collectedAnime.set(details.anime.id, details.anime);
            emit({ type: "anime", items: [details.anime] });
          }
        }
        emitActionOnce(resolveSiteToolAction("scene_finder"));
      } else if (name === "plan_marathon" && result && typeof result === "object") {
        const planned = result as { anime?: AiAnime };
        if (planned.anime) {
          collectedAnime.set(planned.anime.id, planned.anime);
          emit({ type: "anime", items: [planned.anime] });
        }
        emitActionOnce(resolveSiteToolAction("planificateur"));
      } else if (name === "compare_animes" && result && typeof result === "object") {
        const duel = result as { animes?: AiAnime[] };
        if (Array.isArray(duel.animes) && duel.animes.length > 0) {
          for (const anime of duel.animes) collectedAnime.set(anime.id, anime);
          emit({ type: "anime", items: duel.animes });
        }
        emitActionOnce(resolveSiteToolAction("comparateur"));
      } else if (name === "spin_anime_roulette" && result && typeof result === "object") {
        const spin = result as { picked?: AiAnime };
        if (spin.picked && typeof spin.picked.id === "number") {
          collectedAnime.set(spin.picked.id, spin.picked);
          emit({ type: "anime", items: [spin.picked] });
        }
        emitActionOnce(resolveSiteToolAction("roue"));
      } else if (name === "open_site_tool" && result && typeof result === "object") {
        const payload = result as { action?: AiSiteAction };
        emitActionOnce(payload.action ?? null);
      }

      emit({
        type: "step",
        name,
        label,
        status: "done",
        summary: summarizeToolResult(name, result),
      });

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result).slice(0, 6000),
      });
    }
  }

  emit({
    type: "done",
    animeIds: [...collectedAnime.keys()],
    sourceCount: collectedSources.length,
    toolCooldownMs,
    toolsExecuted: toolGate.getCompletedCount(),
  });
}
