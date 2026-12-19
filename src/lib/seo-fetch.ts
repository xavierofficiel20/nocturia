import { currentSeason, type HomeData } from "./anilist";
import { deduplicateOfficialCatalog } from "./catalog-dedup";
import {
  BLOCKED_ADULT_ANIME_IDS,
  filterSafeAnimeList,
  isBlockedAdultAnime,
} from "./content-safety";
import {
  lookupCachedAnimeIdBySlug,
  parseAnimeIdParam,
  pickBestAnimeCandidateBySlug,
  rememberAnimeSlug,
  resolveRegisteredServerSlugId,
  slugifyAnimeTitle,
  type AnimeSeoSummary,
  type AnimeSlugCandidate,
} from "./seo";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const ANIME_SEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ANIME_SEO_CACHE_MAX_SIZE = 500;
const SLUG_RESOLVE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SLUG_RESOLVE_CACHE_MAX_SIZE = 1000;
const HOME_SSR_CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedAnimeSeo {
  summary: AnimeSeoSummary | null;
  fetchedAt: number;
}

interface CachedSlugResolve {
  id: number | null;
  fetchedAt: number;
}

interface CachedHomeSsr {
  key: string;
  data: HomeData;
  fetchedAt: number;
}

const animeSeoCache = new Map<number, CachedAnimeSeo>();
const slugResolveCache = new Map<string, CachedSlugResolve>();
const slugResolveInFlight = new Map<string, Promise<number | null>>();
let homeSsrCache: CachedHomeSsr | null = null;

const SLUG_RESOLVE_QUERY = `
query ($search: String) {
  Page(perPage: 15) {
    media(search: $search, type: ANIME, sort: POPULARITY_DESC, isAdult: false, genre_not_in: ["Hentai"]) {
      id
      isAdult
      popularity
      format
      title { romaji english native userPreferred }
      synonyms
    }
  }
}
`;

async function queryAniListSlugCandidates(
  search: string,
  signal: AbortSignal,
): Promise<AnimeSlugCandidate[]> {
  if (!search.trim()) return [];
  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      query: SLUG_RESOLVE_QUERY,
      variables: { search },
    }),
    signal,
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    data?: {
      Page?: {
        media?: AnimeSlugCandidate[] | null;
      } | null;
    };
  };
  return Array.isArray(json.data?.Page?.media) ? json.data.Page.media : [];
}

export async function resolveAnimeIdBySlug(
  rawParam: string | undefined | null,
): Promise<number | null> {
  if (!rawParam) return null;
  const trimmed = rawParam.trim();
  if (!trimmed) return null;

  // 1. Check fast memory/localStorage slug cache first (exact match even for titles starting with numbers like 86 / 91 Days)
  const cachedDirect = lookupCachedAnimeIdBySlug(trimmed);
  if (cachedDirect) return cachedDirect;

  // 1b. On SSR, consult the server sitemap slug index immediately (0ms, handles all 4k+ indexed slugs)
  const serverHit = resolveRegisteredServerSlugId(trimmed);
  if (serverHit) return serverHit;

  // 2. Pure numeric ID (/anime/154587)
  if (/^\d+$/.test(trimmed)) {
    return parseAnimeIdParam(trimmed);
  }

  // 3. Legacy prefixed URL (/anime/154587-frieren-beyond-journeys-end)
  const legacyMatch = /^(\d+)-(.+)$/.exec(trimmed);
  const legacyId = legacyMatch ? parseAnimeIdParam(trimmed) : null;
  if (legacyId && legacyId >= 1000) {
    return legacyId;
  }

  const cleanSlug = slugifyAnimeTitle(trimmed);
  if (!cleanSlug) return legacyId;

  const now = Date.now();
  const cachedResolve = slugResolveCache.get(cleanSlug);
  if (cachedResolve && now - cachedResolve.fetchedAt < SLUG_RESOLVE_CACHE_TTL_MS) {
    return cachedResolve.id ?? legacyId;
  }

  const existingPromise = slugResolveInFlight.get(cleanSlug);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const words = cleanSlug.split("-").filter(Boolean);
    const searchAttempts = Array.from(
      new Set(
        [
          words.join(" "),
          words.length > 3 ? words.slice(0, 3).join(" ") : "",
          words.length > 2 ? words.slice(0, 2).join(" ") : "",
          words[0] && words[0].length >= 4 ? words[0] : "",
        ].filter(Boolean),
      ),
    );

    try {
      let candidates: AnimeSlugCandidate[] = [];
      let matchedId: number | null = null;

      for (const attempt of searchAttempts) {
        const batch = await queryAniListSlugCandidates(attempt, controller.signal);
        if (batch.length === 0) continue;
        candidates = batch;
        matchedId = pickBestAnimeCandidateBySlug(cleanSlug, candidates);
        if (matchedId) break;
      }

      if (matchedId) {
        rememberAnimeSlug(matchedId, cleanSlug);
        const matchedCandidate = candidates.find((c) => c.id === matchedId);
        if (matchedCandidate?.title) {
          rememberAnimeSlug(matchedId, matchedCandidate.title.english);
          rememberAnimeSlug(matchedId, matchedCandidate.title.romaji);
          rememberAnimeSlug(matchedId, matchedCandidate.title.userPreferred);
        }
      }

      if (slugResolveCache.size >= SLUG_RESOLVE_CACHE_MAX_SIZE) {
        const oldestKey = slugResolveCache.keys().next().value;
        if (oldestKey !== undefined) slugResolveCache.delete(oldestKey);
      }
      slugResolveCache.set(cleanSlug, { id: matchedId ?? legacyId, fetchedAt: Date.now() });

      return matchedId ?? legacyId;
    } catch {
      return legacyId;
    } finally {
      clearTimeout(timeout);
      slugResolveInFlight.delete(cleanSlug);
    }
  })();

  slugResolveInFlight.set(cleanSlug, promise);
  return promise;
}

