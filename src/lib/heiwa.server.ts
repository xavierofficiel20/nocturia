import { z } from "zod";
import {
  fetchAniZipForEntries,
  fetchTmdbEpisodesFr,
  isTmdbApiConfigured,
} from "./episode-metadata.server";
import {
  fetchHeiwaAvailability,
  fetchHeiwaTvSeries,
  isHeiwaApiConfigured,
} from "./heiwa-api.server";
import {
  buildDisplaySeasons,
  resolveFromHeiwaApiTv,
  resolveTmdbSeasonsAndTarget,
  type DisplaySeason,
  type EpisodeRichMetaInput,
  type HeiwaEpisodeDetail,
} from "./heiwa-seasons";

const FRIBB_ANIME_LIST_URL =
  "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json";
const ANILIST_GRAPHQL_URL = "https://graphql.anilist.co";
const FRIBB_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SEASON_META_CACHE_TTL_MS = 60 * 60 * 1000;

export interface FribbAnimeMapping {
  tmdbId: number;
  type?: "tv" | "movie" | undefined;
  tmdbSeason?: number | undefined;
  episodeOffset?: number | undefined;
}

interface FribbTvSeasonEntry {
  anilistId: number;
  tmdbSeason: number;
  episodeOffset?: number | undefined;
}

interface FribbMappingBundle {
  map: Map<number, FribbAnimeMapping>;
  tmdbTvSeasons: Map<number, FribbTvSeasonEntry[]>;
}

interface FribbAnimeListCache {
  expiresAt: number;
  bundle: FribbMappingBundle;
  promise?: Promise<FribbMappingBundle> | undefined;
}

interface AniListSeasonMeta {
  anilistId: number;
  episodeCount: number;
  name?: string | undefined;
  year?: number | undefined;
  status?: string | null | undefined;
  expectedEpisodes?: number | null | undefined;
  expiresAt: number;
}

const globalCache = globalThis as typeof globalThis & {
  __nocturiaFribbAnimeListCache?: FribbAnimeListCache | undefined;
  __nocturiaSeasonMetaCache?: Map<number, AniListSeasonMeta> | undefined;
};

