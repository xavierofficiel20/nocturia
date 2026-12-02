import { z } from "zod";

const FRIBB_ANIME_LIST_URL =
  "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json";
const FRIBB_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface FribbAnimeMapping {
  tmdbId: number;
  type?: "tv" | "movie";
}

interface FribbAnimeListCache {
  expiresAt: number;
  map: Map<number, FribbAnimeMapping>;
  promise?: Promise<Map<number, FribbAnimeMapping>> | undefined;
}

const globalCache = globalThis as typeof globalThis & {
  __nocturiaFribbAnimeListCache?: FribbAnimeListCache | undefined;
};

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

    for (const item of payload) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const anilistId = Number(record["anilist_id"]);
      if (!Number.isSafeInteger(anilistId) || anilistId <= 0) continue;
      const tmdbValues = record["themoviedb_id"];
      if (!tmdbValues || typeof tmdbValues !== "object") continue;
      const ids = tmdbValues as Record<string, unknown>;
      const type = record["type"] === "MOVIE" || (ids["movie"] && !ids["tv"]) ? "movie" : "tv";
      const tmdbId = Number(ids[type]);
      if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) continue;
      cache.map.set(anilistId, { tmdbId, type });
    }

    cache.expiresAt = Date.now() + FRIBB_CACHE_TTL_MS;
    cache.promise = undefined;
    return cache.map;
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
    return (
      (rootAniListId ? mappings.get(rootAniListId) : undefined) ?? mappings.get(anilistId) ?? null
    );
  } catch (error) {
    console.warn("[HeiwaFind] Fribb anime mapping unavailable:", error);
    return null;
  }
}

export interface HeiwaSeason {
  season: number;
  episodeCount: number;
  name?: string | undefined;
  languages?: string[] | undefined;
  year?: number | undefined;
  status?: string | null | undefined;
  expectedEpisodes?: number | null | undefined;
}

export interface HeiwaMatchedAnime {
  tmdb: number;
  type: "tv" | "movie";
  embedUrl: string;
  title: string;
  year?: number | undefined;
  ids: { tmdb: number };
}

export const HeiwaAniListMatchSchema = z.object({
  anilistId: z.number().int().positive(),
  rootAniListId: z.number().int().positive().optional(),
  aniListSeasons: z
    .array(
      z.object({
        season: z.number().int().positive(),
        episodeCount: z.number().int().nonnegative(),
        name: z.string().optional(),
      }),
    )
    .optional(),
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
  rootTitle: z
    .object({
      romaji: z.string().nullable(),
      english: z.string().nullable(),
      native: z.string().nullable(),
    })
    .nullable()
    .optional(),
  rootSynonyms: z.array(z.string()).nullable().optional(),
  prequelTitle: z
    .object({
      romaji: z.string().nullable(),
      english: z.string().nullable(),
      native: z.string().nullable(),
    })
    .nullable()
    .optional(),
});

export type HeiwaAniListResolution =
  | {
      matched: true;
      anime: HeiwaMatchedAnime & { embedUrl: string };
      initialSeason: number;
      seasons?: HeiwaSeason[] | undefined;
    }
  | { matched: false; reason: "NO_TMDB_MATCH"; initialSeason: number };

export function createHeiwaEmbedUrl(tmdbId: number, mediaType: "tv" | "movie"): string {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) {
    throw new Error("[HeiwaStream] tmdbId invalide pour l'embed");
  }
  return mediaType === "movie"
    ? `https://heiwastream.fr/embed/movie/${tmdbId}?site=pk_ugCpAa3QbiMFjy7x`
    : `https://heiwastream.fr/embed/tv/${tmdbId}/01/01?site=pk_ugCpAa3QbiMFjy7x`;
}

export async function findHeiwaAnimeForAniList(
  anime: z.infer<typeof HeiwaAniListMatchSchema>,
): Promise<HeiwaAniListResolution> {
  const initialSeason = anime.targetSeason ?? 1;
  const mapping = await findFribbMapping(anime.anilistId, anime.rootAniListId);
  if (!mapping) {
    return { matched: false, reason: "NO_TMDB_MATCH", initialSeason };
  }

  const mediaType = anime.format === "MOVIE" ? "movie" : (mapping.type ?? "tv");
  const animeTitle =
    anime.rootTitle?.english ??
    anime.title.english ??
    anime.rootTitle?.romaji ??
    anime.title.romaji ??
    anime.title.native ??
    `AniList ${anime.anilistId}`;
  return {
    matched: true,
    anime: {
      tmdb: mapping.tmdbId,
      type: mediaType,
      embedUrl: createHeiwaEmbedUrl(mapping.tmdbId, mediaType),
      title: animeTitle,
      year: anime.rootYear ?? anime.seasonYear ?? anime.startYear ?? undefined,
      ids: { tmdb: mapping.tmdbId },
    },
    initialSeason,
    ...(anime.aniListSeasons?.length ? { seasons: anime.aniListSeasons } : {}),
  };
}
