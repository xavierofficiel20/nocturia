import { z } from "zod";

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
  process.env["VITE_HEIWA_API_KEY"] ??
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

export interface HeiwaSeason {
  season: number;
  episodeCount: number;
  name?: string | undefined;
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
  format: z.string().nullable().optional(),
  seasonYear: z.number().int().nullable().optional(),
  startYear: z.number().int().nullable().optional(),
  title: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
    userPreferred: z.string().nullable().optional(),
  }),
  synonyms: z.array(z.string()).nullable().optional(),
  prequelTitle: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }).nullable().optional(),
});

function extractShortBody(text: string): string {
  return text.slice(0, 240).replace(/\s+/g, " ").trim();
}

async function heiwaFetchRaw(path: string): Promise<unknown> {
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
    signal: AbortSignal.timeout(12_000),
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

export async function heiwaSearchAnime(title: string): Promise<HeiwaFindResult[]> {
  const query = title.trim();
  if (!normalizeText(query)) return [];
  const payload = await heiwaFetchRaw(`/find/${encodeURIComponent(query)}`);
  if (Array.isArray(payload)) return payload as HeiwaFindResult[];
  if (payload && typeof payload === "object" && Array.isArray((payload as HeiwaFindResponse).results)) {
    return (payload as HeiwaFindResponse).results;
  }
  return [];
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
  expectedYear: number | null,
): number | null {
  if (candidate.type !== expectedType) return null;
  const tmdb = Number(candidate.tmdb);
  if (!Number.isSafeInteger(tmdb) || tmdb <= 0) return null;

  let score = getTitleScore(candidate.title, animeTitles);
  if (typeof candidate.year === "number" && expectedYear !== null) {
    const yearDifference = Math.abs(candidate.year - expectedYear);
    if (yearDifference <= 1) score += 30;
    else if (yearDifference <= 3) score += 10;
    else score -= 40;
  }
  if (candidate.languages?.some((language) => /^(vf|vostfr|vo)$/i.test(language.trim()))) {
    score += 10;
  }
  return score >= 50 ? score : null;
}

export type HeiwaAniListResolution =
  | { matched: true; anime: HeiwaMatchedAnime; initialSeason: number }
  | { matched: false; reason: "NO_TMDB_MATCH"; initialSeason: number };

export async function findHeiwaAnimeForAniList(anime: {
  anilistId: number;
  format?: string | null | undefined;
  seasonYear?: number | null | undefined;
  startYear?: number | null | undefined;
  title: { romaji: string | null; english: string | null; native: string | null; userPreferred?: string | null | undefined };
  synonyms?: string[] | null | undefined;
  prequelTitle?: { romaji: string | null; english: string | null; native: string | null } | null | undefined;
}): Promise<HeiwaAniListResolution> {
  const expectedType = anime.format === "MOVIE" ? "movie" : "tv";
  const isSequel = Boolean(anime.prequelTitle);
  const initialSeason = getTargetSeason(anime.title, isSequel);
  const variants = anilistTitleVariants(anime.title, anime.synonyms, anime.prequelTitle);
  const cacheKey = JSON.stringify([
    anime.format,
    anime.seasonYear ?? anime.startYear ?? null,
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

  const animeTitles = [
    ...variants,
    anime.title.english,
    anime.title.userPreferred,
    anime.title.romaji,
    anime.title.native,
    anime.prequelTitle?.english,
    anime.prequelTitle?.romaji,
    anime.prequelTitle?.native,
    ...(anime.synonyms ?? []),
  ].filter((value): value is string => Boolean(value?.trim()));
  const expectedYear = anime.seasonYear ?? anime.startYear ?? null;
  let best: { candidate: HeiwaFindResult; score: number; query: string } | null = null;
  const queries: string[] = [];

  for (const variant of variants) {
    queries.push(variant);
    try {
      for (const candidate of await heiwaSearchAnime(variant)) {
        const score = scoreCandidate(candidate, expectedType, animeTitles, expectedYear);
        if (score !== null && (!best || score > best.score)) {
          best = { candidate, score, query: variant };
        }
      }
      if (best?.score && best.score >= 140) break;
    } catch (error) {
      console.error(`[HeiwaFind] échec recherche anilistId=${anime.anilistId} query="${variant}":`, error);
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
  };
  resolutionCache.set(cacheKey, { expiresAt: now + FIND_CACHE_TTL_MS, resolution, score: best.score });
  return resolution;
}
