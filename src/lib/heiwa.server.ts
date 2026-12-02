import { z } from "zod";
import { fetchAniListSeasonChain, type AniListSeasonNode } from "./anilist";

function parseApiUrls(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[,;\n]/)
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

const configuredUrls = parseApiUrls(process.env["VITE_HEIWA_API_URLS"]);
export const HEIWA_BASE_URL = (
  configuredUrls[0] ??
  process.env["HEIWA_API_URL"] ??
  "https://heiwastream.fr/api/v1"
).replace(/\/+$/, "");
export const HEIWA_API_KEY = (
  process.env["HEIWA_API_KEY"] ??
  ""
).trim();
export const HEIWA_SITE_ID = (process.env["VITE_HEIWA_SITE_ID"] ?? "").trim();

if (!HEIWA_API_KEY) {
  console.warn("[HeiwaStream] HEIWA_API_KEY est absent");
}

export interface HeiwaFindResult {
  type: "movie" | "tv";
  tmdb: number;
  title: string;
  year?: number;
  kind?: "movie" | "series";
  ids?: { tmdb: number; imdb?: string; tvdb?: number };
  languages?: string[];
  quality?: string;
  mobile?: boolean;
}

export interface HeiwaFindResponse {
  query: string;
  results: HeiwaFindResult[];
}

interface CachedSearch {
  expiresAt: number;
  resolution: HeiwaAniListResolution;
  score: number;
}

const FIND_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const resolutionCache = new Map<string, CachedSearch>();
const FRIBB_ANIME_LIST_URL =
  "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json";
const FRIBB_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface FribbAnimeMapping {
  tmdbId: number;
  malId?: number | undefined;
  type?: "tv" | "movie";
}

interface FribbAnimeListCache {
  expiresAt: number;
  map: Map<number, FribbAnimeMapping>;
  promise?: Promise<Map<number, FribbAnimeMapping>> | undefined;
}

export interface HeiwaAvailableEpisode {
  number: number;
  available: boolean;
  languages: string[];
  title?: string | undefined;
}

export interface HeiwaCompleteSeason {
  seasonNumber: number;
  episodeCount: number;
  episodes: HeiwaAvailableEpisode[];
}

export interface HeiwaCompleteSeriesData {
  tmdbId: number;
  mediaType: "tv" | "movie";
  seasons: HeiwaCompleteSeason[];
  languages: string[];
  verified: true;
}

export interface HeiwaSeriesEpisode {
  number: number;
  title?: string | undefined;
  aired?: string | null | undefined;
  languages: string[];
}

export interface HeiwaSeriesSeason {
  seasonNumber: number;
  anilistId: number;
  malId?: number | undefined;
  title: string;
  year: number | null;
  status: string | null;
  expectedEpisodes: number | null;
  availableEpisodeCount: number;
  isAvailable: boolean;
  statusLabel?: string | undefined;
  episodes: HeiwaSeriesEpisode[];
}

export interface HeiwaSeriesSeasonsTree {
  anilistId: number;
  tmdbId: number;
  seasons: HeiwaSeriesSeason[];
  languages: string[];
}

interface CompleteSeriesCacheEntry {
  expiresAt: number;
  mediaType: "tv" | "movie";
  value?: HeiwaCompleteSeriesData | undefined;
  promise?: Promise<HeiwaCompleteSeriesData> | undefined;
}

const globalCache = globalThis as typeof globalThis & {
  __nocturiaFribbAnimeListCache?: FribbAnimeListCache | undefined;
  __nocturiaCompleteSeriesCache?: Map<number, CompleteSeriesCacheEntry> | undefined;
  __nocturiaSeriesSeasonsTreeCache?: Map<number, {
    expiresAt: number;
    value?: HeiwaSeriesSeasonsTree | undefined;
    promise?: Promise<HeiwaSeriesSeasonsTree> | undefined;
  }> | undefined;
  __nocturiaJikanRequestQueue?: Promise<void> | undefined;
};

const COMPLETE_SERIES_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

export interface HeiwaSeason {
  season: number;
  episodeCount: number;
  name?: string | undefined;
  languages?: string[] | undefined;
  year?: number | undefined;
  status?: string | null | undefined;
  expectedEpisodes?: number | null | undefined;
}

export interface HeiwaEpisode {
  season: number;
  episode: number;
  title?: string | undefined;
  still?: string | undefined;
  runtime?: number | undefined;
  languages?: string[] | undefined;
}

export interface HeiwaMatchedAnime {
  tmdb: number;
  type: "tv" | "movie";
  title: string;
  languages?: string[] | undefined;
  year?: number | undefined;
  kind?: "movie" | "series" | undefined;
  ids?: { tmdb: number; imdb?: string; tvdb?: number } | undefined;
  quality?: string | undefined;
  mobile?: boolean | undefined;
}

export interface HeiwaMedia {
  type: "movie" | "tv";
  tmdb: number;
  title: string;
  year?: number | undefined;
  kind?: string | undefined;
  languages?: string[] | undefined;
  seasons?: HeiwaSeason[] | undefined;
}

export interface HeiwaAnimeDetails {
  matched: HeiwaMatchedAnime;
  seasons: HeiwaSeason[];
  episodes: HeiwaEpisode[];
}

export const HeiwaAniListMatchSchema = z.object({
  anilistId: z.number().int().positive(),
  rootAniListId: z.number().int().positive().optional(),
  aniListSeasons: z.array(z.object({
    season: z.number().int().positive(),
    episodeCount: z.number().int().nonnegative(),
    name: z.string().optional(),
  })).optional(),
  format: z.string().nullable().optional(),
  seasonYear: z.number().int().nullable().optional(),
  startYear: z.number().int().nullable().optional(),
  rootYear: z.number().int().nullable().optional(),
  targetSeason: z.number().int().positive().optional(),
  title: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
    userPreferred: z.string().nullable().optional(),
  }),
  synonyms: z.array(z.string()).nullable().optional(),
  rootTitle: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }).nullable().optional(),
  rootSynonyms: z.array(z.string()).nullable().optional(),
  prequelTitle: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }).nullable().optional(),
});

function extractShortBody(text: string): string {
  return text.slice(0, 240).replace(/\s+/g, " ").trim();
}