function parsePositiveInt(raw: unknown): number | undefined {
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

async function loadFribbAnimeMapping(): Promise<FribbMappingBundle> {
  const cached = globalCache.__nocturiaFribbAnimeListCache;
  if (cached && cached.expiresAt > Date.now()) return cached.bundle;
  if (cached?.promise) return cached.promise;

  const bundle: FribbMappingBundle = {
    map: new Map<number, FribbAnimeMapping>(),
    tmdbTvSeasons: new Map<number, FribbTvSeasonEntry[]>(),
  };
  const cache: FribbAnimeListCache = {
    expiresAt: 0,
    bundle,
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
      const rawType = typeof record["type"] === "string" ? record["type"].toUpperCase() : "";
      const type = rawType === "MOVIE" || (ids["movie"] && !ids["tv"]) ? "movie" : "tv";
      const tmdbId = Number(ids[type]);
      if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) continue;

      const seasonObj =
        record["season"] && typeof record["season"] === "object"
          ? (record["season"] as Record<string, unknown>)
          : null;
      const tmdbSeason = seasonObj
        ? (parsePositiveInt(seasonObj["tmdb"]) ?? parsePositiveInt(seasonObj["tvdb"]))
        : undefined;

      const offsetObj =
        record["episode_offset"] && typeof record["episode_offset"] === "object"
          ? (record["episode_offset"] as Record<string, unknown>)
          : null;
      const episodeOffset = offsetObj
        ? (parsePositiveInt(offsetObj["tmdb"]) ?? parsePositiveInt(offsetObj["tvdb"]))
        : undefined;

      bundle.map.set(anilistId, {
        tmdbId,
        type,
        ...(tmdbSeason ? { tmdbSeason } : {}),
        ...(episodeOffset ? { episodeOffset } : {}),
      });

      if (type === "tv" && tmdbSeason && (rawType === "TV" || rawType === "TV_SHORT")) {
        const list = bundle.tmdbTvSeasons.get(tmdbId) ?? [];
        list.push({
          anilistId,
          tmdbSeason,
          ...(episodeOffset ? { episodeOffset } : {}),
        });
        bundle.tmdbTvSeasons.set(tmdbId, list);
      }
    }

    cache.expiresAt = Date.now() + FRIBB_CACHE_TTL_MS;
    cache.promise = undefined;
    return bundle;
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

async function fetchMissingAniListSeasons(
  ids: number[],
): Promise<Map<number, Omit<AniListSeasonMeta, "expiresAt">>> {
  const result = new Map<number, Omit<AniListSeasonMeta, "expiresAt">>();
  if (ids.length === 0) return result;

  const cache = (globalCache.__nocturiaSeasonMetaCache ??= new Map<number, AniListSeasonMeta>());
  const now = Date.now();
  const toFetch: number[] = [];

  for (const id of ids) {
    const cached = cache.get(id);
    if (cached && cached.expiresAt > now) {
      result.set(id, {
        anilistId: cached.anilistId,
        episodeCount: cached.episodeCount,
        name: cached.name,
        year: cached.year,
        status: cached.status,
        expectedEpisodes: cached.expectedEpisodes,
      });
    } else {
      toFetch.push(id);
    }
  }

  if (toFetch.length === 0) return result;

  try {
    const response = await fetch(ANILIST_GRAPHQL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      signal: AbortSignal.timeout(4_000),
      body: JSON.stringify({
        query: `query ($ids: [Int]) {
          Page(perPage: 50) {
            media(id_in: $ids, type: ANIME) {
              id
              episodes
              status
              seasonYear
              startDate { year }
              nextAiringEpisode { episode }
              title { english romaji }
            }
          }
        }`,
        variables: { ids: toFetch.slice(0, 50) },
      }),
    });
    if (!response.ok) return result;
    const json = (await response.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            id?: number;
            episodes?: number | null;
            status?: string | null;
            seasonYear?: number | null;
            startDate?: { year?: number | null } | null;
            nextAiringEpisode?: { episode?: number | null } | null;
            title?: { english?: string | null; romaji?: string | null } | null;
          }>;
        };
      };
    };

    const expiresAt = Date.now() + SEASON_META_CACHE_TTL_MS;
    for (const media of json.data?.Page?.media ?? []) {
      const id = Number(media.id);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      const episodeCount = Math.max(0, Number(media.episodes) || 0);
      const nextEp = Number(media.nextAiringEpisode?.episode);
      const expectedEpisodes =
        media.episodes ?? (Number.isSafeInteger(nextEp) && nextEp > 1 ? nextEp - 1 : null);
      const entry: Omit<AniListSeasonMeta, "expiresAt"> = {
        anilistId: id,
        episodeCount,
        name: media.title?.english ?? media.title?.romaji ?? undefined,
        year: media.seasonYear ?? media.startDate?.year ?? undefined,
        status: media.status ?? null,
        expectedEpisodes,
      };
      cache.set(id, { ...entry, expiresAt });
      result.set(id, entry);
    }
  } catch {
    // Graceful fallback: keep whatever AniList seasons were already resolved client-side
  }

  return result;
}

