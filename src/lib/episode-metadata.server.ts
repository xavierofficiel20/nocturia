/**
 * Server-side rich episode metadata loader (thumbnails, French titles, runtimes, TVDB season/absolute numbers).
 *
 * Combines two complementary sources:
 * 1. AniZip (`https://api.ani.zip/mappings?anilist_id=...`) — 100% free, zero API key required.
 *    Provides TVDB 16:9 episode screencaps, runtimes, French/English titles, `seasonNumber`, and `absoluteEpisodeNumber`.
 * 2. TMDB API v3 (`TMDB_READ_TOKEN` or `TMDB_API_KEY`, optional) — enriches with 100% official `fr-FR` titles
 *    and TMDB `w500` stills (especially valuable for brand-new 2026 seasons where AniZip lacks French titles).
 */

import {
  extractAniZipClearlogo,
  extractAniZipFanart,
  pickBestEpisodeStill,
  resolveBestAnimeArtwork,
  selectBestTmdbBackdrop,
  selectBestTmdbLogo,
  type AnimeArtworkResult,
  type AniZipImageCandidate,
  type TmdbImageCandidate,
} from "./anime-artwork";
import {
  cleanFrenchSynopsis,
  isLikelyFrenchText,
  parseGoogleGtxResponse,
  parseWikimediaMintResponse,
  pickPreferredFrenchSynopsis,
  prepareSynopsisForTranslation,
} from "./synopsis-fr";

export interface AniZipEpisodeMeta {
  /** 1-based episode index within this AniList entry. */
  episodeNumber: number;
  /** Real TVDB season number (e.g. 1 for Frieren S1, 2 for Frieren S2). */
  tvdbSeasonNumber?: number | undefined;
  /** Episode number inside the TVDB season (e.g. 1..10 for Frieren S2). */
  tvdbEpisodeNumber?: number | undefined;
  /** Absolute episode number across the series (e.g. 29 for Frieren S2 Ep 1, 25 for JJK S2 Ep 1). */
  absoluteEpisodeNumber?: number | undefined;
  titleFr?: string | null | undefined;
  titleEn?: string | null | undefined;
  overview?: string | null | undefined;
  thumbnail?: string | null | undefined;
  runtime?: number | null | undefined;
  airDate?: string | null | undefined;
}

export interface AniZipEntryData {
  anilistId: number;
  tvdbShowId?: number | null | undefined;
  tmdbId?: number | null | undefined;
  imdbId?: string | null | undefined;
  clearlogoUrl?: string | null | undefined;
  fanartUrl?: string | null | undefined;
  episodes: Map<number, AniZipEpisodeMeta>;
}