const ANIME_SEO_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    isAdult
    title { romaji english native }
    description(asHtml: false)
    format
    status
    episodes
    seasonYear
    startDate { year }
    averageScore
    popularity
    genres
    tags { name isAdult rank }
    studios(isMain: true) { nodes { name } }
    coverImage { extraLarge large }
    bannerImage
  }
}
`;

function buildBlockedSeoSummary(id: number): AnimeSeoSummary {
  return {
    id,
    isBlocked: true,
    title: { romaji: null, english: null, native: null },
    description: null,
    format: null,
    status: null,
    episodes: null,
    seasonYear: null,
    startYear: null,
    averageScore: null,
    popularity: null,
    genres: [],
    studio: null,
    coverImage: null,
    bannerImage: null,
  };
}

export async function fetchAnimeSeoSummary(id: number): Promise<AnimeSeoSummary | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  if (BLOCKED_ADULT_ANIME_IDS.has(id)) {
    return buildBlockedSeoSummary(id);
  }

  const cached = animeSeoCache.get(id);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < ANIME_SEO_CACHE_TTL_MS) {
    return cached.summary;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3200);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ query: ANIME_SEO_QUERY, variables: { id } }),
      signal: controller.signal,
    });

    if (!res.ok) return cached?.summary ?? null;

    const json = (await res.json()) as {
      data?: {
        Media?: {
          id: number;
          isAdult?: boolean | null;
          title?: { romaji?: string | null; english?: string | null; native?: string | null };
          description?: string | null;
          format?: string | null;
          status?: string | null;
          episodes?: number | null;
          seasonYear?: number | null;
          startDate?: { year?: number | null } | null;
          averageScore?: number | null;
          popularity?: number | null;
          genres?: string[] | null;
          tags?: Array<{
            name?: string | null;
            isAdult?: boolean | null;
            rank?: number | null;
          }> | null;
          studios?: { nodes?: Array<{ name?: string | null }> | null } | null;
          coverImage?: { extraLarge?: string | null; large?: string | null } | null;
          bannerImage?: string | null;
        } | null;
      };
    };

    const media = json.data?.Media;
    if (!media) {
      return null;
    }

    if (isBlockedAdultAnime(media)) {
      const blockedSummary = buildBlockedSeoSummary(media.id);
      animeSeoCache.set(id, { summary: blockedSummary, fetchedAt: now });
      return blockedSummary;
    }

    const summary: AnimeSeoSummary = {
      id: media.id,
      title: {
        romaji: media.title?.romaji ?? null,
        english: media.title?.english ?? null,
        native: media.title?.native ?? null,
      },
      description: media.description ?? null,
      format: media.format ?? null,
      status: media.status ?? null,
      episodes: media.episodes ?? null,
      seasonYear: media.seasonYear ?? null,
      startYear: media.startDate?.year ?? null,
      averageScore: media.averageScore ?? null,
      popularity: media.popularity ?? null,
      genres: Array.isArray(media.genres) ? media.genres : [],
      studio: media.studios?.nodes?.[0]?.name ?? null,
      coverImage: media.coverImage?.extraLarge ?? media.coverImage?.large ?? null,
      bannerImage: media.bannerImage ?? null,
    };

    rememberAnimeSlug(summary.id, summary.title.english);
    rememberAnimeSlug(summary.id, summary.title.romaji);

    if (animeSeoCache.size >= ANIME_SEO_CACHE_MAX_SIZE) {
      const oldestKey = animeSeoCache.keys().next().value;
      if (oldestKey !== undefined) animeSeoCache.delete(oldestKey);
    }
    animeSeoCache.set(id, { summary, fetchedAt: now });
    return summary;
  } catch {
    return cached?.summary ?? null;
  } finally {
    clearTimeout(timeout);
  }
}

const HOME_SSR_MEDIA_FIELDS = `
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
  nextAiringEpisode { episode timeUntilAiring }
  isLicensed
  source
  duration
  catalogRelations: relations { edges { relationType node { id format } } }
  streamingEpisodes { title thumbnail }