async function heiwaFetchRaw(path: string, timeoutMs = 12_000): Promise<unknown> {
  if (!HEIWA_API_KEY) {
    throw new Error("[HeiwaStream] HEIWA_API_KEY est absent");
  }

  const res = await fetch(`${HEIWA_BASE_URL}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${HEIWA_API_KEY}`,
      "User-Agent": "Nocturia/1.0",
      Accept: "application/json",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const body = typeof payload === "object" && payload
      ? String((payload as Record<string, unknown>)["message"] ?? (payload as Record<string, unknown>)["error"] ?? "")
      : extractShortBody(text);
    throw new Error(`[HeiwaStream] ${res.status}${body ? `: ${body}` : ""}`);
  }

  return payload;
}

function getCompleteSeriesCache(): Map<number, CompleteSeriesCacheEntry> {
  globalCache.__nocturiaCompleteSeriesCache ??= new Map<number, CompleteSeriesCacheEntry>();
  return globalCache.__nocturiaCompleteSeriesCache;
}

function readAvailableEpisode(
  value: unknown,
  seasonNumber: number,
): HeiwaAvailableEpisode {
  if (!value || typeof value !== "object") {
    throw new Error(`[HeiwaStream] épisode invalide pour tmdb saison ${seasonNumber}`);
  }
  const record = value as Record<string, unknown>;
  const number = Number(record["episode"]);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`[HeiwaStream] numéro d'épisode invalide pour tmdb saison ${seasonNumber}`);
  }
  return {
    number,
    available: true,
    languages: Array.isArray(record["languages"])
      ? record["languages"].filter((language): language is string => typeof language === "string")
      : [],
    title: typeof record["title"] === "string" ? record["title"] : undefined,
  };
}

/**
 * Reads the documented /tv/{id} response, which contains only seasons and
 * episodes that have a source, including each episode's own language list.
 */
export async function fetchCompleteHeiwaSeriesData(
  tmdbId: number,
  mediaType: "tv" | "movie",
): Promise<HeiwaCompleteSeriesData> {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) {
    throw new Error("[HeiwaStream] tmdbId invalide pour les données complètes");
  }

  const cache = getCompleteSeriesCache();
  for (const [cachedTmdbId, entry] of cache) {
    if (!entry.promise && entry.expiresAt <= Date.now()) cache.delete(cachedTmdbId);
  }
  const cached = cache.get(tmdbId);
  if (cached?.mediaType === mediaType && cached.promise) return cached.promise;
  if (cached?.mediaType === mediaType && cached.value && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const entry: CompleteSeriesCacheEntry = {
    expiresAt: 0,
    mediaType,
  };
  const loading = (async (): Promise<HeiwaCompleteSeriesData> => {
    if (mediaType === "movie") {
      const payload = await heiwaFetchRaw(`/title/movie/${tmdbId}`);
      const record = payload && typeof payload === "object"
        ? payload as Record<string, unknown>
        : null;
      if (!record) throw new Error(`[HeiwaStream] fiche film invalide pour tmdb=${tmdbId}`);
      return {
        tmdbId,
        mediaType,
        seasons: [],
        languages: Array.isArray(record["languages"])
          ? record["languages"].filter((language): language is string => typeof language === "string")
          : [],
        verified: true,
      };
    }

    const payload = await heiwaFetchRaw(`/tv/${tmdbId}`);
    if (!payload || typeof payload !== "object" || !Array.isArray((payload as Record<string, unknown>)["seasons"])) {
      throw new Error(`[HeiwaStream] liste de saisons invalide pour tmdb=${tmdbId}`);
    }
    const record = payload as Record<string, unknown>;
    const seasons = (record["seasons"] as unknown[])
      .map((season) => {
        if (!season || typeof season !== "object") {
          throw new Error(`[HeiwaStream] saison invalide pour tmdb=${tmdbId}`);
        }
        const seasonRecord = season as Record<string, unknown>;
        const seasonNumber = Number(seasonRecord["season"]);
        if (!Number.isSafeInteger(seasonNumber) || seasonNumber < 0 || !Array.isArray(seasonRecord["episodes"])) {
          throw new Error(`[HeiwaStream] saison invalide pour tmdb=${tmdbId}`);
        }
        const episodes = (seasonRecord["episodes"] as unknown[])
          .map((episode) => readAvailableEpisode(episode, seasonNumber))
          .sort((a, b) => a.number - b.number);
        return { seasonNumber, episodeCount: episodes.length, episodes };
      })
      .filter((season) => season.episodeCount > 0)
      .sort((a, b) => a.seasonNumber - b.seasonNumber);
    const languages = [...new Set(seasons.flatMap((season) =>
      season.episodes.flatMap((episode) => episode.languages),
    ))];
    console.info(
      `[HeiwaSync] tmdb=${tmdbId} -> seasons=${seasons.map((season) =>
        `S${season.seasonNumber}:${season.episodeCount}ep`,
      ).join(", ")} | langs=${languages.join(",")}`,
    );
    return { tmdbId, mediaType, seasons, languages, verified: true };
  })();
  entry.promise = loading;
  cache.set(tmdbId, entry);

  try {
    const value = await loading;
    entry.value = value;
    entry.expiresAt = Date.now() + COMPLETE_SERIES_CACHE_TTL_MS;
    entry.promise = undefined;
    return value;
  } catch (error) {
    if (cache.get(tmdbId) === entry) cache.delete(tmdbId);
    throw error;
  }
}

interface JikanEpisodeList {
  totalEpisodes: number | null;
  episodes: HeiwaSeriesEpisode[];
}

interface HeiwaAvailabilityResponse {
  available: boolean;
  languages: string[];
}

