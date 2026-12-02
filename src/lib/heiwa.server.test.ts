import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const FRIBB_URL =
  "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json";
const apothecaryMapping = {
  type: "TV",
  anilist_id: 161645,
  themoviedb_id: { tv: 220542 },
};

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubEnv("HEIWA_API_KEY", "test-key");
  vi.stubEnv("VITE_HEIWA_API_URLS", "https://heiwastream.fr/api/v1");
  vi.stubGlobal("fetch", fetchMock);
  delete (globalThis as typeof globalThis & {
    __nocturiaFribbAnimeListCache?: unknown;
    __nocturiaCompleteSeriesCache?: unknown;
  }).__nocturiaFribbAnimeListCache;
  delete (globalThis as typeof globalThis & {
    __nocturiaCompleteSeriesCache?: unknown;
  }).__nocturiaCompleteSeriesCache;
  delete (globalThis as typeof globalThis & {
    __nocturiaSeriesSeasonsTreeCache?: unknown;
    __nocturiaJikanRequestQueue?: unknown;
  }).__nocturiaSeriesSeasonsTreeCache;
  delete (globalThis as typeof globalThis & {
    __nocturiaJikanRequestQueue?: unknown;
  }).__nocturiaJikanRequestQueue;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function withFribb(
  handler: (input: RequestInfo | URL) => Promise<Response>,
  records: unknown[] = [],
) {
  return async (input: RequestInfo | URL) => {
    if (String(input) === FRIBB_URL) {
      return new Response(JSON.stringify(records), { status: 200 });
    }
    return handler(input);
  };
}

function emptyHeiwaResults() {
  return new Response(JSON.stringify({ results: [] }), { status: 200 });
}