export interface HeiwaSeason {
  season: number;
  episodeCount: number;
  name?: string | undefined;
  languages?: string[] | undefined;
  year?: number | undefined;
  status?: string | null | undefined;
  expectedEpisodes?: number | null | undefined;
  episodes?: HeiwaEpisodeDetail[] | undefined;
  anilistId?: number | null | undefined;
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
        anilistId: z.number().int().positive().optional(),
        season: z.number().int().positive(),
        episodeCount: z.number().int().nonnegative(),
        name: z.string().optional(),
        year: z.number().int().optional(),
        status: z.string().nullable().optional(),
        expectedEpisodes: z.number().int().nullable().optional(),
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
      initialEpisode?: number | undefined;
      seasons?: HeiwaSeason[] | undefined;
      /** Real broadcast seasons (e.g. Saison 1, Saison 2) with 16:9 thumbnails, French titles, runtimes, and TMDB player coordinates. */
      displaySeasons?: DisplaySeason[] | undefined;
      seasonsSource?: "heiwa_api" | "estimated" | undefined;
      languages?: string[] | undefined;
      available?: boolean | undefined;
    }
  | { matched: false; reason: "NO_TMDB_MATCH"; initialSeason: number };

const DEFAULT_HEIWA_SITE_ID = "pk_ugCpAa3QbiMFjy7x";

function getServerHeiwaSiteId(): string {
  return process.env["VITE_HEIWA_SITE_ID"]?.trim() || DEFAULT_HEIWA_SITE_ID;
}

export function createHeiwaEmbedUrl(
  tmdbId: number,
  mediaType: "tv" | "movie",
  season = 1,
  episode = 1,
): string {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0) {
    throw new Error("[HeiwaStream] tmdbId invalide pour l'embed");
  }
  const siteId = getServerHeiwaSiteId();
  if (mediaType === "movie") {
    return `https://heiwastream.fr/embed/movie/${tmdbId}?site=${siteId}`;
  }
  const safeSeason = Math.max(0, Math.floor(season) || 1);
  const safeEpisode = Math.max(1, Math.floor(episode) || 1);
  return `https://heiwastream.fr/embed/tv/${tmdbId}/${safeSeason}/${safeEpisode}?site=${siteId}`;
}