async function fetchJikanEpisodes(malId: number): Promise<JikanEpisodeList> {
  const previous = globalCache.__nocturiaJikanRequestQueue ?? Promise.resolve();
  const request = previous.then(async () => {
    const episodes: HeiwaSeriesEpisode[] = [];
    let totalEpisodes: number | null = null;
    for (let page = 1; page <= 20; page += 1) {
      try {
        const response = await fetch(
          `https://api.jikan.moe/v4/anime/${malId}/episodes?page=${page}&limit=100`,
          { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4_000) },
        );
        if (!response.ok) return { totalEpisodes, episodes };
        const payload = await response.json() as {
          data?: unknown[];
          pagination?: { has_next_page?: boolean; items?: { total?: number } };
        };
        const reportedTotal = Number(payload.pagination?.items?.total);
        if (Number.isSafeInteger(reportedTotal) && reportedTotal >= 0) totalEpisodes = reportedTotal;
        for (const rawEpisode of payload.data ?? []) {
          if (!rawEpisode || typeof rawEpisode !== "object") continue;
          const episode = rawEpisode as Record<string, unknown>;
          const number = Number(episode["mal_id"]);
          if (!Number.isSafeInteger(number) || number < 1) continue;
          const aired = episode["aired"] && typeof episode["aired"] === "object"
            ? (episode["aired"] as Record<string, unknown>)["from"]
            : null;
          episodes.push({
            number,
            title: typeof episode["title"] === "string" ? episode["title"] : undefined,
            aired: typeof aired === "string" ? aired : null,
            languages: [],
          });
        }
        if (!payload.pagination?.has_next_page) break;
        await new Promise((resolve) => setTimeout(resolve, 350));
      } catch {
        return { totalEpisodes, episodes };
      }
    }
    return { totalEpisodes, episodes };
  });
  globalCache.__nocturiaJikanRequestQueue = request.then(() => undefined, () => undefined);
  return request;
}

async function heiwaSeasonEpisodeList(
  tmdbId: number,
  seasonNumber: number,
): Promise<HeiwaSeriesEpisode[]> {
  const payload = await heiwaFetchRaw(`/tv/${tmdbId}/${seasonNumber}`);
  const record = payload && typeof payload === "object"
    ? payload as Record<string, unknown>
    : null;
  const directEpisodes = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.["episodes"])
      ? record["episodes"] as unknown[]
      : Array.isArray(record?.["seasons"])
        ? (record["seasons"] as Array<Record<string, unknown>>)
          .find((season) => Number(season["season"]) === seasonNumber)?.["episodes"] as unknown[] | undefined
        : [];
  if (!Array.isArray(directEpisodes)) {
    throw new Error(`[HeiwaStream] épisodes invalides pour tmdb=${tmdbId} saison=${seasonNumber}`);
  }
  const episodes = directEpisodes.map((value) => {
    if (!value || typeof value !== "object") {
      throw new Error(`[HeiwaStream] épisode invalide pour tmdb=${tmdbId} saison=${seasonNumber}`);
    }
    const episode = value as Record<string, unknown>;
    const number = Number(episode["episode"] ?? episode["episode_number"] ?? episode["number"]);
    if (!Number.isSafeInteger(number) || number < 1) {
      throw new Error(`[HeiwaStream] numéro d'épisode invalide pour tmdb=${tmdbId} saison=${seasonNumber}`);
    }
    return {
      number,
      title: typeof episode["title"] === "string"
        ? episode["title"]
        : typeof episode["name"] === "string" ? episode["name"] : undefined,
      aired: typeof episode["aired"] === "string" ? episode["aired"] : null,
      languages: Array.isArray(episode["languages"])
        ? episode["languages"].filter((language): language is string => typeof language === "string")
        : [],
    };
  });
  return [...new Map(episodes.map((episode) => [episode.number, episode])).values()]
    .sort((a, b) => a.number - b.number);
}

async function checkHeiwaSeasonAvailability(
  tmdbId: number,
  seasonNumber: number,
): Promise<HeiwaAvailabilityResponse> {
  try {
    const payload = await heiwaFetchRaw(`/available/tv/${tmdbId}/${seasonNumber}/1`, 5_000);
    if (!payload || typeof payload !== "object" || typeof (payload as Record<string, unknown>)["available"] !== "boolean") {
      throw new Error(`[HeiwaStream] réponse de disponibilité invalide pour tmdb=${tmdbId} saison=${seasonNumber}`);
    }
    const record = payload as Record<string, unknown>;
    return {
      available: record["available"] as boolean,
      languages: Array.isArray(record["languages"])
        ? record["languages"].filter((language): language is string => typeof language === "string")
        : [],
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("[HeiwaStream] 404")) {
      return { available: false, languages: [] };
    }
    throw error;
  }
}

const SERIES_TREE_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