describe("findHeiwaAnimeForAniList", () => {
  it("finds Frieren by its short title when no Fribb mapping exists", async () => {
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      const query = decodeURIComponent(requestUrl.pathname.split("/").pop() ?? "");
      const results = requestUrl.hostname === "heiwastream.fr" && query === "Frieren"
        ? [{ type: "tv", tmdb: 209867, title: "Frieren", year: 2023 }]
        : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    }));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 154587,
      format: "TV",
      seasonYear: 2023,
      title: {
        english: "Frieren: Beyond Journey's End",
        romaji: "Sousou no Frieren",
        native: "葬送のフリーレン",
      },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 209867, type: "tv" },
    });
  });

  it("uses the exact Fribb mapping when HeiwaStream has no title result", async () => {
    fetchMock.mockImplementation(withFribb(async () => emptyHeiwaResults(), [apothecaryMapping]));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      title: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: "薬屋のひとりごと",
      },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        languages: ["VOSTFR", "VF", "VO"],
      },
      initialSeason: 1,
    });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("www.themoviedb.org"))).toBe(false);
  });

  it("resolves a recent season through the AniList PREQUEL root in Fribb's map", async () => {
    const records = [apothecaryMapping];
    fetchMock.mockImplementation(withFribb(async () => emptyHeiwaResults(), records));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 195516,
      rootAniListId: 161645,
      format: "TV",
      rootYear: 2023,
      targetSeason: 3,
      title: {
        english: "The Apothecary Diaries Season 3",
        romaji: "Kusuriya no Hitorigoto 3rd Season",
        native: "薬屋のひとりごと 第3期",
      },
      rootTitle: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: "薬屋のひとりごと",
      },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 220542, type: "tv" },
      initialSeason: 3,
    });
    expect(fetchMock.mock.calls.filter(([input]) => String(input) === FRIBB_URL)).toHaveLength(1);
  });

  it("uses TMDB's French title and seasons when credentials are configured", async () => {
    vi.stubEnv("TMDB_API_KEY", "tmdb-test");
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "api.themoviedb.org" && requestUrl.pathname === "/3/tv/220542") {
        return new Response(JSON.stringify({
          name: "Les Carnets de l'Apothicaire",
          first_air_date: "2023-01-10",
          seasons: [
            { season_number: 1, episode_count: 24, name: "Saison 1" },
            { season_number: 2, episode_count: 24, name: "Saison 2" },
          ],
        }), { status: 200 });
      }
      if (requestUrl.hostname === "heiwastream.fr") {
        const query = decodeURIComponent(requestUrl.pathname.split("/").pop() ?? "");
        if (query !== "Les Carnets de l'Apothicaire") return emptyHeiwaResults();
        return new Response(JSON.stringify({
          results: [{
            type: "tv",
            tmdb: 220542,
            title: "Les Carnets de l'Apothicaire",
            languages: ["VF", "VOSTFR"],
          }],
        }), { status: 200 });
      }
      return emptyHeiwaResults();
    }, [apothecaryMapping]));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      title: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: null,
      },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: {
        tmdb: 220542,
        title: "Les Carnets de l'Apothicaire",
        languages: ["VF", "VOSTFR"],
      },
      seasons: [
        { season: 1, episodeCount: 24 },
        { season: 2, episodeCount: 24 },
      ],
    });
  });

  it("uses Jikan French alternatives when the AniList title is not indexed", async () => {
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "api.jikan.moe") {
        return new Response(JSON.stringify({
          data: [{
            title_french: "Un nouvel animé",
            titles: [{ type: "French", title: "Un nouvel animé" }],
          }],
        }), { status: 200 });
      }
      const query = decodeURIComponent(requestUrl.pathname.split("/").pop() ?? "");
      const results = query === "Un nouvel animé"
        ? [{ type: "tv", tmdb: 345678, title: "Un nouvel animé", year: 2024 }]
        : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    }));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 290001,
      format: "TV",
      seasonYear: 2024,
      title: { english: "A New Anime", romaji: "Atarashii Anime", native: null },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 345678, type: "tv", title: "Un nouvel animé" },
    });
  });

  it("uses the official TMDB API for an anime missing from Fribb and never scrapes HTML", async () => {
    vi.stubEnv("TMDB_READ_TOKEN", "tmdb-read-token");
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "api.themoviedb.org") {
        expect(requestUrl.pathname).toBe("/3/search/tv");
        expect(requestUrl.searchParams.get("query")).toBe("New Anime");
        expect(requestUrl.searchParams.get("first_air_date_year")).toBe("2026");
        expect(new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers).get("Authorization"))
          .toBe("Bearer tmdb-read-token");
        return new Response(JSON.stringify({
          results: [{ id: 123456, name: "New Anime", first_air_date: "2026-01-01" }],
        }), { status: 200 });
      }
      return emptyHeiwaResults();
    }));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 299999,
      format: "TV",
      rootYear: 2026,
      title: { english: "New Anime", romaji: null, native: null },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 123456, type: "tv", title: "New Anime", year: 2026 },
    });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("www.themoviedb.org"))).toBe(false);
  });

  it("does not cache failed title lookups", async () => {
    fetchMock.mockImplementation(withFribb(async () => emptyHeiwaResults()));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const anime = {
      anilistId: 299998,
      format: "TV",
      title: { english: "Retry Anime", romaji: null, native: null },
    };

    const firstResult = await findHeiwaAnimeForAniList(anime);
    const firstCallCount = fetchMock.mock.calls.length;
    const secondResult = await findHeiwaAnimeForAniList(anime);

    expect(firstResult).toMatchObject({ matched: false, reason: "NO_TMDB_MATCH" });
    expect(secondResult).toMatchObject({ matched: false, reason: "NO_TMDB_MATCH" });
    expect(fetchMock.mock.calls.length).toBeGreaterThan(firstCallCount);
  });
});

