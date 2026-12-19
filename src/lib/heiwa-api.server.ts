/**
 * Official HeiwaStream API v1 server client.
 * Follows https://heiwastream.fr/docs/api, /docs/api-bases, /docs/routes, /docs/api-regles, /docs/api-tutoriel:
 * - Server-side only (HEIWA_API_KEY never exposed to the browser)
 * - Mandatory `Authorization: Bearer hs_...` and `User-Agent: Nocturia/1.0` headers
 * - Built-in >= 110ms pacing (respects 10 req/s limit)
 * - Strict 429 `Retry-After` cooldown (never spams rejected requests)
 * - In-memory TTL caching (15 min for series/availability)
 */

const DEFAULT_HEIWA_API_BASE = "https://heiwastream.fr/api/v1";
const HEIWA_USER_AGENT = "Nocturia/1.0";
const MIN_SPACING_MS = 110;
const TV_CACHE_TTL_MS = 15 * 60 * 1000;
const AVAILABILITY_CACHE_TTL_MS = 10 * 60 * 1000;

export interface HeiwaApiEpisode {
  episode: number;
  title?: string | null | undefined;
  air_date?: string | null | undefined;
  languages?: string[] | undefined;
  quality?: string | null | undefined;
  sources?: number | undefined;
  mobile?: boolean | undefined;
}

export interface HeiwaApiSeason {
  season: number;
  mal?: number | null | undefined;
  anilist?: number | null | undefined;
  episodes: HeiwaApiEpisode[];
}

export interface HeiwaApiTvResponse {
  tmdb: number;
  title: string;
  ids?:
    | {
        tmdb?: number | null | undefined;
        imdb?: string | null | undefined;
        anilist?: number | null | undefined;
        mal?: number | null | undefined;
        tvdb?: number | null | undefined;
      }
    | undefined;
  seasons: HeiwaApiSeason[];
}

export interface HeiwaApiAvailableResponse {
  type: "movie" | "tv";
  tmdb: number;
  available: boolean;
  languages?: string[] | undefined;
  quality?: string | null | undefined;
  sources?: number | undefined;
  mobile?: boolean | undefined;
  embed?: string | undefined;
  ids?:
    | {
        tmdb?: number | null | undefined;
        imdb?: string | null | undefined;
        anilist?: number | null | undefined;
        mal?: number | null | undefined;
        tvdb?: number | null | undefined;
      }
    | undefined;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface HeiwaApiRuntimeState {
  nextSlotAt: number;
  rateLimitedUntil: number;
  tvCache: Map<number, CacheEntry<HeiwaApiTvResponse | null>>;
  availableCache: Map<string, CacheEntry<HeiwaApiAvailableResponse | null>>;
}

const globalApiState = globalThis as typeof globalThis & {
  __nocturiaHeiwaApiState?: HeiwaApiRuntimeState | undefined;
};

function getRuntimeState(): HeiwaApiRuntimeState {
  if (!globalApiState.__nocturiaHeiwaApiState) {
    globalApiState.__nocturiaHeiwaApiState = {
      nextSlotAt: 0,
      rateLimitedUntil: 0,
      tvCache: new Map(),
      availableCache: new Map(),
    };
  }
  return globalApiState.__nocturiaHeiwaApiState;
}

export function getHeiwaApiConfig(): {
  apiKey: string | null;
  apiBase: string;
  xSite: string | null;
} {
  const apiKey = process.env["HEIWA_API_KEY"]?.trim() || null;
  const rawBase = process.env["HEIWA_API_URL"]?.trim() || DEFAULT_HEIWA_API_BASE;
  const apiBase = rawBase.replace(/\/+$/, "");
  const xSite = process.env["HEIWA_SITE_DOMAIN"]?.trim() || null;
  return { apiKey, apiBase, xSite };
}

export function isHeiwaApiConfigured(): boolean {
  return Boolean(getHeiwaApiConfig().apiKey);
}

async function waitForRateLimitSlot(state: HeiwaApiRuntimeState): Promise<void> {
  const now = Date.now();
  const start = Math.max(now, state.nextSlotAt);
  state.nextSlotAt = start + MIN_SPACING_MS;
  if (start > now) {
    await new Promise((resolve) => setTimeout(resolve, start - now));
  }
}

async function heiwaApiGet<T>(
  path: string,
): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
  const { apiKey, apiBase, xSite } = getHeiwaApiConfig();
  if (!apiKey) return { ok: false, status: 401 };