export async function findHeiwaAnimeForAniList(
  anime: z.infer<typeof HeiwaAniListMatchSchema>,
): Promise<HeiwaAniListResolution> {
  const fallbackSeason = anime.targetSeason ?? 1;
  let bundle: FribbMappingBundle;
  try {
    bundle = await loadFribbAnimeMapping();
  } catch (error) {
    console.warn("[HeiwaFind] Fribb anime mapping unavailable:", error);
    return { matched: false, reason: "NO_TMDB_MATCH", initialSeason: fallbackSeason };
  }

  const mappings = bundle.map;
  const rootMapping = anime.rootAniListId ? mappings.get(anime.rootAniListId) : undefined;
  const directMapping = mappings.get(anime.anilistId);
  const mapping = rootMapping ?? directMapping ?? null;

  if (!mapping) {
    return { matched: false, reason: "NO_TMDB_MATCH", initialSeason: fallbackSeason };
  }

  const mediaType = anime.format === "MOVIE" ? "movie" : (mapping.type ?? "tv");
  const animeTitle =
    anime.rootTitle?.english ??
    anime.title.english ??
    anime.rootTitle?.romaji ??
    anime.title.romaji ??
    anime.title.native ??
    `AniList ${anime.anilistId}`;

  // Enrich AniList season list with any sibling entries mapped to the same TMDB TV ID in Fribb
  const combinedAniListSeasons = [...(anime.aniListSeasons ?? [])];
  if (mediaType === "tv" && combinedAniListSeasons.length > 0) {
    const fribbTvEntries = bundle.tmdbTvSeasons.get(mapping.tmdbId) ?? [];
    if (fribbTvEntries.length > 0) {
      const existingIds = new Set<number>();
      for (const s of combinedAniListSeasons) {
        if (s.anilistId) existingIds.add(s.anilistId);
      }
      const missingEntries = fribbTvEntries.filter((entry) => !existingIds.has(entry.anilistId));
      if (missingEntries.length > 0) {
        const fetchedMeta = await fetchMissingAniListSeasons(
          missingEntries.map((entry) => entry.anilistId),
        );
        for (const entry of missingEntries) {
          const meta = fetchedMeta.get(entry.anilistId);
          if (!meta) continue;
          const hasExplicitOffset = Boolean(entry.episodeOffset && entry.episodeOffset > 0);
          if (!hasExplicitOffset && meta.episodeCount <= 0 && (meta.expectedEpisodes ?? 0) <= 0) {
            continue;
          }
          combinedAniListSeasons.push({
            anilistId: entry.anilistId,
            season: entry.tmdbSeason,
            episodeCount: meta.episodeCount,
            name: meta.name,
            year: meta.year,
            status: meta.status,
            expectedEpisodes: meta.expectedEpisodes,
          });
        }
        // Sort chronologically (year, then AniList ID) so split-season gap reconciliation sees
        // seasons in true broadcast order (e.g. JJK S1 2020 -> S2 2023 -> S3 2026)
        combinedAniListSeasons.sort((a, b) => {
          const ya = a.year ?? 9999;
          const yb = b.year ?? 9999;
          if (ya !== yb) return ya - yb;
          const ida = a.anilistId ?? a.season;
          const idb = b.anilistId ?? b.season;
          return ida - idb;
        });
        // Re-index `season` sequentially after chronological sort so resolveTmdbSeasonsAndTarget preserves order
        for (let idx = 0; idx < combinedAniListSeasons.length; idx += 1) {
          combinedAniListSeasons[idx] = {
            ...combinedAniListSeasons[idx]!,
            season: idx + 1,
          };
        }
      }
    }
  }

  const loadRichDisplaySeasons = async (params: {
    resolvedTmdbSeasons: HeiwaSeason[];
    heiwaApiSeasons?: Parameters<typeof buildDisplaySeasons>[0]["heiwaApiSeasons"];
  }): Promise<DisplaySeason[] | undefined> => {
    if (mediaType !== "tv") return undefined;
    if (combinedAniListSeasons.length === 0 && params.resolvedTmdbSeasons.length === 0) {
      return undefined;
    }

    const aniListIds = combinedAniListSeasons
      .map((s) => s.anilistId)
      .filter((id): id is number => typeof id === "number" && id > 0);
    const tmdbSeasonNums = params.resolvedTmdbSeasons.map((s) => s.season);

    const [aniZipMap, tmdbFrMap] = await Promise.all([
      aniListIds.length > 0 ? fetchAniZipForEntries(aniListIds) : Promise.resolve(new Map()),
      isTmdbApiConfigured() && tmdbSeasonNums.length > 0
        ? fetchTmdbEpisodesFr(mapping.tmdbId, tmdbSeasonNums)
        : Promise.resolve(new Map()),
    ]);

    const aniZipByAniList = new Map<number, ReadonlyMap<number, EpisodeRichMetaInput>>();
    for (const [id, entry] of aniZipMap) {
      aniZipByAniList.set(id, entry.episodes);
    }

    const display = buildDisplaySeasons({
      aniListSeasons: combinedAniListSeasons.length > 0 ? combinedAniListSeasons : undefined,
      resolvedTmdbSeasons: params.resolvedTmdbSeasons,
      lookupSeason: (id) => mappings.get(id)?.tmdbSeason,
      lookupEpisodeOffset: (id) => mappings.get(id)?.episodeOffset,
      aniZipByAniList,
      tmdbEpisodesFr: tmdbFrMap,
      heiwaApiSeasons: params.heiwaApiSeasons,
    });
    return display.length > 0 ? display : undefined;
  };

  // Tier 1: Official HeiwaStream API v1 (when HEIWA_API_KEY is configured on the server)
  if (isHeiwaApiConfigured()) {
    if (mediaType === "tv") {
      const apiTv = await fetchHeiwaTvSeries(mapping.tmdbId);
      if (apiTv && apiTv.seasons.length > 0) {
        const apiResolved = resolveFromHeiwaApiTv({
          anilistId: anime.anilistId,
          apiSeasons: apiTv.seasons,
          aniListSeasons: combinedAniListSeasons.length > 0 ? combinedAniListSeasons : undefined,
          lookupSeason: (id) => mappings.get(id)?.tmdbSeason,
          lookupEpisodeOffset: (id) => mappings.get(id)?.episodeOffset,
          fallbackTargetSeason: fallbackSeason,
        });
        const displaySeasons = await loadRichDisplaySeasons({
          resolvedTmdbSeasons: apiResolved.seasons,
          heiwaApiSeasons: apiTv.seasons,
        });
        const allLangs = new Set<string>();
        for (const s of apiResolved.seasons) {
          for (const lang of s.languages ?? []) allLangs.add(lang);
        }
        return {
          matched: true,
          anime: {
            tmdb: mapping.tmdbId,
            type: "tv",
            embedUrl: createHeiwaEmbedUrl(
              mapping.tmdbId,
              "tv",
              apiResolved.initialSeason,
              apiResolved.initialEpisode,
            ),
            title: apiTv.title || animeTitle,
            year: anime.rootYear ?? anime.seasonYear ?? anime.startYear ?? undefined,
            ids: { tmdb: mapping.tmdbId },
          },
          initialSeason: apiResolved.initialSeason,
          initialEpisode: apiResolved.initialEpisode,
          seasons: apiResolved.seasons,
          ...(displaySeasons ? { displaySeasons } : {}),
          seasonsSource: "heiwa_api",
          available: true,
          ...(allLangs.size > 0 ? { languages: [...allLangs] } : {}),
        };
      }
    } else {
      const availability = await fetchHeiwaAvailability("movie", mapping.tmdbId);
      if (availability) {
        return {
          matched: true,
          anime: {
            tmdb: mapping.tmdbId,
            type: "movie",
            embedUrl: createHeiwaEmbedUrl(mapping.tmdbId, "movie"),
            title: animeTitle,
            year: anime.rootYear ?? anime.seasonYear ?? anime.startYear ?? undefined,
            ids: { tmdb: mapping.tmdbId },
          },
          initialSeason: 1,
          initialEpisode: 1,
          seasonsSource: "heiwa_api",
          available: availability.available,
          ...(availability.languages?.length ? { languages: availability.languages } : {}),
        };
      }
    }
  }

  // Tier 2: Fribb + AniList gap-reconciled fallback (works without HEIWA_API_KEY)
  const resolvedSeasons = resolveTmdbSeasonsAndTarget({
    anilistId: anime.anilistId,
    aniListSeasons: combinedAniListSeasons.length > 0 ? combinedAniListSeasons : undefined,
    lookupSeason: (id) => mappings.get(id)?.tmdbSeason,
    lookupEpisodeOffset: (id) => mappings.get(id)?.episodeOffset,
    fallbackTargetSeason: fallbackSeason,
  });

  const displaySeasons = await loadRichDisplaySeasons({
    resolvedTmdbSeasons: resolvedSeasons.seasons,
  });

  return {
    matched: true,
    anime: {
      tmdb: mapping.tmdbId,
      type: mediaType,
      embedUrl: createHeiwaEmbedUrl(
        mapping.tmdbId,
        mediaType,
        resolvedSeasons.initialSeason,
        resolvedSeasons.initialEpisode,
      ),
      title: animeTitle,
      year: anime.rootYear ?? anime.seasonYear ?? anime.startYear ?? undefined,
      ids: { tmdb: mapping.tmdbId },
    },
    initialSeason: resolvedSeasons.initialSeason,
    initialEpisode: resolvedSeasons.initialEpisode,
    seasonsSource: resolvedSeasons.source,
    ...(resolvedSeasons.seasons.length > 0 ? { seasons: resolvedSeasons.seasons } : {}),
    ...(displaySeasons ? { displaySeasons } : {}),
  };
}