export interface TmdbEpisodeMeta {
  tmdbSeason: number;
  tmdbEpisode: number;
  titleFr?: string | null | undefined;
  overview?: string | null | undefined;
  thumbnail?: string | null | undefined;
  runtime?: number | null | undefined;
  airDate?: string | null | undefined;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface EpisodeMetaCacheState {
  anizip: Map<number, CacheEntry<AniZipEntryData | null>>;
  tmdb: Map<string, CacheEntry<Map<number, TmdbEpisodeMeta>>>;
  artwork: Map<string, CacheEntry<AnimeArtworkResult>>;
  synopsisFr: Map<string, CacheEntry<string | null>>;
  inFlightAniZip: Map<number, Promise<AniZipEntryData | null>>;
  inFlightArtwork: Map<string, Promise<AnimeArtworkResult>>;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const SYNOPSIS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ERROR_CACHE_TTL_MS = 3 * 60 * 1000;
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

const globalCache = globalThis as typeof globalThis & {
  __nocturiaEpisodeMetaCache?: EpisodeMetaCacheState | undefined;
};

function getCache(): EpisodeMetaCacheState {
  if (!globalCache.__nocturiaEpisodeMetaCache) {
    globalCache.__nocturiaEpisodeMetaCache = {
      anizip: new Map(),
      tmdb: new Map(),
      artwork: new Map(),
      synopsisFr: new Map(),
      inFlightAniZip: new Map(),
      inFlightArtwork: new Map(),
    };
  }
  if (!globalCache.__nocturiaEpisodeMetaCache.artwork) {
    globalCache.__nocturiaEpisodeMetaCache.artwork = new Map();
  }
  if (!globalCache.__nocturiaEpisodeMetaCache.synopsisFr) {
    globalCache.__nocturiaEpisodeMetaCache.synopsisFr = new Map();
  }
  if (!globalCache.__nocturiaEpisodeMetaCache.inFlightAniZip) {
    globalCache.__nocturiaEpisodeMetaCache.inFlightAniZip = new Map();
  }
  if (!globalCache.__nocturiaEpisodeMetaCache.inFlightArtwork) {
    globalCache.__nocturiaEpisodeMetaCache.inFlightArtwork = new Map();
  }
  return globalCache.__nocturiaEpisodeMetaCache;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/`/g, "’").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("https://")) return null;
  return trimmed;
}

function positiveInt(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(n) && n >= 1 ? n : undefined;
}

function cleanRuntime(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 360 ? Math.round(n) : null;
}

/**
 * Fetches AniZip rich episode metadata for a single AniList ID.
 * Never throws; returns `null` when unavailable or timed out.
 */
async function fetchSingleAniZip(anilistId: number): Promise<AniZipEntryData | null> {
  if (!Number.isSafeInteger(anilistId) || anilistId <= 0) return null;

  const state = getCache();
  const cache = state.anizip;
  const cached = cache.get(anilistId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const existingInFlight = state.inFlightAniZip.get(anilistId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const run = (async (): Promise<AniZipEntryData | null> => {
    try {
      const res = await fetch(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, {
        headers: { Accept: "application/json", "User-Agent": "Nocturia/1.0" },
        signal: AbortSignal.timeout(4_500),
      });
      if (!res.ok) {
        cache.set(anilistId, { value: null, expiresAt: Date.now() + ERROR_CACHE_TTL_MS });
        return null;
      }

      const payload = (await res.json()) as {
        mappings?: {
          thetvdb_id?: number | string | null;
          themoviedb_id?: number | string | null;
          imdb_id?: string | null;
        };
        images?: AniZipImageCandidate[];
        episodes?: Record<
          string,
          {
            episode?: string | number;
            episodeNumber?: number;
            seasonNumber?: number;
            absoluteEpisodeNumber?: number;
            title?: Record<string, string | undefined>;
            overview?: string;
            summary?: string;
            image?: string;
            runtime?: number;
            length?: number;
            airDate?: string;
            airdate?: string;
          }
        >;
      };

      const episodes = new Map<number, AniZipEpisodeMeta>();
      const rawEpisodes = payload.episodes ?? {};
      for (const [key, ep] of Object.entries(rawEpisodes)) {
        // Only regular numeric episodes ("1", "2", ...), skipping AniDB specials ("S1", "C1", "T1")
        if (!/^\d+$/.test(key)) continue;
        const num = Number(key);
        if (!Number.isSafeInteger(num) || num < 1) continue;

        const titleMap = ep?.title ?? {};
        const titleFr = cleanText(titleMap["fr"]);
        const titleEn =
          cleanText(titleMap["en"]) ?? cleanText(titleMap["x-jat"]) ?? cleanText(titleMap["ja"]);
        const overview = cleanText(ep?.overview) ?? cleanText(ep?.summary);
        const thumbnail = safeHttpsUrl(ep?.image);
        const runtime = cleanRuntime(ep?.runtime) ?? cleanRuntime(ep?.length);
        const airDate = cleanText(ep?.airDate) ?? cleanText(ep?.airdate);

        episodes.set(num, {
          episodeNumber: num,
          tvdbSeasonNumber: positiveInt(ep?.seasonNumber),
          tvdbEpisodeNumber: positiveInt(ep?.episodeNumber),
          absoluteEpisodeNumber: positiveInt(ep?.absoluteEpisodeNumber),
          titleFr,
          titleEn,
          ...(overview ? { overview } : {}),
          thumbnail,
          runtime,
          airDate,
        });
      }

      const rawImdb = cleanText(payload.mappings?.imdb_id);
      const imdbId = rawImdb && /^tt\d{5,}$/i.test(rawImdb) ? rawImdb : null;

      const parsed: AniZipEntryData = {
        anilistId,
        tvdbShowId: positiveInt(payload.mappings?.thetvdb_id) ?? null,
        tmdbId: positiveInt(payload.mappings?.themoviedb_id) ?? null,
        imdbId,
        clearlogoUrl: extractAniZipClearlogo(payload.images),
        fanartUrl: extractAniZipFanart(payload.images),
        episodes,
      };
      cache.set(anilistId, { value: parsed, expiresAt: Date.now() + CACHE_TTL_MS });
      return parsed;
    } catch {
      cache.set(anilistId, { value: null, expiresAt: Date.now() + ERROR_CACHE_TTL_MS });
      return null;
    }
  })();

  state.inFlightAniZip.set(anilistId, run);
  try {
    return await run;
  } finally {
    state.inFlightAniZip.delete(anilistId);
  }
}

/**
 * Fetches AniZip metadata in parallel for up to 8 AniList season entries.
 */
export async function fetchAniZipForEntries(
  anilistIds: readonly number[],
): Promise<Map<number, AniZipEntryData>> {
  const uniqueIds = [
    ...new Set(anilistIds.filter((id) => Number.isSafeInteger(id) && id > 0)),
  ].slice(0, 8);
  const results = await Promise.all(uniqueIds.map((id) => fetchSingleAniZip(id)));
  const map = new Map<number, AniZipEntryData>();
  for (const entry of results) {
    if (entry && entry.episodes.size > 0) {
      map.set(entry.anilistId, entry);
    }
  }
  return map;
}

export function isTmdbApiConfigured(): boolean {
  return Boolean(process.env["TMDB_READ_TOKEN"]?.trim() || process.env["TMDB_API_KEY"]?.trim());
}

/**
 * Fetches official French (`fr-FR`) episode titles, stills (`w500`), and runtimes from TMDB API v3
 * when `TMDB_READ_TOKEN` or `TMDB_API_KEY` is configured on the server.
 */
async function fetchSingleTmdbSeasonFr(
  tmdbId: number,
  tmdbSeason: number,
): Promise<Map<number, TmdbEpisodeMeta>> {
  const empty = new Map<number, TmdbEpisodeMeta>();
  if (!isTmdbApiConfigured() || tmdbId <= 0 || tmdbSeason < 0) return empty;

  const cache = getCache().tmdb;
  const cacheKey = `${tmdbId}:${tmdbSeason}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const readToken = process.env["TMDB_READ_TOKEN"]?.trim();
  const apiKey = process.env["TMDB_API_KEY"]?.trim();
  const url = new URL(`https://api.themoviedb.org/3/tv/${tmdbId}/season/${tmdbSeason}`);
  url.searchParams.set("language", "fr-FR");
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "Nocturia/1.0",
  };
  if (readToken) {
    headers["Authorization"] = `Bearer ${readToken}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  try {
    const res = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(4_500),
    });
    if (!res.ok) {
      cache.set(cacheKey, { value: empty, expiresAt: Date.now() + ERROR_CACHE_TTL_MS });
      return empty;
    }

    const payload = (await res.json()) as {
      episodes?: Array<{
        episode_number?: number;
        name?: string | null;
        overview?: string | null;
        still_path?: string | null;
        runtime?: number | null;
        air_date?: string | null;
      }>;
    };

    const map = new Map<number, TmdbEpisodeMeta>();
    for (const ep of payload.episodes ?? []) {
      const epNum = positiveInt(ep.episode_number);
      if (!epNum) continue;
      const stillPath =
        typeof ep.still_path === "string" && ep.still_path.startsWith("/")
          ? `${TMDB_IMAGE_BASE}${ep.still_path}`
          : null;
      const rawName = cleanText(ep.name);
      // Skip generic untranslated TMDB placeholders like "Épisode 1" / "Episode 1"
      const isGenericPlaceholder = rawName ? /^[EÉ]pisode\s+\d+$/i.test(rawName) : false;
      const overview = cleanText(ep.overview);
      map.set(epNum, {
        tmdbSeason,
        tmdbEpisode: epNum,
        titleFr: isGenericPlaceholder ? null : rawName,
        ...(overview ? { overview } : {}),
        thumbnail: stillPath,
        runtime: cleanRuntime(ep.runtime),
        airDate: cleanText(ep.air_date),
      });
    }

    cache.set(cacheKey, { value: map, expiresAt: Date.now() + CACHE_TTL_MS });
    return map;
  } catch {
    cache.set(cacheKey, { value: empty, expiresAt: Date.now() + ERROR_CACHE_TTL_MS });
    return empty;
  }
}

/**
 * Fetches official TMDB `fr-FR` episode details for the specified TMDB seasons (when configured).
 * Returns a map keyed by `"${tmdbSeason}:${tmdbEpisode}"`.
 */
export async function fetchTmdbEpisodesFr(
  tmdbId: number,
  tmdbSeasons: readonly number[],
): Promise<Map<string, TmdbEpisodeMeta>> {
  const combined = new Map<string, TmdbEpisodeMeta>();
  if (!isTmdbApiConfigured() || tmdbId <= 0) return combined;

  const uniqueSeasons = [
    ...new Set(tmdbSeasons.filter((s) => Number.isSafeInteger(s) && s >= 0)),
  ].slice(0, 10);
  const seasonMaps = await Promise.all(
    uniqueSeasons.map((seasonNum) => fetchSingleTmdbSeasonFr(tmdbId, seasonNum)),
  );
  for (const map of seasonMaps) {
    for (const ep of map.values()) {
      combined.set(`${ep.tmdbSeason}:${ep.tmdbEpisode}`, ep);
    }
  }
  return combined;
}

async function fetchTmdbImagesArtwork(
  tmdbId: number,
  mediaType: "tv" | "movie",
): Promise<{
  logo: { url: string; lang: string | null } | null;
  backdrop: string | null;
}> {
  if (!isTmdbApiConfigured() || tmdbId <= 0) {
    return { logo: null, backdrop: null };
  }

  const readToken = process.env["TMDB_READ_TOKEN"]?.trim();
  const apiKey = process.env["TMDB_API_KEY"]?.trim();
  const url = new URL(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}/images`);
  url.searchParams.set("include_image_language", "fr,en,null");
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "Nocturia/1.0",
  };
  if (readToken) {
    headers["Authorization"] = `Bearer ${readToken}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  try {
    const res = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return { logo: null, backdrop: null };
    const payload = (await res.json()) as {
      logos?: TmdbImageCandidate[];
      backdrops?: TmdbImageCandidate[];
    };
    return {
      logo: selectBestTmdbLogo(payload.logos),
      backdrop: selectBestTmdbBackdrop(payload.backdrops),
    };
  } catch {
    return { logo: null, backdrop: null };
  }
}

async function verifyMetahubLogo(imdbId: string): Promise<string | null> {
  const candidate = `https://live.metahub.space/logo/medium/${encodeURIComponent(imdbId)}/img`;
  try {
    const res = await fetch(candidate, {
      method: "HEAD",
      headers: { "User-Agent": "Nocturia/1.0" },
      signal: AbortSignal.timeout(2_500),
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type")?.toLowerCase() ?? "";
    if (
      !contentType.includes("png") &&
      !contentType.includes("webp") &&
      !contentType.includes("svg")
    ) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

async function fetchTmdbOverviewFr(
  tmdbId: number,
  mediaType: "tv" | "movie",
): Promise<string | null> {
  if (!isTmdbApiConfigured() || tmdbId <= 0) return null;

  const readToken = process.env["TMDB_READ_TOKEN"]?.trim();
  const apiKey = process.env["TMDB_API_KEY"]?.trim();
  const url = new URL(`https://api.themoviedb.org/3/${mediaType}/${tmdbId}`);
  url.searchParams.set("language", "fr-FR");
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "Nocturia/1.0",
  };
  if (readToken) {
    headers["Authorization"] = `Bearer ${readToken}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  try {
    const res = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { overview?: string | null };
    return cleanFrenchSynopsis(payload.overview);
  } catch {
    return null;
  }
}

async function translateViaWikimediaMint(content: string): Promise<string | null> {
  try {
    const res = await fetch("https://translate.wmcloud.org/api/translate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "Nocturia/1.0 (https://nocturia.app)",
      },
      body: JSON.stringify({
        format: "text",
        content,
        source_language: "en",
        target_language: "fr",
      }),
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as unknown;
    return parseWikimediaMintResponse(payload);
  } catch {
    return null;
  }
}

async function translateViaGoogleGtx(content: string): Promise<string | null> {
  try {
    const url = new URL("https://translate.googleapis.com/translate_a/single");
    url.searchParams.set("client", "gtx");
    url.searchParams.set("sl", "en");
    url.searchParams.set("tl", "fr");
    url.searchParams.set("dt", "t");
    url.searchParams.set("q", content);
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json", "User-Agent": "Nocturia/1.0" },
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as unknown;
    return parseGoogleGtxResponse(payload);
  } catch {
    return null;
  }
}

async function resolveFrenchSynopsis(params: {
  anilistId: number;
  tmdbId: number | null;
  mediaType: "tv" | "movie";
  rawSynopsis?: string | null | undefined;
}): Promise<string | null> {
  const { anilistId, tmdbId, mediaType, rawSynopsis } = params;
  const prepared = prepareSynopsisForTranslation(rawSynopsis);
  const cacheKey = `${anilistId}:${prepared.length}:${prepared.slice(0, 48)}`;
  const cache = getCache().synopsisFr;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // 1. Official French studio overview from TMDB (when TMDB key is configured)
  const tmdbOverviewFr =
    tmdbId && isTmdbApiConfigured() ? await fetchTmdbOverviewFr(tmdbId, mediaType) : null;
  const officialPick = pickPreferredFrenchSynopsis({ tmdbOverviewFr });
  if (officialPick) {
    cache.set(cacheKey, { value: officialPick, expiresAt: Date.now() + SYNOPSIS_CACHE_TTL_MS });
    return officialPick;
  }

  if (!prepared) return null;

  // 2. Skip translation if the source synopsis is already French
  if (isLikelyFrenchText(prepared)) {
    const cleaned = cleanFrenchSynopsis(prepared);
    cache.set(cacheKey, { value: cleaned, expiresAt: Date.now() + SYNOPSIS_CACHE_TTL_MS });
    return cleaned;
  }

  // 3. Zero-key open neural translation via Wikimedia MinT, with Google GTX fallback
  const translatedFr =
    (await translateViaWikimediaMint(prepared)) ?? (await translateViaGoogleGtx(prepared));
  const picked = pickPreferredFrenchSynopsis({
    tmdbOverviewFr,
    translatedFr,
    original: prepared,
  });

  cache.set(cacheKey, {
    value: picked,
    expiresAt: Date.now() + (picked ? SYNOPSIS_CACHE_TTL_MS : ERROR_CACHE_TTL_MS),
  });
  return picked;
}

/**
 * Resolves official transparent Title Logo (Clearlogo), full-HD textless backdrop,
 * and French synopsis for an anime detail hero, using TMDB (when configured),
 * AniZip/TVDB `Clearlogo` + `Fanart`, verified Metahub transparent PNG logos via IMDb ID,
 * and Wikimedia MinT neural French translation (zero API key required).
 */
export async function fetchAnimeArtwork(params: {
  anilistId: number;
  rootAniListId?: number | undefined;
  format?: string | null | undefined;
  synopsis?: string | null | undefined;
}): Promise<AnimeArtworkResult> {
  const { anilistId, rootAniListId, format, synopsis } = params;
  const targetId =
    rootAniListId && Number.isSafeInteger(rootAniListId) && rootAniListId > 0
      ? rootAniListId
      : anilistId;
  const mediaType: "tv" | "movie" = format?.toUpperCase() === "MOVIE" ? "movie" : "tv";
  const cacheKey = `${targetId}:${anilistId}:${mediaType}`;

  const state = getCache();
  const cache = state.artwork;
  const cachedArt = cache.get(cacheKey);

  const resolveBaseArtwork = async (): Promise<AnimeArtworkResult> => {
    if (cachedArt && cachedArt.expiresAt > Date.now()) {
      return cachedArt.value;
    }
    const existing = state.inFlightArtwork.get(cacheKey);
    if (existing) {
      return existing;
    }

    const work = (async (): Promise<AnimeArtworkResult> => {
      const primaryAniZip = await fetchSingleAniZip(targetId);
      const secondaryAniZip =
        anilistId !== targetId && (!primaryAniZip?.clearlogoUrl || !primaryAniZip?.fanartUrl)
          ? await fetchSingleAniZip(anilistId)
          : null;

      const tmdbId = primaryAniZip?.tmdbId ?? secondaryAniZip?.tmdbId ?? null;
      const imdbId = primaryAniZip?.imdbId ?? secondaryAniZip?.imdbId ?? null;
      const anizipClearlogo = primaryAniZip?.clearlogoUrl ?? secondaryAniZip?.clearlogoUrl ?? null;
      const anizipFanart = primaryAniZip?.fanartUrl ?? secondaryAniZip?.fanartUrl ?? null;

      const episodeStillCandidates: Array<string | null | undefined> = [];
      for (const source of [primaryAniZip, secondaryAniZip]) {
        if (!source?.episodes?.size) continue;
        for (const epNum of [1, 2, 3, 4, 5]) {
          const ep = source.episodes.get(epNum);
          if (ep?.thumbnail) episodeStillCandidates.push(ep.thumbnail);
        }
        if (episodeStillCandidates.length === 0) {
          for (const ep of source.episodes.values()) {
            if (ep.thumbnail) {
              episodeStillCandidates.push(ep.thumbnail);
              break;
            }
          }
        }
      }
      const anizipEpisodeStill = pickBestEpisodeStill(episodeStillCandidates);

      const [tmdbArt, metahubLogo] = await Promise.all([
        tmdbId && isTmdbApiConfigured()
          ? fetchTmdbImagesArtwork(tmdbId, mediaType)
          : Promise.resolve({ logo: null, backdrop: null }),
        !isTmdbApiConfigured() && imdbId ? verifyMetahubLogo(imdbId) : Promise.resolve(null),
      ]);

      const art = resolveBestAnimeArtwork({
        tmdbLogo: tmdbArt.logo,
        tmdbBackdrop: tmdbArt.backdrop,
        anizipClearlogo,
        anizipFanart,
        anizipEpisodeStill,
        metahubLogo,
        tmdbId,
        imdbId,
      });

      cache.set(cacheKey, {
        value: art,
        expiresAt:
          Date.now() +
          (art.logoUrl || art.backdropUrl || art.episodeStillUrl
            ? CACHE_TTL_MS
            : ERROR_CACHE_TTL_MS),
      });
      return art;
    })();

    state.inFlightArtwork.set(cacheKey, work);
    try {
      return await work;
    } finally {
      state.inFlightArtwork.delete(cacheKey);
    }
  };

  const resolvedArt = await resolveBaseArtwork();

  const synopsisFr =
    synopsis || (resolvedArt.tmdbId && isTmdbApiConfigured())
      ? await resolveFrenchSynopsis({
          anilistId,
          tmdbId: resolvedArt.tmdbId,
          mediaType,
          rawSynopsis: synopsis,
        })
      : null;

  return {
    ...resolvedArt,
    synopsisFr,
  };
}