`;

const HOME_SSR_QUERY = `
query ($season: MediaSeason, $year: Int) {
  trending: Page(perPage: 44) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_SSR_MEDIA_FIELDS} } }
  season: Page(perPage: 44) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_SSR_MEDIA_FIELDS} } }
  popular: Page(perPage: 44) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_SSR_MEDIA_FIELDS} } }
  top: Page(perPage: 44) { media(type: ANIME, sort: SCORE_DESC, isAdult: false, genre_not_in: ["Hentai"]) { ${HOME_SSR_MEDIA_FIELDS} } }
}
`;

let homeSsrInFlight: Promise<HomeData | null> | null = null;
let homeSsrRateLimitedUntil = 0;

export async function fetchSsrHomeData(): Promise<HomeData | null> {
  const { season, year } = currentSeason();
  const key = `${season}-${year}`;
  const now = Date.now();

  if (
    homeSsrCache &&
    homeSsrCache.key === key &&
    now - homeSsrCache.fetchedAt < HOME_SSR_CACHE_TTL_MS
  ) {
    return homeSsrCache.data;
  }

  if (now < homeSsrRateLimitedUntil) {
    return homeSsrCache?.data ?? null;
  }

  if (homeSsrInFlight) {
    return homeSsrInFlight;
  }

  homeSsrInFlight = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    try {
      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({ query: HOME_SSR_QUERY, variables: { season, year } }),
        signal: controller.signal,
      });
      if (res.status === 429) {
        const retrySec = Number(res.headers.get("Retry-After"));
        homeSsrRateLimitedUntil =
          Date.now() + (Number.isFinite(retrySec) && retrySec > 0 ? retrySec * 1000 : 30_000);
        return homeSsrCache?.data ?? null;
      }
      if (!res.ok) return homeSsrCache?.data ?? null;

      const json = (await res.json()) as { data?: HomeData };
      if (json.data?.trending?.media?.length) {
        const cleaned: HomeData = {
          trending: {
            media: deduplicateOfficialCatalog(filterSafeAnimeList(json.data.trending.media), {
              limit: 20,
            }),
          },
          season: {
            media: deduplicateOfficialCatalog(filterSafeAnimeList(json.data.season.media), {
              limit: 20,
            }),
          },
          popular: {
            media: deduplicateOfficialCatalog(filterSafeAnimeList(json.data.popular.media), {
              limit: 20,
            }),
          },
          top: {
            media: deduplicateOfficialCatalog(filterSafeAnimeList(json.data.top.media), {
              limit: 20,
            }),
          },
        };
        for (const list of [
          cleaned.trending.media,
          cleaned.season.media,
          cleaned.popular.media,
          cleaned.top.media,
        ]) {
          for (const item of list) {
            rememberAnimeSlug(item.id, item.title?.english);
            rememberAnimeSlug(item.id, item.title?.romaji);
            rememberAnimeSlug(item.id, item.title?.userPreferred);
          }
        }
        homeSsrCache = { key, data: cleaned, fetchedAt: Date.now() };
        return cleaned;
      }
      return homeSsrCache?.data ?? null;
    } catch {
      return homeSsrCache?.data ?? null;
    } finally {
      clearTimeout(timeout);
      homeSsrInFlight = null;
    }
  })();

  return homeSsrInFlight;
}
