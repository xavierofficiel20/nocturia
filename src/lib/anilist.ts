import { queryOptions } from "@tanstack/react-query";
import { deduplicateOfficialCatalog } from "./catalog-dedup";
import {
  BLOCKED_ADULT_ANIME_IDS,
  filterSafeAnimeList,
  isBlockedAdultAnime,
  isBlockedAdultSearchQuery,
} from "./content-safety";

const ENDPOINT = "https://graphql.anilist.co";

export type Season = "WINTER" | "SPRING" | "SUMMER" | "FALL";

export interface Media {
  id: number;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
    userPreferred: string | null;
  };
  coverImage: { extraLarge: string | null; large: string | null; color: string | null };
  bannerImage: string | null;
  averageScore: number | null;
  genres: string[];
  seasonYear: number | null;
  startDate?: { year: number | null } | null;
  season: Season | null;
  format: string | null;
  episodes: number | null;
  status: string | null;
  description: string | null;
  popularity: number | null;
  trailer: { id: string; site: string } | null;
  studios: { nodes: { name: string }[] } | null;
  nextAiringEpisode: {
    episode: number;
    timeUntilAiring?: number | null;
    airingAt?: number | null;
  } | null;
  isLicensed?: boolean | null;
  isAdult?: boolean | null;
  isBlocked?: boolean;
  tags?: { name: string; isAdult?: boolean | null; rank?: number | null }[] | null;
  source?: string | null;
  duration?: number | null;
  catalogRelations?: {
    edges: { relationType: string; node: { id: number; format: string | null } }[];
  } | null;
  streamingEpisodes?: { title: string | null; thumbnail: string | null }[] | null;
}

export interface MediaDetail extends Media {
  duration: number | null;
  synonyms: string[] | null;
  characters: {
    edges: {
      role: string;
      node: { id: number; name: { full: string }; image: { large: string | null } };
      voiceActors: { id: number; name: { full: string }; image: { large: string | null } }[];
    }[];
  };
  recommendations: { nodes: { mediaRecommendation: Media | null }[] };
  relations: { edges: { relationType: string; node: AniListRelationMedia }[] };
  streamingEpisodes: { title: string | null; thumbnail: string | null }[];
  seriesRoot: {
    id: number;
    title: { romaji: string | null; english: string | null; native: string | null };
    synonyms: string[];
    year: number | null;
    targetSeason: number;
    seasons: {
      anilistId?: number | undefined;
      season: number;
      episodeCount: number;
      name?: string | undefined;
      year?: number | undefined;
      status?: string | null | undefined;
      expectedEpisodes?: number | null | undefined;
    }[];
  };
}

export interface AniListRelationMedia {
  id: number;
  format: string | null;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
    userPreferred: string | null;
  };
  synonyms: string[] | null;
  seasonYear: number | null;
  startDate: { year: number | null } | null;
  episodes: number | null;
  status?: string | null | undefined;
  nextAiringEpisode?: { episode: number } | null | undefined;
  relations?: { edges: { relationType: string; node: AniListRelationMedia }[] } | undefined;
}

export interface AniListSeasonNode {
  id: number;
  format: string | null;
  title: { romaji: string | null; english: string | null; native: string | null };
  seasonYear: number | null;
  startDate: { year: number | null } | null;
  episodes: number | null;
  status: string | null;
  nextAiringEpisode: { episode: number } | null;
  relations: { edges: { relationType: string; node: { id: number; format: string | null } }[] };
}

export interface PageInfo {
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  total: number;
}

const MEDIA_FIELDS = `
  id
  isAdult
  title { romaji english native userPreferred }
  coverImage { extraLarge large color }
  bannerImage
  averageScore
  genres
  seasonYear
  startDate { year }
  season
  format
  episodes
  status
  description(asHtml: false)
  popularity
  trailer { id site }
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode timeUntilAiring airingAt }
`;

const CATALOG_MEDIA_FIELDS = `
  ${MEDIA_FIELDS}
  isLicensed
  source
  duration
  catalogRelations: relations { edges { relationType node { id format } } }
`;

const HOME_MEDIA_FIELDS = `
  ${CATALOG_MEDIA_FIELDS}
  streamingEpisodes { title thumbnail }
`;

