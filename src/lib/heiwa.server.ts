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
  kind: "movie" | "series";
  ids: { tmdb: number; imdb?: string; tvdb?: number };
  languages: string[];
  quality?: string;
  mobile?: boolean;
}

export interface HeiwaFindResponse {
  query: string;
  results: HeiwaFindResult[];
}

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
  title: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }),
  synonyms: z.array(z.string()).nullable().optional(),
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

function cleanTitleForPath(title: string): string {
  return encodeURIComponent(title.trim().replace(/[’']/g, "")).replace(/%20/g, "+");
}

export async function heiwaSearchAnime(title: string): Promise<HeiwaFindResult[]> {
  const cleanTitle = cleanTitleForPath(title);
  if (!cleanTitle) return [];
  const payload = await heiwaFetchRaw(
    `/find/${cleanTitle}?limit=20`,
  ) as HeiwaFindResponse | HeiwaFindResult[];
  if (Array.isArray(payload)) return payload;
  return Array.isArray(payload.results) ? payload.results : [];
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

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function anilistTitleVariants(
  title: { romaji: string | null; english: string | null; native: string | null },
  synonyms: string[] | null | undefined,
): string[] {
  const variants: string[] = [];
  const seen = new Set<string>();
  const add = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    variants.push(trimmed);
  };
  add(title.romaji);
  add(title.english);
  add(title.native);
  for (const synonym of synonyms ?? []) add(synonym);
  return variants;
}

export async function findHeiwaAnimeForAniList(anime: {
  title: { romaji: string | null; english: string | null; native: string | null };
  synonyms?: string[] | null | undefined;
}): Promise<HeiwaMatchedAnime | null> {
  for (const variant of anilistTitleVariants(anime.title, anime.synonyms)) {
    try {
      for (const candidate of await heiwaSearchAnime(variant)) {
        const tmdb = Number(candidate.tmdb ?? candidate.ids?.tmdb);
        if (!Number.isSafeInteger(tmdb) || tmdb <= 0) continue;
        const candidateName = normalizeText(candidate.title);
        const variantName = normalizeText(variant);
        if (
          candidateName === variantName ||
          candidateName.includes(variantName) ||
          variantName.includes(candidateName)
        ) {
          return {
            tmdb,
            type: candidate.type,
            title: candidate.title,
            languages: candidate.languages,
            year: candidate.year,
            kind: candidate.kind,
            ids: candidate.ids,
            quality: candidate.quality,
            mobile: candidate.mobile,
          };
        }
      }
    } catch (error) {
      console.error(`[HeiwaStream] échec recherche "${variant}":`, error);
    }
  }
  return null;
}
