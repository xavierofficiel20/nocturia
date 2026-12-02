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
    __nocturiaAvailableSeasonsCache?: unknown;
  }).__nocturiaFribbAnimeListCache;
  delete (globalThis as typeof globalThis & {
    __nocturiaAvailableSeasonsCache?: unknown;
  }).__nocturiaAvailableSeasonsCache;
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

describe("resolveAvailableSeasonsAndEpisodes", () => {
  it("detects Apothecary Diaries' two hosted seasons, exact episode counts, and caches by TMDB ID", async () => {
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      const match = requestUrl.pathname.match(/\/available\/tv\/(\d+)\/(\d+)\/(\d+)$/);
      if (!match) return emptyHeiwaResults();
      const requestHeaders = new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers);
      expect(requestHeaders.get("Authorization")).toBe("Bearer test-key");
      expect(requestHeaders.get("User-Agent")).toBe("Nocturia/1.0");
      const tmdb = Number(match[1]);
      const season = Number(match[2]);
      const episode = Number(match[3]);
      return new Response(JSON.stringify({
        available: tmdb === 220542 && (season === 1 || season === 2) && episode <= 24,
        languages: season === 1 ? ["VOSTFR"] : ["VF", "VOSTFR"],
      }), { status: 200 });
    }));
    const { resolveAvailableSeasonsAndEpisodes } = await import("./heiwa.server");

    const first = await resolveAvailableSeasonsAndEpisodes(220542, [
      { season: 1, episodeCount: 24 },
      { season: 2, episodeCount: 24 },
      { season: 3, episodeCount: 1 },
    ]);
    const requestCount = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/available/tv/220542/"),
    ).length;
    const second = await resolveAvailableSeasonsAndEpisodes(220542);

    expect(first).toMatchObject({
      verified: true,
      seasons: [
        { season: 1, episodeCount: 24 },
        { season: 2, episodeCount: 24 },
      ],
      languages: ["VOSTFR", "VF"],
    });
    expect(second).toEqual(first);
    expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/available/tv/220542/"),
    )).toHaveLength(requestCount);
    expect(fetchMock.mock.calls.some(([input]) =>
      String(input).includes("/available/tv/220542/3/1"),
    )).toBe(true);
  });

  it("counts Frieren's hosted episodes with exponential bounds and binary search", async () => {
    fetchMock.mockImplementation(withFribb(async (input) => {
      const requestUrl = new URL(String(input));
      const match = requestUrl.pathname.match(/\/available\/tv\/(\d+)\/(\d+)\/(\d+)$/);
      if (!match) return emptyHeiwaResults();
      const [, tmdb, season, episode] = match;
      return new Response(JSON.stringify({
        available: Number(tmdb) === 209867 && Number(season) === 1 && Number(episode) <= 28,
        languages: ["VOSTFR", "VF"],
      }), { status: 200 });
    }));
    const { resolveAvailableSeasonsAndEpisodes } = await import("./heiwa.server");

    const resolution = await resolveAvailableSeasonsAndEpisodes(209867, [
      { season: 1, episodeCount: 28 },
    ]);

    expect(resolution).toMatchObject({
      verified: true,
      seasons: [{ season: 1, episodeCount: 28 }],
      languages: ["VOSTFR", "VF"],
    });
    const probeCount = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/available/tv/209867/"),
    ).length;
    expect(probeCount).toBeLessThan(20);
  });
});
