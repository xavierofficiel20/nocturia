import type { AnimeSeoSummary } from "./seo";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const ANIME_SEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ANIME_SEO_CACHE_MAX_SIZE = 500;

interface CachedAnimeSeo {
  summary: AnimeSeoSummary | null;
  fetchedAt: number;
}

const animeSeoCache = new Map<number, CachedAnimeSeo>();

const ANIME_SEO_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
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
    studios(isMain: true) { nodes { name } }
    coverImage { extraLarge large }
    bannerImage
  }
}
`;

export async function fetchAnimeSeoSummary(id: number): Promise<AnimeSeoSummary | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;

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