function relationMediaFields(depth: number): string {
  const nestedRelations =
    depth > 1
      ? `relations { edges { relationType node { ${relationMediaFields(depth - 1)} } } }`
      : "";
  return `
    id
    format
    title { romaji english native userPreferred }
    synonyms
    seasonYear
    startDate { year }
    episodes
    status
    nextAiringEpisode { episode }
    ${nestedRelations}
  `;
}

export function getAniListSeriesRoot(
  media: Pick<
    MediaDetail,
    "id" | "title" | "seasonYear" | "startDate" | "synonyms" | "episodes" | "relations"
  > &
    Partial<Pick<MediaDetail, "status" | "nextAiringEpisode">>,
): MediaDetail["seriesRoot"] {
  let currentRelations = media.relations;
  let rootId = media.id;
  let rootMedia: AniListRelationMedia | null = null;
  let rootTitle = media.title;
  let rootSynonyms = media.synonyms ?? [];
  let rootYear = media.seasonYear ?? media.startDate?.year ?? null;
  let prequelCount = 0;
  for (let depth = 0; depth < 10; depth += 1) {
    const prequel = currentRelations.edges.find(
      (edge) =>
        edge.relationType === "PREQUEL" && ["TV", "TV_SHORT"].includes(edge.node.format ?? ""),
    )?.node;
    if (!prequel) break;
    prequelCount += 1;
    rootId = prequel.id;
    rootMedia = prequel;
    rootTitle = prequel.title;
    rootSynonyms = prequel.synonyms ?? [];
    rootYear = prequel.seasonYear ?? prequel.startDate?.year ?? rootYear;
    currentRelations = prequel.relations ?? { edges: [] };
  }
  const targetSeason = prequelCount + 1;
  const selfNode: AniListRelationMedia = {
    id: media.id,
    format: "TV",
    title: media.title,
    synonyms: media.synonyms,
    seasonYear: media.seasonYear,
    startDate: media.startDate ?? null,
    episodes: media.episodes,
    status: media.status,
    nextAiringEpisode: media.nextAiringEpisode,
    relations: media.relations,
  };
  const seasonDepths = new Map<number, { media: AniListRelationMedia; season: number }>([
    [selfNode.id, { media: selfNode, season: targetSeason }],
  ]);
  const seasonQueue: AniListRelationMedia[] = [selfNode];
  if (rootMedia && rootMedia.id !== selfNode.id) {
    seasonDepths.set(rootMedia.id, { media: rootMedia, season: 1 });
    seasonQueue.push(rootMedia);
  }
  for (let index = 0; index < seasonQueue.length; index += 1) {
    const current = seasonQueue[index]!;
    const depth = seasonDepths.get(current.id)?.season ?? 1;
    for (const edge of current.relations?.edges ?? []) {
      if (!["TV", "TV_SHORT"].includes(edge.node.format ?? "")) continue;
      if (edge.relationType !== "SEQUEL" && edge.relationType !== "PREQUEL") continue;
      const nextSeason = depth + (edge.relationType === "SEQUEL" ? 1 : -1);
      if (nextSeason < 1 || nextSeason > 30) continue;
      const existing = seasonDepths.get(edge.node.id);
      if (existing) {
        if (!existing.media.status && edge.node.status) {
          existing.media = { ...existing.media, status: edge.node.status };
        }
        if (!existing.media.nextAiringEpisode && edge.node.nextAiringEpisode) {
          existing.media = { ...existing.media, nextAiringEpisode: edge.node.nextAiringEpisode };
        }
        continue;
      }
      seasonDepths.set(edge.node.id, { media: edge.node, season: nextSeason });
      seasonQueue.push(edge.node);
    }
  }
  const seasons = [...seasonDepths.values()]
    .map(({ media: seasonMedia, season }) => ({
      anilistId: seasonMedia.id,
      season,
      episodeCount: Math.max(0, Number(seasonMedia.episodes) || 0),
      name: seasonMedia.title.english ?? seasonMedia.title.romaji ?? undefined,
      year: seasonMedia.seasonYear ?? seasonMedia.startDate?.year ?? undefined,
      status: seasonMedia.status,
      expectedEpisodes:
        seasonMedia.episodes ??
        (seasonMedia.nextAiringEpisode
          ? Math.max(0, seasonMedia.nextAiringEpisode.episode - 1)
          : null),
    }))
    .sort((a, b) => a.season - b.season);
  return {
    id: rootId,
    title: {
      romaji: rootTitle.romaji,
      english: rootTitle.english,
      native: rootTitle.native,
    },
    synonyms: rootSynonyms,
    year: rootYear,
    targetSeason: prequelCount + 1,
    seasons,
  };
}