  const state = getRuntimeState();
  if (state.rateLimitedUntil > Date.now()) {
    return { ok: false, status: 429 };
  }

  await waitForRateLimitSlot(state);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "User-Agent": HEIWA_USER_AGENT,
    Accept: "application/json",
  };
  if (xSite) {
    headers["X-Site"] = xSite;
  }

  const response = await fetch(`${apiBase}${path}`, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(8_000),
  });

  if (response.status === 429) {
    const retryAfterSec = Number(response.headers.get("Retry-After")) || 60;
    state.rateLimitedUntil = Date.now() + Math.max(5, Math.min(retryAfterSec, 3600)) * 1000;
    return { ok: false, status: 429 };
  }

  if (response.status === 403 || response.status === 401) {
    // Pause briefly on auth/suspension errors instead of hammering the API
    state.rateLimitedUntil = Date.now() + 60_000;
    return { ok: false, status: response.status };
  }

  if (!response.ok) {
    return { ok: false, status: response.status };
  }

  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("html")) {
    return { ok: false, status: 502 };
  }

  const data = (await response.json()) as T;
  return { ok: true, data };
}

/**
 * Fetches exact available seasons & episodes for a TV series from HeiwaStream API v1 (`GET /tv/{tmdbId}`).
 * Returns `null` when the API key is absent, the title is 404, or the API is temporarily unreachable.
 */
export async function fetchHeiwaTvSeries(tmdbId: number): Promise<HeiwaApiTvResponse | null> {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !isHeiwaApiConfigured()) return null;

  const state = getRuntimeState();
  const cached = state.tvCache.get(tmdbId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const res = await heiwaApiGet<HeiwaApiTvResponse>(`/tv/${tmdbId}`);
    if (!res.ok) {
      if (res.status === 404) {
        state.tvCache.set(tmdbId, { value: null, expiresAt: Date.now() + 5 * 60 * 1000 });
      }
      return null;
    }
    const payload = res.data;
    if (!payload || !Array.isArray(payload.seasons)) return null;

    const normalized: HeiwaApiTvResponse = {
      tmdb: Number(payload.tmdb) || tmdbId,
      title: typeof payload.title === "string" ? payload.title : "",
      ids: payload.ids,
      seasons: payload.seasons
        .filter((s) => Number.isSafeInteger(Number(s.season)) && Number(s.season) >= 0)
        .map((s) => ({
          season: Number(s.season),
          mal: s.mal ?? null,
          anilist: s.anilist ?? null,
          episodes: Array.isArray(s.episodes)
            ? s.episodes
                .filter((ep) => Number.isSafeInteger(Number(ep.episode)) && Number(ep.episode) >= 1)
                .map((ep) => ({
                  episode: Number(ep.episode),
                  title: ep.title ?? null,
                  air_date: ep.air_date ?? null,
                  languages: Array.isArray(ep.languages) ? ep.languages : undefined,
                  quality: ep.quality ?? null,
                  sources: typeof ep.sources === "number" ? ep.sources : undefined,
                  mobile: typeof ep.mobile === "boolean" ? ep.mobile : undefined,
                }))
                .sort((a, b) => a.episode - b.episode)
            : [],
        }))
        .filter((s) => s.episodes.length > 0)
        .sort((a, b) => {
          // Put regular seasons 1..N first, Season 0 (specials) at the end
          if (a.season === 0 && b.season !== 0) return 1;
          if (b.season === 0 && a.season !== 0) return -1;
          return a.season - b.season;
        }),
    };

    state.tvCache.set(tmdbId, { value: normalized, expiresAt: Date.now() + TV_CACHE_TTL_MS });
    return normalized;
  } catch {
    return null;
  }
}

/**
 * Checks availability of a movie or TV series via HeiwaStream API v1 (`GET /available/{type}/{tmdbId}`).
 */
export async function fetchHeiwaAvailability(
  type: "movie" | "tv",
  tmdbId: number,
): Promise<HeiwaApiAvailableResponse | null> {
  if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !isHeiwaApiConfigured()) return null;

  const state = getRuntimeState();
  const key = `${type}:${tmdbId}`;
  const cached = state.availableCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const res = await heiwaApiGet<HeiwaApiAvailableResponse>(`/available/${type}/${tmdbId}`);
    if (!res.ok || !res.data || typeof res.data.available !== "boolean") return null;

    state.availableCache.set(key, {
      value: res.data,
      expiresAt: Date.now() + AVAILABILITY_CACHE_TTL_MS,
    });
    return res.data;
  } catch {
    return null;
  }
}