/** Builds AniList/MAL season metadata and overlays exact HeiwaStream availability. */
export async function buildSeriesSeasonsTree(anilistId: number): Promise<HeiwaSeriesSeasonsTree> {
  if (!Number.isSafeInteger(anilistId) || anilistId <= 0) {
    throw new Error("[HeiwaSync] AniList ID invalide");
  }
  const cache = globalCache.__nocturiaSeriesSeasonsTreeCache ??= new Map();
  for (const [cachedId, entry] of cache) {
    if (!entry.promise && entry.expiresAt <= Date.now()) cache.delete(cachedId);
  }
  const cached = cache.get(anilistId);
  if (cached?.promise) return cached.promise;
  if (cached?.value && cached.expiresAt > Date.now()) return cached.value;

  const entry: {
    expiresAt: number;
    value?: HeiwaSeriesSeasonsTree | undefined;
    promise?: Promise<HeiwaSeriesSeasonsTree> | undefined;
  } = { expiresAt: 0 };
  const loading = (async (): Promise<HeiwaSeriesSeasonsTree> => {
    const aniListSeasons = await fetchAniListSeasonChain(anilistId);
    if (aniListSeasons.length === 0) throw new Error(`[HeiwaSync] aucune saison AniList pour ${anilistId}`);
    const root = aniListSeasons[0]!;
    const openedSeason = aniListSeasons.findIndex((season) => season.id === anilistId);
    const mappings = await loadFribbAnimeMapping();
    const rootMapping = mappings.get(root.id);
    const openedMapping = mappings.get(anilistId);
    let tmdbId = rootMapping?.tmdbId ?? openedMapping?.tmdbId;
    if (!tmdbId) {
      const current = aniListSeasons[Math.max(0, openedSeason)]!;
      const resolution = await findHeiwaAnimeForAniList({
        anilistId,
        rootAniListId: root.id,
        aniListSeasons: aniListSeasons.map((season, index) => ({
          season: index + 1,
          episodeCount: season.episodes ?? Math.max(0, (season.nextAiringEpisode?.episode ?? 1) - 1),
          name: season.title.english ?? season.title.romaji ?? undefined,
        })),
        format: current.format,
        seasonYear: current.seasonYear,
        startYear: current.startDate?.year ?? null,
        rootYear: root.seasonYear ?? root.startDate?.year ?? null,
        targetSeason: openedSeason + 1,
        title: {
          english: current.title.english,
          romaji: current.title.romaji,
          native: current.title.native,
          userPreferred: current.title.english ?? current.title.romaji,
        },
        rootTitle: {
          english: root.title.english,
          romaji: root.title.romaji,
          native: root.title.native,
        },
        rootSynonyms: [],
      });
      if (!resolution.matched || resolution.anime.type !== "tv") {
        throw new Error(`[HeiwaSync] impossible de résoudre le TMDB racine de l'AniList ${anilistId}`);
      }
      tmdbId = resolution.anime.tmdb;
    }

    const rows = await Promise.all(aniListSeasons.map(async (season, index): Promise<HeiwaSeriesSeason> => {
      const seasonNumber = index + 1;
      const mapping = mappings.get(season.id);
      const year = season.seasonYear ?? season.startDate?.year ?? null;
      const expectedEpisodes = season.episodes
        ?? (season.nextAiringEpisode
          ? Math.max(0, season.nextAiringEpisode.episode - 1)
          : null);
      const [availability, jikan] = await Promise.all([
        checkHeiwaSeasonAvailability(tmdbId!, seasonNumber),
        season.status !== "NOT_YET_RELEASED" && mapping?.malId
          ? fetchJikanEpisodes(mapping.malId)
          : Promise.resolve({ totalEpisodes: null, episodes: [] }),
      ]);
      const title = season.title.english ?? season.title.romaji ?? season.title.native ?? `Saison ${seasonNumber}`;
      if (!availability.available) {
        return {
          seasonNumber,
          anilistId: season.id,
          ...(mapping?.malId ? { malId: mapping.malId } : {}),
          title,
          year,
          status: season.status,
          expectedEpisodes: jikan.totalEpisodes ?? expectedEpisodes,
          availableEpisodeCount: 0,
          isAvailable: false,
          statusLabel: season.status === "NOT_YET_RELEASED" ? "Bientôt" : "Indisponible",
          episodes: [],
        };
      }

      const heiwaEpisodes = await heiwaSeasonEpisodeList(tmdbId!, seasonNumber);
      if (heiwaEpisodes.length === 0) {
        throw new Error(`[HeiwaSync] saison S${seasonNumber} annoncée disponible mais sans épisodes`);
      }
      const jikanByNumber = new Map(jikan.episodes.map((episode) => [episode.number, episode]));
      const episodes = heiwaEpisodes.map((episode) => ({
        ...episode,
        languages: episode.languages.length > 0 ? episode.languages : availability.languages,
        title: jikanByNumber.get(episode.number)?.title ?? episode.title,
        aired: jikanByNumber.get(episode.number)?.aired ?? episode.aired,
      }));
      return {
        seasonNumber,
        anilistId: season.id,
        ...(mapping?.malId ? { malId: mapping.malId } : {}),
        title,
        year,
        status: season.status,
        expectedEpisodes: jikan.totalEpisodes ?? expectedEpisodes,
        availableEpisodeCount: episodes.length,
        isAvailable: true,
        episodes,
      };
    }));
    return {
      anilistId,
      tmdbId,
      seasons: rows,
      languages: [...new Set(rows.flatMap((season) =>
        season.episodes.flatMap((episode) => episode.languages),
      ))],
    };
  })();
  entry.promise = loading;
  cache.set(anilistId, entry);
  try {
    const value = await loading;
    entry.value = value;
    entry.expiresAt = Date.now() + SERIES_TREE_CACHE_TTL_MS;
    entry.promise = undefined;
    return value;
  } catch (error) {
    if (cache.get(anilistId) === entry) cache.delete(anilistId);
    throw error;
  }
}