const SEASON_NODE_FIELDS = `
  id
  format
  title { romaji english native }
  seasonYear
  startDate { year }
  episodes
  status
  nextAiringEpisode { episode }
  relations { edges { relationType node { id format } } }
`;

async function fetchAniListSeasonNode(id: number): Promise<AniListSeasonNode> {
  const data = await anilist<{ Media?: AniListSeasonNode | null }>(
    `query ($id: Int) { Media(id: $id, type: ANIME) { ${SEASON_NODE_FIELDS} } }`,
    { id },
  );
  if (!data.Media) {
    throw new Error("AniList Media introuvable");
  }
  return data.Media;
}

/** Resolves the TV/TV_SHORT prequel-sequel chain, capped at eight seasons. */
export async function fetchAniListSeasonChain(anilistId: number): Promise<AniListSeasonNode[]> {
  if (!Number.isSafeInteger(anilistId) || anilistId <= 0) {
    throw new Error("AniList ID invalide pour la résolution des saisons");
  }
  const eligible = (format: string | null) => format === "TV" || format === "TV_SHORT";
  const visited = new Map<number, AniListSeasonNode>();
  const initial = await fetchAniListSeasonNode(anilistId);
  visited.set(initial.id, initial);

  const prequels: AniListSeasonNode[] = [];
  let current = initial;
  while (prequels.length < 7) {
    const relation = current.relations.edges.find(
      (edge) => edge.relationType === "PREQUEL" && eligible(edge.node.format),
    );
    if (!relation || visited.has(relation.node.id)) break;
    current = await fetchAniListSeasonNode(relation.node.id);
    visited.set(current.id, current);
    prequels.unshift(current);
  }

  const seasons = [...prequels, initial];
  current = initial;
  while (seasons.length < 8) {
    const relation = current.relations.edges.find(
      (edge) => edge.relationType === "SEQUEL" && eligible(edge.node.format),
    );
    if (!relation || visited.has(relation.node.id)) break;
    current = await fetchAniListSeasonNode(relation.node.id);
    visited.set(current.id, current);
    seasons.push(current);
  }
  return seasons;
}

const ANILIST_MEMORY_CACHE_TTL_MS = 5 * 60 * 1000;
const ANILIST_MEMORY_CACHE_MAX = 200;
const ANILIST_RATE_LIMIT_DEFAULT_MS = 30_000;

const anilistMemoryCache = new Map<string, { expiresAt: number; data: unknown }>();
const anilistInFlight = new Map<string, Promise<unknown>>();
let anilistRateLimitedUntil = 0;

function buildAniListCacheKey(query: string, variables: Record<string, unknown>): string {
  return `${query.replace(/\s+/g, " ").trim()}::${JSON.stringify(variables)}`;
}

export async function anilist<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const cacheKey = buildAniListCacheKey(query, variables);
  const now = Date.now();
  const cached = anilistMemoryCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    // Refresh LRU position
    anilistMemoryCache.delete(cacheKey);
    anilistMemoryCache.set(cacheKey, cached);
    return cached.data as T;
  }

  if (now < anilistRateLimitedUntil) {
    if (cached) return cached.data as T;
    throw new Error("Trop de requêtes vers AniList. Réessaie dans quelques secondes.");
  }

  const inflight = anilistInFlight.get(cacheKey);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const promise = (async () => {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get("Retry-After"));
      const cooldownMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : ANILIST_RATE_LIMIT_DEFAULT_MS;
      anilistRateLimitedUntil = Date.now() + cooldownMs;
      if (cached) return cached.data as T;
      throw new Error("Trop de requêtes vers AniList. Réessaie dans quelques secondes.");
    }
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (!res.ok || json.errors?.length || !json.data) {
      if (cached) return cached.data as T;
      throw new Error(json.errors?.[0]?.message ?? `AniList ${res.status}`);
    }
    if (anilistMemoryCache.size >= ANILIST_MEMORY_CACHE_MAX) {
      const oldestKey = anilistMemoryCache.keys().next().value;
      if (oldestKey !== undefined) anilistMemoryCache.delete(oldestKey);
    }
    anilistMemoryCache.set(cacheKey, {
      expiresAt: Date.now() + ANILIST_MEMORY_CACHE_TTL_MS,
      data: json.data,
    });
    return json.data;
  })();

  anilistInFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    anilistInFlight.delete(cacheKey);
  }
}