describe("fetchCompleteHeiwaSeriesData", () => {
  it("uses the documented series route to return exact seasons, episode gaps, and languages, then caches the full response", async () => {
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      expect(requestUrl.pathname).toBe("/api/v1/tv/220542");
      const requestHeaders = new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers);
      expect(requestHeaders.get("Authorization")).toBe("Bearer test-key");
      expect(requestHeaders.get("User-Agent")).toBe("Nocturia/1.0");
      return new Response(JSON.stringify({
        tmdb: 220542,
        title: "Les Carnets de l'Apothicaire",
        seasons: [
          {
            season: 1,
            episodes: [
              { episode: 1, title: "Épisode un", languages: ["VOSTFR"] },
              { episode: 3, title: "Épisode trois", languages: ["VF", "VOSTFR"] },
            ],
          },
          {
            season: 2,
            episodes: [{ episode: 1, title: "Retour", languages: ["VF"] }],
          },
          { season: 3, episodes: [] },
        ],
      }), { status: 200 });
    }));
    const { fetchCompleteHeiwaSeriesData } = await import("./heiwa.server");

    const first = await fetchCompleteHeiwaSeriesData(220542, "tv");
    const second = await fetchCompleteHeiwaSeriesData(220542, "tv");

    expect(first).toEqual({
      tmdbId: 220542,
      mediaType: "tv",
      seasons: [
        {
          seasonNumber: 1,
          episodeCount: 2,
          episodes: [
            { number: 1, available: true, languages: ["VOSTFR"], title: "Épisode un" },
            { number: 3, available: true, languages: ["VF", "VOSTFR"], title: "Épisode trois" },
          ],
        },
        {
          seasonNumber: 2,
          episodeCount: 1,
          episodes: [{ number: 1, available: true, languages: ["VF"], title: "Retour" }],
        },
      ],
      languages: ["VOSTFR", "VF"],
      verified: true,
    });

    expect(second).toEqual(first);
    expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith("/api/v1/tv/220542"),
    )).toHaveLength(1);
    const cacheEntry = (globalThis as typeof globalThis & {
      __nocturiaCompleteSeriesCache?: Map<number, { expiresAt: number; value?: unknown }>;
    }).__nocturiaCompleteSeriesCache?.get(220542);
    expect(cacheEntry?.value).toEqual(first);
    expect(cacheEntry?.expiresAt).toBeGreaterThan(Date.now() + 12 * 60 * 60 * 1000 - 1_000);
  });

  it("returns Frieren's complete episode list from the documented endpoint", async () => {
    fetchMock.mockImplementation(withFribb(async () =>
      new Response(JSON.stringify({
        tmdb: 209867,
        title: "Frieren",
        seasons: [{
          season: 1,
          episodes: Array.from({ length: 28 }, (_, index) => ({
            episode: index + 1,
            languages: index < 14 ? ["VOSTFR"] : ["VF", "VOSTFR"],
          })),
        }],
      }), { status: 200 }),
    ));
    const { fetchCompleteHeiwaSeriesData } = await import("./heiwa.server");

    const result = await fetchCompleteHeiwaSeriesData(209867, "tv");

    expect(result.seasons[0]).toMatchObject({
      seasonNumber: 1,
      episodeCount: 28,
    });
    expect(result.seasons[0]?.episodes).toHaveLength(28);
    expect(result.seasons[0]?.episodes[14]?.languages).toEqual(["VF", "VOSTFR"]);
    expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith("/api/v1/tv/209867"),
    )).toHaveLength(1);
  });

  it("does not cache failed requests", async () => {
    fetchMock
      .mockImplementationOnce(withFribb(async () => new Response("unavailable", { status: 503 })))
      .mockImplementation(withFribb(async () => new Response(JSON.stringify({
        tmdb: 220542,
        seasons: [{ season: 1, episodes: [{ episode: 1, languages: ["VOSTFR"] }] }],
      }), { status: 200 })));
    const { fetchCompleteHeiwaSeriesData } = await import("./heiwa.server");

    await expect(fetchCompleteHeiwaSeriesData(220542, "tv")).rejects.toThrow("503");
    await expect(fetchCompleteHeiwaSeriesData(220542, "tv")).resolves.toMatchObject({
      verified: true,
      seasons: [{ seasonNumber: 1, episodeCount: 1 }],
    });
    expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith("/api/v1/tv/220542"),
    )).toHaveLength(2);
  });
});