export async function heiwaFetch<T>(path: string): Promise<T> {
  return (await heiwaFetchRaw(path)) as T;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function heiwaSearchAnime(title: string, timeoutMs = 12_000): Promise<HeiwaFindResult[]> {
  const query = title.trim();
  if (!normalizeText(query)) return [];
  const payload = await heiwaFetchRaw(`/find/${encodeURIComponent(query)}`, timeoutMs);
  if (Array.isArray(payload)) return payload as HeiwaFindResult[];
  if (payload && typeof payload === "object" && Array.isArray((payload as HeiwaFindResponse).results)) {
    return (payload as HeiwaFindResponse).results;
  }
  return [];
}

async function loadFribbAnimeMapping(): Promise<Map<number, FribbAnimeMapping>> {
  const cached = globalCache.__nocturiaFribbAnimeListCache;
  if (cached && cached.expiresAt > Date.now()) return cached.map;
  if (cached?.promise) return cached.promise;

  const cache: FribbAnimeListCache = {
    expiresAt: 0,
    map: new Map<number, FribbAnimeMapping>(),
  };
  globalCache.__nocturiaFribbAnimeListCache = cache;
  const loading = (async () => {
    const response = await fetch(FRIBB_ANIME_LIST_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Fribb anime-lists ${response.status}`);
    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) throw new Error("Fribb anime-lists returned an invalid payload");

    const mappings = new Map<number, FribbAnimeMapping>();
    for (const item of payload) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const anilistId = Number(record["anilist_id"]);
      if (!Number.isSafeInteger(anilistId) || anilistId <= 0) continue;

      const tmdbIds = record["themoviedb_id"];
      if (!tmdbIds || typeof tmdbIds !== "object") continue;
      const ids = tmdbIds as Record<string, unknown>;
      const mappedType = record["type"] === "MOVIE" || (ids["movie"] && !ids["tv"])
        ? "movie"
        : "tv";
      const tmdbId = Number(ids[mappedType]);
      if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) continue;
      const malId = Number(record["mal_id"]);
      mappings.set(anilistId, {
        tmdbId,
        type: mappedType,
        ...(Number.isSafeInteger(malId) && malId > 0 ? { malId } : {}),
      });
    }

    cache.map = mappings;
    cache.expiresAt = Date.now() + FRIBB_CACHE_TTL_MS;
    cache.promise = undefined;
    return mappings;
  })();
  cache.promise = loading;

  try {
    return await loading;
  } catch (error) {
    if (globalCache.__nocturiaFribbAnimeListCache === cache) {
      globalCache.__nocturiaFribbAnimeListCache = undefined;
    }
    throw error;
  }
}

async function findFribbMapping(
  anilistId: number,
  rootAniListId?: number | undefined,
): Promise<FribbAnimeMapping | null> {
  try {
    const mappings = await loadFribbAnimeMapping();
    return mappings.get(anilistId)
      ?? (rootAniListId ? mappings.get(rootAniListId) : undefined)
      ?? null;
  } catch (error) {
    console.warn("[HeiwaFind] Fribb anime mapping unavailable:", error);
    return null;
  }
}

export async function heiwaGetMedia(
  type: "tv" | "movie",
  tmdb: number,
): Promise<HeiwaMedia | null> {
  try {
    const payload = await heiwaFetchRaw(`/title/${type}/${tmdb}`) as Record<string, unknown>;
    if (!payload || typeof payload !== "object") return null;
    const rawSeasons = Array.isArray(payload["seasons"])
      ? payload["seasons"] as Array<Record<string, unknown>>
      : [];
    const seasons = rawSeasons
      .map((season) => ({
        season: Number(season["season"] ?? season["season_number"] ?? season["number"] ?? 0),
        episodeCount: Number(season["episodeCount"] ?? season["episode_count"] ?? (Array.isArray(season["episodes"]) ? season["episodes"].length : 0)),
        name: typeof season["name"] === "string" ? season["name"] : undefined,
      }))
      .filter((season) => season.season > 0)
      .sort((a, b) => a.season - b.season);
    return {
      type,
      tmdb: Number(payload["tmdb"] ?? payload["id"] ?? tmdb),
      title: String(payload["title"] ?? payload["name"] ?? ""),
      year: typeof payload["year"] === "number" ? payload["year"] : undefined,
      kind: typeof payload["kind"] === "string" ? payload["kind"] : undefined,
      languages: Array.isArray(payload["languages"])
        ? payload["languages"].map(String)
        : undefined,
      seasons,
    };
  } catch (error) {
    console.error(`[HeiwaStream] échec /title/${type}/${tmdb}:`, error);
    return null;
  }
}

export async function heiwaGetEpisodes(
  type: "tv",
  tmdb: number,
): Promise<HeiwaEpisode[]> {
  const media = await heiwaGetMedia(type, tmdb);
  const seasonNumbers = (media?.seasons ?? []).map((season) => season.season);
  if (seasonNumbers.length === 0) return [];

  const episodesBySeason = await Promise.all(
    seasonNumbers.map(async (season) => {
      try {
        const payload = await heiwaFetchRaw(`/tv/${tmdb}/${season}`);
        const rawEpisodes = Array.isArray(payload)
          ? payload
          : payload && typeof payload === "object"
            ? (Array.isArray((payload as Record<string, unknown>)["episodes"])
                ? (payload as Record<string, unknown>)["episodes"] as unknown[]
                : [])
            : [];
        return rawEpisodes
          .filter((episode): episode is Record<string, unknown> => !!episode && typeof episode === "object")
          .map((episode, index) => {
            const still = episode["still_path"] ?? episode["still"] ?? episode["thumbnail"] ?? episode["image"];
            const runtime = Number(episode["runtime"] ?? episode["duration"] ?? 0);
            return {
              season,
              episode: Number(episode["episode_number"] ?? episode["episode"] ?? episode["number"] ?? index + 1),
              title: typeof (episode["name"] ?? episode["title"]) === "string"
                ? String(episode["name"] ?? episode["title"]).trim()
                : `Épisode ${index + 1}`,
              still: typeof still === "string" && still
                ? (still.startsWith("/") ? `https://image.tmdb.org/t/p/w500${still}` : still)
                : undefined,
              runtime: runtime > 0 ? runtime : undefined,
              languages: Array.isArray(episode["languages"])
                ? episode["languages"].map(String)
                : undefined,
            } satisfies HeiwaEpisode;
          })
          .filter((episode) => episode.episode > 0);
      } catch (error) {
        console.error(`[HeiwaStream] échec épisodes saison ${season}:`, error);
        return [];
      }
    }),
  );

  return episodesBySeason
    .flat()
    .sort((a, b) => a.season - b.season || a.episode - b.episode);
}

export async function heiwaGetAnimeDetails(
  type: "tv" | "movie",
  tmdb: number,
): Promise<HeiwaAnimeDetails | null> {
  const media = await heiwaGetMedia(type, tmdb);
  if (!media) return null;
  const episodes = type === "tv" ? await heiwaGetEpisodes(type, tmdb) : [];
  const seasons = media.seasons?.filter((season) => season.season > 0) ?? [];
  return {
    matched: {
      tmdb: media.tmdb,
      type: media.type,
      title: media.title,
      languages: media.languages,
    },
    seasons,
    episodes,
  };
}

function cleanSeasonSuffix(value: string): string {
  return value
    .trim()
    .replace(/\s+(?:(?:\d+(?:st|nd|rd|th)?\s+)?season\s*\d*|\d+(?:st|nd|rd|th)\s+season|part\s*\d+|cour\s*\d+|s\d+)\s*$/i, "")
    .replace(/\s*[:\-–—]\s*.+$/, "")
    .trim();
}

export function anilistTitleVariants(
  title: { romaji: string | null; english: string | null; native: string | null; userPreferred?: string | null | undefined },
  synonyms: string[] | null | undefined,
  prequelTitle?: { romaji: string | null; english: string | null; native: string | null } | null,
  rootTitle?: { romaji: string | null; english: string | null; native: string | null } | null,
  rootSynonyms?: string[] | null,
): string[] {
  const variants: string[] = [];
  const seen = new Set<string>();
  const add = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed || normalizeText(trimmed).length < 3) return;
    const key = normalizeText(trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    variants.push(trimmed);
  };
  const shortTitle = (value: string | null | undefined) => value?.split(/[:\-–—(]/, 1)[0]?.trim();
  add(rootTitle?.english);
  add(shortTitle(rootTitle?.english));
  add(rootTitle?.romaji);
  for (const synonym of rootSynonyms ?? []) {
    if (normalizeText(synonym).length >= 3) add(synonym);
  }
  add(rootTitle?.native);
  add(shortTitle(title.english));
  add(title.english);
  add(title.userPreferred);
  add(title.romaji);
  const romajiWords = title.romaji?.match(/[\p{L}\p{N}]+/gu) ?? [];
  add([...romajiWords].sort((a, b) => b.length - a.length)[0]);
  for (const synonym of synonyms ?? []) {
    if (normalizeText(synonym).length >= 3) add(synonym);
  }
  add(prequelTitle?.english);
  add(prequelTitle?.romaji);
  add(cleanSeasonSuffix(title.english ?? ""));
  add(cleanSeasonSuffix(title.userPreferred ?? ""));
  add(cleanSeasonSuffix(title.romaji ?? ""));
  add(title.native);
  add(prequelTitle?.native);
  return variants;
}