/* ---------- helpers ---------- */
export type TitleFormat = "english" | "romaji" | "native";
let currentTitleFormat: TitleFormat = "english";

export function setPreferredTitleFormat(format: TitleFormat) {
  currentTitleFormat = format;
}

export function titleOf(m: Pick<Media, "title">, format: TitleFormat = currentTitleFormat): string {
  if (format === "romaji") {
    return m.title.romaji ?? m.title.userPreferred ?? m.title.english ?? "Sans titre";
  }
  if (format === "native") {
    return m.title.native ?? m.title.romaji ?? m.title.english ?? "Sans titre";
  }
  return m.title.english ?? m.title.userPreferred ?? m.title.romaji ?? "Sans titre";
}

export function formatAiringCountdown(seconds: number | null | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}j ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)} min`;
}
export function scoreOf(m: Pick<Media, "averageScore">): string | null {
  return m.averageScore ? (m.averageScore / 10).toFixed(1) : null;
}
export function cleanDescription(text: string | null): string {
  if (!text) return "";
  return text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\(Source:[^)]*\)/gi, "")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}
export function currentSeason(date = new Date()): { season: Season; year: number } {
  const m = date.getMonth();
  const season: Season = m < 3 ? "WINTER" : m < 6 ? "SPRING" : m < 9 ? "SUMMER" : "FALL";
  return { season, year: date.getFullYear() };
}
export function episodeCount(m: Pick<Media, "episodes" | "nextAiringEpisode">): number {
  if (m.episodes) return m.episodes;
  if (m.nextAiringEpisode) return Math.max(1, m.nextAiringEpisode.episode - 1);
  return 12;
}

export const SEASON_LABELS: Record<Season, string> = {
  WINTER: "Hiver",
  SPRING: "Printemps",
  SUMMER: "Été",
  FALL: "Automne",
};
export const FORMAT_LABELS: Record<string, string> = {
  TV: "TV",
  TV_SHORT: "TV court",
  MOVIE: "Film",
  SPECIAL: "Spécial",
  OVA: "OVA",
  ONA: "ONA",
  MUSIC: "Clip",
};
export const STATUS_LABELS: Record<string, string> = {
  RELEASING: "En cours",
  FINISHED: "Terminé",
  NOT_YET_RELEASED: "À venir",
  CANCELLED: "Annulé",
  HIATUS: "En pause",
};
export const GENRES: { value: string; label: string }[] = [
  { value: "Action", label: "Action" },
  { value: "Adventure", label: "Aventure" },
  { value: "Comedy", label: "Comédie" },
  { value: "Drama", label: "Drame" },
  { value: "Fantasy", label: "Fantasy" },
  { value: "Horror", label: "Horreur" },
  { value: "Mahou Shoujo", label: "Magical girl" },
  { value: "Mecha", label: "Mecha" },
  { value: "Music", label: "Musique" },
  { value: "Mystery", label: "Mystère" },
  { value: "Psychological", label: "Psychologique" },
  { value: "Romance", label: "Romance" },
  { value: "Sci-Fi", label: "Sci-fi" },
  { value: "Slice of Life", label: "Tranche de vie" },
  { value: "Sports", label: "Sport" },
  { value: "Supernatural", label: "Surnaturel" },
  { value: "Thriller", label: "Thriller" },
];
export function genreLabel(g: string | undefined): string {
  if (!g) return "";
  return GENRES.find((x) => x.value === g)?.label ?? g;
}
export const SORTS: { value: string; label: string }[] = [
  { value: "POPULARITY_DESC", label: "Popularité" },
  { value: "TRENDING_DESC", label: "Tendance" },
  { value: "SCORE_DESC", label: "Note" },
  { value: "START_DATE_DESC", label: "Plus récents" },
  { value: "TITLE_ROMAJI", label: "Titre A→Z" },
];

/* ---------- queries ---------- */
const STALE = 1000 * 60 * 10;

type PageOf = { Page: { pageInfo: PageInfo; media: Media[] } };

export interface HomeData {
  trending: { media: Media[] };
  season: { media: Media[] };
  popular: { media: Media[] };
  top: { media: Media[] };
}

export async function fetchJikanTopAnime(): Promise<Media[]> {
  try {
    const res = await fetch("https://api.jikan.moe/v4/top/anime?limit=14");
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const items = json?.data ?? [];
    return items.map((item) => {
      const images = item["images"] as Record<string, Record<string, string>> | undefined;
      const jpg = images?.["jpg"];
      const genresList = (item["genres"] as Record<string, string>[] | undefined) ?? [];
      const aired = item["aired"] as
        Record<string, Record<string, Record<string, number>>> | undefined;
      const trailerObj = item["trailer"] as Record<string, string> | undefined;
      const studiosList = (item["studios"] as Record<string, string>[] | undefined) ?? [];

      const rating = typeof item["rating"] === "string" ? item["rating"].toLowerCase() : "";
      return {
        id: Number(item["mal_id"]) || 1,
        isAdult: rating.startsWith("rx"),
        title: {
          romaji: String(item["title_romaji"] ?? item["title"] ?? "Sans titre"),
          english: item["title_english"] ? String(item["title_english"]) : null,
          native: item["title_japanese"] ? String(item["title_japanese"]) : null,
          userPreferred: item["title"] ? String(item["title"]) : null,
        },
        coverImage: {
          extraLarge: jpg?.["large_image_url"] ?? jpg?.["image_url"] ?? null,
          large: jpg?.["image_url"] ?? null,
          color: null,
        },
        bannerImage: jpg?.["large_image_url"] ?? null,
        averageScore: typeof item["score"] === "number" ? Math.round(item["score"] * 10) : null,
        genres: genresList.map((g) => String(g["name"] ?? "")).filter(Boolean),
        seasonYear:
          typeof item["year"] === "number"
            ? item["year"]
            : (aired?.["prop"]?.["from"]?.["year"] ?? null),
        season: null,
        format: item["type"] ? String(item["type"]) : "TV",
        episodes: typeof item["episodes"] === "number" ? item["episodes"] : null,
        status: item["status"] ? String(item["status"]) : null,
        description: item["synopsis"] ? String(item["synopsis"]) : null,
        popularity: typeof item["popularity"] === "number" ? item["popularity"] : null,
        trailer: trailerObj?.["youtube_id"]
          ? { id: String(trailerObj["youtube_id"]), site: "youtube" }
          : null,
        studios: { nodes: studiosList.map((s) => ({ name: String(s["name"] ?? "") })) },
        nextAiringEpisode: null,
      };
    });
  } catch {
    return [];
  }
}

export const homeQuery = (primarySource: string = "anilist") => {
  const { season, year } = currentSeason();
  return queryOptions({
    queryKey: ["anilist", "home", season, year, primarySource],
    staleTime: STALE,
    retry: 1,
    queryFn: async () => {
      if (primarySource === "jikan") {
        const jikanMedia = deduplicateOfficialCatalog(
          filterSafeAnimeList(await fetchJikanTopAnime()),
          { limit: 14 },
        );
        if (jikanMedia.length > 0) {
          return {
            trending: { media: jikanMedia },
            season: { media: jikanMedia },
            popular: { media: jikanMedia },
            top: { media: jikanMedia },
          };
        }
      }
      const raw = await anilist<HomeData>(
        `query ($season: MediaSeason, $year: Int) {
          trending: Page(perPage: 44) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_MEDIA_FIELDS} } }
          season: Page(perPage: 44) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_MEDIA_FIELDS} } }
          popular: Page(perPage: 44) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_MEDIA_FIELDS} } }
          top: Page(perPage: 44) { media(type: ANIME, sort: SCORE_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_MEDIA_FIELDS} } }
        }`,
        { season, year },
      );
      return {
        trending: {
          media: deduplicateOfficialCatalog(filterSafeAnimeList(raw.trending.media), { limit: 20 }),
        },
        season: {
          media: deduplicateOfficialCatalog(filterSafeAnimeList(raw.season.media), { limit: 20 }),
        },
        popular: {
          media: deduplicateOfficialCatalog(filterSafeAnimeList(raw.popular.media), { limit: 20 }),
        },
        top: {
          media: deduplicateOfficialCatalog(filterSafeAnimeList(raw.top.media), { limit: 20 }),
        },
      };
    },
  });
};

export interface BrowseParams {
  search?: string;
  genre?: string;
  year?: number;
  season?: Season;
  format?: string;
  sort?: string;
  page: number;
  perPage?: number;
  averageScoreGreater?: number;
  genreNotIn?: string[];
  startDateGreater?: number;
  startDateLesser?: number;
  episodesLesser?: number;
}

export const browseQuery = (p: BrowseParams) =>
  queryOptions({
    queryKey: ["anilist", "browse", p],
    staleTime: STALE,
    retry: 1,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      if (isBlockedAdultSearchQuery(p.search)) {
        return {
          pageInfo: { currentPage: 1, lastPage: 1, hasNextPage: false, total: 0 },
          media: [] as Media[],
        };
      }
      const requestedPerPage = p.perPage ?? 24;
      const fetchPerPage = Math.min(50, Math.max(48, Math.ceil(requestedPerPage * 2.1)));
      const mergedGenreNotIn = Array.from(new Set(["Hentai", ...(p.genreNotIn ?? [])]));
      const data = await anilist<PageOf>(
        `query ($page: Int, $perPage: Int, $search: String, $genre: String, $year: Int, $season: MediaSeason, $format: MediaFormat, $sort: [MediaSort], $scoreGreater: Int, $genreNotIn: [String], $startDateGreater: FuzzyDateInt, $startDateLesser: FuzzyDateInt, $episodesLesser: Int) {
          Page(page: $page, perPage: $perPage) {
            pageInfo { currentPage lastPage hasNextPage total }
            media(type: ANIME, isAdult: false, search: $search, genre: $genre, seasonYear: $year, season: $season, format: $format, sort: $sort, averageScore_greater: $scoreGreater, genre_not_in: $genreNotIn, startDate_greater: $startDateGreater, startDate_lesser: $startDateLesser, episodes_lesser: $episodesLesser) { ${CATALOG_MEDIA_FIELDS} }
          }
        }`,
        {
          page: p.page,
          perPage: fetchPerPage,
          search: p.search || undefined,
          genre: p.genre || undefined,
          year: p.year,
          season: p.season,
          format: p.format || undefined,
          sort: [p.sort || (p.search ? "SEARCH_MATCH" : "POPULARITY_DESC")],
          scoreGreater: p.averageScoreGreater,
          genreNotIn: mergedGenreNotIn,
          startDateGreater: p.startDateGreater,
          startDateLesser: p.startDateLesser,
          episodesLesser: p.episodesLesser,
        },
      );
      const safeMedia = filterSafeAnimeList(data.Page.media);
      const dedupedMedia = deduplicateOfficialCatalog(safeMedia, {
        explicitFormat: p.format ?? null,
        limit: requestedPerPage,
      });
      const adjustedPageInfo =
        p.page === 1 && !data.Page.pageInfo.hasNextPage
          ? { ...data.Page.pageInfo, total: dedupedMedia.length }
          : data.Page.pageInfo;
      return {
        pageInfo: adjustedPageInfo,
        media: dedupedMedia,
      };
    },
  });

function randomIntInclusive(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

export async function fetchRandomAnimePool(): Promise<Media[]> {
  const randomGenre = GENRES[Math.floor(Math.random() * GENRES.length)]?.value;
  const secondarySort = (["SCORE_DESC", "FAVOURITES_DESC", "TRENDING_DESC"] as const)[
    Math.floor(Math.random() * 3)
  ]!;

  const popularPage = randomIntInclusive(1, 24);
  const secondaryPage =
    secondarySort === "TRENDING_DESC" ? randomIntInclusive(1, 4) : randomIntInclusive(1, 18);
  const genrePage = randomIntInclusive(1, 4);

  const gql = `query ($page: Int, $perPage: Int, $sort: [MediaSort], $genre: String, $popMin: Int, $scoreMin: Int) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, genre_not_in: ["Hentai"], sort: $sort, genre: $genre, popularity_greater: $popMin, averageScore_greater: $scoreMin) {
        ${CATALOG_MEDIA_FIELDS}
      }
    }
  }`;

  const results = await Promise.allSettled([
    anilist<{ Page: { media: Media[] } }>(gql, {
      page: popularPage,
      perPage: 40,
      sort: ["POPULARITY_DESC"],
      popMin: 3500,
      scoreMin: 58,
    }),
    anilist<{ Page: { media: Media[] } }>(gql, {
      page: secondaryPage,
      perPage: 40,
      sort: [secondarySort],
      popMin: secondarySort === "TRENDING_DESC" ? undefined : 2500,
      scoreMin: secondarySort === "TRENDING_DESC" ? undefined : 60,
    }),
    randomGenre
      ? anilist<{ Page: { media: Media[] } }>(gql, {
          page: genrePage,
          perPage: 30,
          sort: ["POPULARITY_DESC"],
          genre: randomGenre,
          popMin: 2500,
          scoreMin: 55,
        })
      : Promise.resolve({ Page: { media: [] } }),
  ]);

  const map = new Map<number, Media>();
  for (const res of results) {
    if (res.status !== "fulfilled") continue;
    for (const m of res.value.Page.media) {
      if (m && m.id && (m.coverImage.extraLarge || m.coverImage.large)) {
        map.set(m.id, m);
      }
    }
  }

  return shuffleArray(deduplicateOfficialCatalog(filterSafeAnimeList(Array.from(map.values()))));
}

export const randomGamePoolQuery = (drawKey: number) =>
  queryOptions({
    queryKey: ["anilist", "random-game-pool", drawKey],
    staleTime: 1000 * 60 * 5,
    retry: 1,
    queryFn: fetchRandomAnimePool,
  });

export const mediaByIdsQuery = (ids: readonly number[], scope = "batch") => {
  const cleanIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)))
    .slice(0, 50)
    .sort((a, b) => a - b);

  return queryOptions({
    queryKey: ["anilist", "by-ids", scope, cleanIds.join(",")],
    staleTime: 1000 * 60 * 5,
    enabled: cleanIds.length > 0,
    retry: 1,
    queryFn: async () => {
      if (cleanIds.length === 0) return [] as Media[];
      const data = await anilist<PageOf>(
        `query ($ids: [Int], $perPage: Int) {
          Page(page: 1, perPage: $perPage) {
            pageInfo { total currentPage lastPage hasNextPage }
            media(id_in: $ids, type: ANIME, isAdult: false, genre_not_in: ["Hentai"]) {
              ${MEDIA_FIELDS}
            }
          }
        }`,
        { ids: cleanIds, perPage: cleanIds.length },
      );
      return filterSafeAnimeList(data.Page.media);
    },
  });
};

export const searchQuery = (search: string) =>
  queryOptions({
    queryKey: ["anilist", "search", search],
    staleTime: STALE,
    enabled: search.trim().length > 1 && !isBlockedAdultSearchQuery(search),
    placeholderData: (prev) => prev,
    queryFn: async () => {
      if (isBlockedAdultSearchQuery(search)) return [] as Media[];
      const data = await anilist<PageOf>(
        `query ($search: String) { Page(perPage: 32) { pageInfo { total currentPage lastPage hasNextPage } media(type: ANIME, isAdult: false, genre_not_in: ["Hentai"], search: $search, sort: SEARCH_MATCH) { ${CATALOG_MEDIA_FIELDS} } } }`,
        { search },
      );
      return deduplicateOfficialCatalog(filterSafeAnimeList(data.Page.media), { limit: 8 });
    },
  });

function buildBlockedMediaDetail(id: number): MediaDetail {
  return {
    id,
    isAdult: true,
    isBlocked: true,
    title: { romaji: null, english: null, native: null, userPreferred: null },
    coverImage: { extraLarge: null, large: null, color: null },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    startDate: null,
    season: null,
    format: null,
    episodes: null,
    status: null,
    description: null,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
    duration: null,
    synonyms: null,
    characters: { edges: [] },
    recommendations: { nodes: [] },
    relations: { edges: [] },
    streamingEpisodes: [],
    seriesRoot: {
      id,
      title: { romaji: null, english: null, native: null },
      synonyms: [],
      year: null,
      targetSeason: 1,
      seasons: [],
    },
  };
}

export const animeQuery = (id: number) =>
  queryOptions({
    queryKey: ["anilist", "anime", id],
    staleTime: STALE,
    retry: 1,
    queryFn: async () => {
      if (BLOCKED_ADULT_ANIME_IDS.has(id)) {
        return buildBlockedMediaDetail(id);
      }
      const data = await anilist<{ Media: Omit<MediaDetail, "seriesRoot"> | null }>(
        `query ($id: Int) {
          Media(id: $id, type: ANIME) {
            ${MEDIA_FIELDS}
            tags { name isAdult rank }
            duration
            synonyms
            characters(sort: [ROLE, RELEVANCE], perPage: 12) {
              edges { role node { id name { full } image { large } } voiceActors(language: JAPANESE) { id name { full } image { large } } }
            }
            recommendations(perPage: 12, sort: RATING_DESC) { nodes { mediaRecommendation { ${MEDIA_FIELDS} } } }
            relations { edges { relationType node { ${relationMediaFields(5)} } } }
            streamingEpisodes { title thumbnail }
          }
        }`,
        { id },
      );
      const media = data.Media;
      if (!media) return null;

      if (isBlockedAdultAnime(media)) {
        return buildBlockedMediaDetail(media.id);
      }

      const safeRecommendations = {
        nodes: (media.recommendations?.nodes ?? []).filter(
          (n) => !n.mediaRecommendation || !isBlockedAdultAnime(n.mediaRecommendation),
        ),
      };
      const safeRelations = {
        edges: (media.relations?.edges ?? []).filter((e) => !isBlockedAdultAnime(e.node)),
      };
      const safeMedia = {
        ...media,
        recommendations: safeRecommendations,
        relations: safeRelations,
      };

      return {
        ...safeMedia,
        seriesRoot: getAniListSeriesRoot(safeMedia),
      } satisfies MediaDetail;
    },
  });

/* ============================================================================
  Recherche de médias de profil (avatar personnage / bannière animé) — AniList
============================================================================ */

export interface CharacterPick {
  id: number;
  name: { full: string };
  image: { large: string | null };
  media: { nodes: { title: { romaji: string | null } }[] };
}

export interface AnimeBannerPick {
  id: number;
  title: { romaji: string | null };
  bannerImage: string | null;
  coverImage: { extraLarge: string | null };
}

type PageOfCharacters = { Page: { characters: CharacterPick[] } };

const DEBOUNCE_MS = 250;

type DebounceSlot<T> = {
  timer: ReturnType<typeof setTimeout> | null;
  query: string;
  variables: Record<string, unknown>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
};

const slots = new Map<string, DebounceSlot<unknown>>();

function debounced<T>(key: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const previous = slots.get(key);
  if (previous?.timer) {
    clearTimeout(previous.timer);
    previous.timer = null;
  }

  return new Promise((resolve, reject) => {
    const slot: DebounceSlot<unknown> = {
      timer: null,
      query,
      variables,
      resolve: resolve as (v: unknown) => void,
      reject,
    };
    slots.set(key, slot);
    slot.timer = setTimeout(async () => {
      const current = slots.get(key);
      if (current !== slot) return;
      slots.delete(key);
      try {
        slot.resolve(await anilist<T>(slot.query, slot.variables));
      } catch (err) {
        slot.reject(err);
      }
    }, DEBOUNCE_MS);
  });
}

/** Recherche de personnages AniList pour choisir une photo de profil (PP). */
export function searchCharacters(search: string): Promise<CharacterPick[]> {
  if (!search.trim()) return Promise.resolve([]);
  return debounced<PageOfCharacters>(
    "nocturia-search-characters",
    `query ($search: String) {
      Page(perPage: 12) {
        characters(search: $search, sort: FAVOURITES_DESC) {
          id
          name { full }
          image { large }
          media(perPage: 1) { nodes { title { romaji } } }
        }
      }
    }`,
    { search },
  ).then((data) => data.Page.characters);
}

/** Recherche d'animés AniList pour choisir une bannière de profil. */
export function searchAnimeBanners(search: string): Promise<AnimeBannerPick[]> {
  if (!search.trim() || isBlockedAdultSearchQuery(search)) return Promise.resolve([]);
  return debounced<{
    Page: {
      media: (AnimeBannerPick & { isAdult?: boolean | null; genres?: string[] | null })[];
    };
  }>(
    "nocturia-search-anime-banners",
    `query ($search: String) {
      Page(perPage: 12) {
        media(search: $search, type: ANIME, isAdult: false, genre_not_in: ["Hentai"], sort: POPULARITY_DESC) {
          id
          isAdult
          genres
          title { romaji }
          bannerImage
          coverImage { extraLarge }
        }
      }
    }`,
    { search },
  ).then((data) =>
    filterSafeAnimeList(data.Page.media)
      .slice()
      .sort((a, b) => (b.bannerImage ? 1 : 0) - (a.bannerImage ? 1 : 0)),
  );
}