function getTargetSeason(title: { english: string | null; romaji: string | null; native: string | null }, hasPrequel: boolean): number {
  const fullTitle = [title.english, title.romaji, title.native].filter(Boolean).join(" ");
  const suffix = fullTitle.match(/\b(?:(\d+)(?:st|nd|rd|th)?\s+season|season\s*(\d+)|part\s*(\d+)|cour\s*(\d+)|s(\d+))\b/i);
  const season = suffix ? Number(suffix.slice(1).find(Boolean)) : 0;
  return season > 1 ? season : hasPrequel ? 2 : 1;
}

function getTitleScore(resultTitle: string, animeTitles: string[]): number {
  const normalizedResult = normalizeText(resultTitle);
  if (!normalizedResult) return 0;
  let best = 0;
  for (const title of animeTitles) {
    const normalizedTitle = normalizeText(title);
    if (!normalizedTitle) continue;
    if (normalizedResult === normalizedTitle) {
      best = Math.max(best, 100);
      continue;
    }
    if (normalizedResult.includes(normalizedTitle) || normalizedTitle.includes(normalizedResult)) {
      best = Math.max(best, 85);
    }
    const resultTokens = new Set(normalizedResult.split(" ").filter((token) => token.length >= 4));
    const titleTokens = new Set(normalizedTitle.split(" ").filter((token) => token.length >= 4));
    if ([...resultTokens].some((token) => titleTokens.has(token))) best = Math.max(best, 60);
  }
  return best;
}

function scoreCandidate(
  candidate: HeiwaFindResult,
  expectedType: "movie" | "tv",
  animeTitles: string[],
  expectedYears: number[],
): number | null {
  if (candidate.type !== expectedType) return null;
  const tmdb = Number(candidate.tmdb);
  if (!Number.isSafeInteger(tmdb) || tmdb <= 0) return null;

  let score = getTitleScore(candidate.title, animeTitles);
  if (typeof candidate.year === "number" && expectedYears.length > 0) {
    const candidateYear = candidate.year;
    const yearDifference = Math.min(...expectedYears.map((year) => Math.abs(candidateYear - year)));
    if (yearDifference <= 1) score += 30;
    else if (yearDifference <= 3) score += 10;
    else score -= 40;
  }
  if (candidate.languages?.some((language) => /^(vf|vostfr|vo)$/i.test(language.trim()))) {
    score += 10;
  }
  return score >= 50 ? score : null;
}

function hasTmdbCredentials(): boolean {
  return Boolean(
    process.env["TMDB_API_KEY"]?.trim() ||
    process.env["TMDB_READ_TOKEN"]?.trim(),
  );
}

function createTmdbUrl(path: string, params: URLSearchParams = new URLSearchParams()): URL {
  const apiKey = process.env["TMDB_API_KEY"]?.trim();
  if (apiKey) params.set("api_key", apiKey);
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.search = params.toString();
  return url;
}

async function tmdbFetch(url: URL, timeoutMs = 8_000): Promise<Response> {
  const readToken = process.env["TMDB_READ_TOKEN"]?.trim();
  return fetch(url, {
    ...(readToken ? { headers: { Authorization: `Bearer ${readToken}` } } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

interface TmdbMetadata {
  title: string;
  year?: number | undefined;
  seasons: HeiwaSeason[];
}

async function fetchTmdbMetadata(
  type: "tv" | "movie",
  tmdbId: number,
): Promise<TmdbMetadata | null> {
  if (!hasTmdbCredentials()) return null;
  try {
    const url = createTmdbUrl(`/${type}/${tmdbId}`, new URLSearchParams({ language: "fr-FR" }));
    const response = await tmdbFetch(url, 5_000);
    if (!response.ok) throw new Error(`TMDB ${response.status}`);
    const payload = await response.json() as {
      name?: string;
      title?: string;
      first_air_date?: string;
      release_date?: string;
      seasons?: Array<{ season_number?: number; episode_count?: number; name?: string }>;
    };
    const title = payload.name ?? payload.title;
    if (!title) return null;
    const date = payload.first_air_date ?? payload.release_date;
    const year = date ? Number(date.slice(0, 4)) : undefined;
    return {
      title,
      ...(Number.isInteger(year) && year ? { year } : {}),
      seasons: (payload.seasons ?? [])
        .map((season) => ({
          season: Number(season.season_number),
          episodeCount: Number(season.episode_count ?? 0),
          name: season.name,
        }))
        .filter((season) => season.season > 0)
        .sort((a, b) => a.season - b.season),
    };
  } catch (error) {
    console.warn(`[HeiwaFind] TMDB metadata lookup failed for ${type}/${tmdbId}:`, error);
    return null;
  }
}

async function searchTmdbFallback(
  queries: string[],
  expectedType: "movie" | "tv",
  rootYear: number | null,
): Promise<Array<{ candidate: HeiwaFindResult; query: string }>> {
  const apiKey = process.env["TMDB_API_KEY"]?.trim();
  const results: Array<{ candidate: HeiwaFindResult; query: string }> = [];
  if (!apiKey && !process.env["TMDB_READ_TOKEN"]?.trim()) return results;
  for (const query of queries) {
    try {
      const params = new URLSearchParams({
        query,
        include_adult: "false",
      });
      if (rootYear) {
        params.set(expectedType === "tv" ? "first_air_date_year" : "primary_release_year", String(rootYear));
      }
      const response = await tmdbFetch(createTmdbUrl(`/search/${expectedType}`, params));
      if (!response.ok) throw new Error(`TMDB API ${response.status}`);
      const payload = await response.json() as {
        results?: Array<{
          id?: number;
          name?: string;
          title?: string;
          first_air_date?: string;
          release_date?: string;
        }>;
      };
      for (const item of payload.results ?? []) {
        const tmdb = Number(item.id);
        const title = item.name ?? item.title;
        if (!Number.isSafeInteger(tmdb) || tmdb <= 0 || !title) continue;
        const date = item.first_air_date ?? item.release_date;
        const year = date ? Number(date.slice(0, 4)) : undefined;
        results.push({
          query,
          candidate: {
            type: expectedType,
            tmdb,
            title,
            ...(Number.isInteger(year) && year ? { year } : {}),
            ids: { tmdb },
          },
        });
      }
    } catch (error) {
      console.warn(`[HeiwaFind] TMDB fallback failed for "${query}":`, error);
    }
  }
  return results;
}

function addUniqueTitle(titles: string[], seen: Set<string>, value: unknown): void {
  if (typeof value !== "string" || normalizeText(value).length < 3) return;
  const normalized = normalizeText(value);
  if (seen.has(normalized)) return;
  seen.add(normalized);
  titles.push(value.trim());
}

async function fetchFrenchAlternativeTitles(queries: string[], expectedType: "movie" | "tv"): Promise<string[]> {
  const titles: string[] = [];
  const seen = new Set<string>();
  if (hasTmdbCredentials()) {
    for (const query of queries.slice(0, 2)) {
      try {
        const params = new URLSearchParams({
          query,
          language: "fr-FR",
          include_adult: "false",
        });
        const response = await tmdbFetch(createTmdbUrl(`/search/${expectedType}`, params));
        if (!response.ok) throw new Error(`TMDB ${response.status}`);
        const payload = await response.json() as { results?: Array<{ title?: string; name?: string }> };
        for (const result of payload.results ?? []) addUniqueTitle(titles, seen, result.title ?? result.name);
      } catch (error) {
        console.warn(`[HeiwaFind] TMDB translated title lookup failed for "${query}":`, error);
      }
    }
  }

  for (const query of queries.slice(0, 2)) {
    try {
      const params = new URLSearchParams({ q: query, limit: "3" });
      const response = await fetch(`https://api.jikan.moe/v4/anime?${params}`, {
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error(`Jikan ${response.status}`);
      const payload = await response.json() as {
        data?: Array<{
          title?: string;
          title_english?: string | null;
          title_japanese?: string | null;
          title_french?: string | null;
          title_synonyms?: string[];
          titles?: Array<{ type?: string; title?: string }>;
        }>;
      };
      for (const anime of payload.data ?? []) {
        addUniqueTitle(titles, seen, anime.title_french);
        for (const title of anime.titles ?? []) {
          if (/french|synonym/i.test(title.type ?? "")) addUniqueTitle(titles, seen, title.title);
        }
        for (const synonym of anime.title_synonyms ?? []) addUniqueTitle(titles, seen, synonym);
      }
    } catch (error) {
      console.warn(`[HeiwaFind] Jikan alternative title lookup failed for "${query}":`, error);
    }
  }
  return titles;
}

export type HeiwaAniListResolution =
  | { matched: true; anime: HeiwaMatchedAnime; initialSeason: number; seasons?: HeiwaSeason[] | undefined }
  | { matched: false; reason: "NO_TMDB_MATCH"; initialSeason: number };

export async function findHeiwaAnimeForAniList(anime: {
  anilistId: number;
  rootAniListId?: number | undefined;
  aniListSeasons?: HeiwaSeason[] | undefined;
  format?: string | null | undefined;
  seasonYear?: number | null | undefined;
  startYear?: number | null | undefined;
  rootYear?: number | null | undefined;
  targetSeason?: number | undefined;
  title: { romaji: string | null; english: string | null; native: string | null; userPreferred?: string | null | undefined };
  synonyms?: string[] | null | undefined;
  rootTitle?: { romaji: string | null; english: string | null; native: string | null } | null | undefined;
  rootSynonyms?: string[] | null | undefined;
  prequelTitle?: { romaji: string | null; english: string | null; native: string | null } | null | undefined;
}): Promise<HeiwaAniListResolution> {
  const expectedType = anime.format === "MOVIE" ? "movie" : "tv";
  const isSequel = Boolean(anime.prequelTitle) || (anime.targetSeason ?? 1) > 1;
  const initialSeason = anime.targetSeason ?? getTargetSeason(anime.title, isSequel);
  const variants = anilistTitleVariants(
    anime.title,
    anime.synonyms,
    anime.prequelTitle,
    anime.rootTitle,
    anime.rootSynonyms,
  );
  const cacheKey = JSON.stringify([
    anime.format,
    anime.anilistId,
    anime.rootAniListId ?? null,
    anime.seasonYear ?? anime.startYear ?? null,
    anime.rootYear ?? null,
    initialSeason,
    variants.map(normalizeText),
  ]);
  const now = Date.now();
  for (const [key, entry] of resolutionCache) {
    if (entry.expiresAt <= now) resolutionCache.delete(key);
  }
  const cached = resolutionCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    const cachedResolution = cached.resolution;
    if (!cachedResolution.matched) {
      resolutionCache.delete(cacheKey);
    } else {
      console.info(
        `[HeiwaFind] anilistId=${anime.anilistId} queries=[] -> best=${cachedResolution.anime.title} (tmdb=${cachedResolution.anime.tmdb}, type=${cachedResolution.anime.type}, score=${cached.score}) [cache]`,
      );
      return cachedResolution;
    }
  }

  const fribbMapping = await findFribbMapping(anime.anilistId, anime.rootAniListId);
  if (fribbMapping) {
    const mappedType = fribbMapping.type ?? expectedType;
    const tmdbMetadata = await fetchTmdbMetadata(mappedType, fribbMapping.tmdbId);
    const findQueries = [
      ...(tmdbMetadata ? [tmdbMetadata.title] : []),
      ...variants,
    ].filter((query, index, list) =>
      list.findIndex((value) => normalizeText(value) === normalizeText(query)) === index,
    ).slice(0, 5);
    const findResponses = await Promise.allSettled(
      findQueries.map((query) => heiwaSearchAnime(query, 2_500)),
    );
    const heiwaCandidate = findResponses
      .filter((result): result is PromiseFulfilledResult<HeiwaFindResult[]> => result.status === "fulfilled")
      .flatMap((result) => result.value)
      .find((candidate) =>
        candidate.type === mappedType && Number(candidate.tmdb) === fribbMapping.tmdbId,
      );
    for (const result of findResponses) {
      if (result.status === "rejected") {
        console.warn(`[HeiwaFind] mapped lookup failed for anilistId=${anime.anilistId}:`, result.reason);
      }
    }

    const resolution: HeiwaAniListResolution = {
      matched: true,
      anime: {
        tmdb: fribbMapping.tmdbId,
        type: mappedType,
        title: heiwaCandidate?.title
          ?? tmdbMetadata?.title
          ?? anime.rootTitle?.english
          ?? anime.title.english
          ?? anime.rootTitle?.romaji
          ?? anime.title.romaji
          ?? `AniList ${anime.anilistId}`,
        languages: heiwaCandidate?.languages?.length
          ? heiwaCandidate.languages
          : ["VOSTFR", "VF", "VO"],
        year: heiwaCandidate?.year ?? tmdbMetadata?.year ?? anime.rootYear ?? anime.seasonYear ?? undefined,
        kind: heiwaCandidate?.kind,
        ids: { tmdb: fribbMapping.tmdbId },
        quality: heiwaCandidate?.quality,
        mobile: heiwaCandidate?.mobile,
      },
      initialSeason,
      ...(anime.aniListSeasons?.length
        ? { seasons: anime.aniListSeasons }
        : tmdbMetadata?.seasons.length
          ? { seasons: tmdbMetadata.seasons }
          : {}),
    };
    resolutionCache.set(cacheKey, {
      expiresAt: now + FIND_CACHE_TTL_MS,
      resolution,
      score: 200,
    });
    console.info(
      `[HeiwaFind] anilistId=${anime.anilistId} -> Fribb tmdb=${fribbMapping.tmdbId} type=${mappedType}`,
    );
    return resolution;
  }

  const animeTitles = [
    ...variants,
    anime.title.english,
    anime.title.userPreferred,
    anime.title.romaji,
    anime.title.native,
    anime.rootTitle?.english,
    anime.rootTitle?.romaji,
    anime.rootTitle?.native,
    anime.prequelTitle?.english,
    anime.prequelTitle?.romaji,
    anime.prequelTitle?.native,
    ...(anime.synonyms ?? []),
    ...(anime.rootSynonyms ?? []),
  ].filter((value): value is string => Boolean(value?.trim()));
  const expectedYears = [...new Set([anime.seasonYear, anime.startYear, anime.rootYear]
    .filter((year): year is number => typeof year === "number" && Number.isInteger(year)))];
  let best: { candidate: HeiwaFindResult; score: number; query: string } | null = null;
  const queries = [...variants];

  for (const variant of variants) {
    try {
      for (const candidate of await heiwaSearchAnime(variant)) {
        const score = scoreCandidate(candidate, expectedType, animeTitles, expectedYears);
        if (score !== null && (!best || score > best.score)) {
          best = { candidate, score, query: variant };
        }
      }
      if (best?.score && best.score >= 140) break;
    } catch (error) {
      console.error(`[HeiwaFind] échec recherche anilistId=${anime.anilistId} query="${variant}":`, error);
    }
  }

  const tmdbQueries = [
    anime.rootTitle?.english,
    anime.title.english,
    anime.rootTitle?.romaji,
    anime.title.romaji,
  ].filter((title): title is string => Boolean(title?.trim())).slice(0, 2);
  if (!best) {
    const tmdbResults = await searchTmdbFallback(
      [...new Set(tmdbQueries.map((query) => query.trim()))],
      expectedType,
      anime.rootYear ?? anime.seasonYear ?? anime.startYear ?? null,
    );
    for (const { candidate, query } of tmdbResults) {
      const score = scoreCandidate(candidate, expectedType, animeTitles, expectedYears);
      if (score !== null && (!best || score > best.score)) {
        best = { candidate, score, query };
      }
      if (best?.score && best.score >= 140) break;
    }
  }

  if (!best) {
    const alternativeTitles = await fetchFrenchAlternativeTitles(
      tmdbQueries,
      expectedType,
    );
    const fallbackTitles = alternativeTitles.filter((title) => !variants.some(
      (variant) => normalizeText(variant) === normalizeText(title),
    ));
    for (const variant of fallbackTitles) {
      queries.push(variant);
      try {
        for (const candidate of await heiwaSearchAnime(variant)) {
          const score = scoreCandidate(candidate, expectedType, [...animeTitles, ...alternativeTitles], expectedYears);
          if (score !== null && (!best || score > best.score)) {
            best = { candidate, score, query: variant };
          }
        }
        if (best?.score && best.score >= 140) break;
      } catch (error) {
        console.error(`[HeiwaFind] échec recherche alternative anilistId=${anime.anilistId} query="${variant}":`, error);
      }
    }
    if (!best) {
      const tmdbResults = await searchTmdbFallback(
        fallbackTitles.slice(0, 5),
        expectedType,
        anime.rootYear ?? anime.seasonYear ?? anime.startYear ?? null,
      );
      for (const { candidate, query } of tmdbResults) {
        const score = scoreCandidate(candidate, expectedType, [...animeTitles, ...alternativeTitles], expectedYears);
        if (score !== null && (!best || score > best.score)) {
          best = { candidate, score, query };
        }
        if (best?.score && best.score >= 140) break;
      }
    }
  }

  console.info(
    `[HeiwaFind] anilistId=${anime.anilistId} queries=${JSON.stringify(queries)} -> best=${best ? `${best.candidate.title} (tmdb=${best.candidate.tmdb}, type=${best.candidate.type}, score=${best.score})` : "NONE"}`,
  );

  if (!best) {
    return { matched: false, reason: "NO_TMDB_MATCH", initialSeason };
  }

  const candidate = best.candidate;
  const resolution: HeiwaAniListResolution = {
    matched: true,
    anime: {
      tmdb: candidate.tmdb,
      type: candidate.type,
      title: candidate.title,
      languages: candidate.languages,
      year: candidate.year,
      kind: candidate.kind,
      ids: candidate.ids,
      quality: candidate.quality,
      mobile: candidate.mobile,
    },
    initialSeason,
    ...(anime.aniListSeasons?.length ? { seasons: anime.aniListSeasons } : {}),
  };
  resolutionCache.set(cacheKey, { expiresAt: now + FIND_CACHE_TTL_MS, resolution, score: best.score });
  return resolution;
}
