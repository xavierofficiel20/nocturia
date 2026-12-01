import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubEnv("HEIWA_API_KEY", "test-key");
  vi.stubEnv("VITE_HEIWA_API_URLS", "https://heiwastream.fr/api/v1");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function findResult(input: {
  type: "movie" | "tv";
  tmdb: number;
  title: string;
  year: number;
  kind?: "movie" | "series";
}) {
  return {
    ...input,
    ids: { tmdb: input.tmdb },
    languages: ["VOSTFR"],
  };
}

describe("findHeiwaAnimeForAniList", () => {
  it("finds Frieren by its short title without requiring a kind field", async () => {
    fetchMock.mockImplementation(async (input) => {
      const query = decodeURIComponent(new URL(String(input)).pathname.split("/").pop() ?? "");
      const results = query === "Frieren"
        ? [{ type: "tv", tmdb: 209867, title: "Frieren", year: 2023, ids: { tmdb: 209867 }, languages: ["VOSTFR"] }]
        : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    });
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);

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

    const heiwaQueries = fetchMock.mock.calls
      .map(([input]) => decodeURIComponent(String(input)))
      .filter((input) => input.includes("/api/v1/find/"));
    expect(heiwaQueries[0]).toContain("/find/Frieren");
    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 209867, type: "tv" },
    });
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("best=Frieren (tmdb=209867, type=tv, score=140)"),
    );
    infoSpy.mockRestore();
  });

  it("searches titles and rejects an unrelated movie sharing the AniList ID", async () => {
    fetchMock.mockImplementation(async (input) => {
      const query = decodeURIComponent(new URL(String(input)).pathname.split("/").pop() ?? "");
      const results = query === "The Apothecary Diaries"
        ? [findResult({ type: "movie", tmdb: 161645, title: "Ip Man 3", year: 2015, kind: "movie" })]
        : query === "Kusuriya no Hitorigoto"
          ? [findResult({ type: "tv", tmdb: 213191, title: "The Apothecary Diaries", year: 2023, kind: "series" })]
          : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      seasonYear: 2023,
      title: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: "薬屋のひとりごと",
      },
    });

    const searchedTitles = fetchMock.mock.calls.map(([input]) =>
      decodeURIComponent(new URL(String(input)).pathname.split("/").pop() ?? ""),
    );
    expect(searchedTitles).toContain("The Apothecary Diaries");
    expect(searchedTitles).toContain("Kusuriya no Hitorigoto");
    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 213191, type: "tv" },
      initialSeason: 1,
    });
    if (resolution.matched) expect(resolution.anime.tmdb).not.toBe(161645);
  });

  it("uses the parent title and targets season two for a sequel", async () => {
    fetchMock.mockImplementation(async (input) => {
      const query = decodeURIComponent(new URL(String(input)).pathname.split("/").pop() ?? "");
      const results = query === "The Apothecary Diaries"
        ? [findResult({ type: "tv", tmdb: 213191, title: "The Apothecary Diaries", year: 2023, kind: "series" })]
        : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 176496,
      format: "TV",
      seasonYear: 2025,
      title: {
        english: "The Apothecary Diaries Season 2",
        romaji: "Kusuriya no Hitorigoto 2nd Season",
        native: "薬屋のひとりごと 第2期",
      },
      prequelTitle: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: "薬屋のひとりごと",
      },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 213191, type: "tv" },
      initialSeason: 2,
    });
  });

  it("uses the season-one root title and year for season three", async () => {
    fetchMock.mockImplementation(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "api.jikan.moe") {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      const query = decodeURIComponent(requestUrl.pathname.split("/").pop() ?? "");
      const results = query === "The Apothecary Diaries"
        ? [{ type: "tv", tmdb: 213191, title: "The Apothecary Diaries", year: 2023, ids: { tmdb: 213191 }, languages: ["VOSTFR"] }]
        : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 195516,
      format: "TV",
      seasonYear: 2027,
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
      anime: { tmdb: 213191, type: "tv" },
      initialSeason: 3,
    });
  });

  it("uses French alternative titles when the main AniList titles are not indexed", async () => {
    fetchMock.mockImplementation(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "api.jikan.moe") {
        return new Response(JSON.stringify({
          data: [{
            title_french: "Les Carnets de l'Apothicaire",
            titles: [{ title: "Les Carnets de l'Apothicaire" }],
          }],
        }), { status: 200 });
      }
      const query = decodeURIComponent(requestUrl.pathname.split("/").pop() ?? "");
      const results = query === "Les Carnets de l'Apothicaire"
        ? [{
            type: "tv",
            tmdb: 213191,
            title: "Les Carnets de l'Apothicaire",
            year: 2023,
            ids: { tmdb: 213191 },
            languages: ["VOSTFR"],
          }]
        : [];
      return new Response(JSON.stringify({ results }), { status: 200 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      seasonYear: 2023,
      rootYear: 2023,
      targetSeason: 1,
      title: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: "薬屋のひとりごと",
      },
      rootTitle: {
        english: "The Apothecary Diaries",
        romaji: "Kusuriya no Hitorigoto",
        native: "薬屋のひとりごと",
      },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 213191, type: "tv", title: "Les Carnets de l'Apothicaire" },
      initialSeason: 1,
    });
  });

  it("uses the TMDB API directly when HeiwaStream has no safe match", async () => {
    vi.stubEnv("TMDB_API_KEY", "tmdb-test");
    fetchMock.mockImplementation(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "api.themoviedb.org") {
        expect(requestUrl.searchParams.get("query")).toBe("The Apothecary Diaries");
        expect(requestUrl.searchParams.get("first_air_date_year")).toBe("2023");
        return new Response(JSON.stringify({
          results: [{
            id: 213191,
            name: "The Apothecary Diaries",
            first_air_date: "2023-01-10",
          }],
        }), { status: 200 });
      }
      const query = decodeURIComponent(requestUrl.pathname.split("/").pop() ?? "");
      if (requestUrl.hostname === "heiwastream.fr" && requestUrl.pathname.includes("/find/")) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ results: query ? [] : [] }), { status: 200 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      seasonYear: 2023,
      rootYear: 2023,
      targetSeason: 1,
      title: { english: "The Apothecary Diaries", romaji: "Kusuriya no Hitorigoto", native: null },
      rootTitle: { english: "The Apothecary Diaries", romaji: "Kusuriya no Hitorigoto", native: null },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 213191, type: "tv", title: "The Apothecary Diaries", year: 2023 },
    });
  });

  it("scrapes a TMDB TV result when no API key is configured", async () => {
    fetchMock.mockImplementation(async (input) => {
      const requestUrl = new URL(String(input));
      if (requestUrl.hostname === "www.themoviedb.org") {
        return new Response(
          '<div class="card"><h2><a href="/tv/213191-the-apothecary-diaries">The Apothecary Diaries</a></h2><span>2023</span></div>',
          { status: 200 },
        );
      }
      if (requestUrl.hostname === "heiwastream.fr" && requestUrl.pathname.includes("/find/")) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      if (requestUrl.hostname === "api.jikan.moe") {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const resolution = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      seasonYear: 2023,
      rootYear: 2023,
      targetSeason: 1,
      title: { english: "The Apothecary Diaries", romaji: "Kusuriya no Hitorigoto", native: null },
      rootTitle: { english: "The Apothecary Diaries", romaji: "Kusuriya no Hitorigoto", native: null },
    });

    expect(resolution).toMatchObject({
      matched: true,
      anime: { tmdb: 213191, type: "tv", title: "The Apothecary Diaries" },
    });
  });

  it("does not cache failed resolutions so a later lookup retries", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ results: [] }), { status: 200 }));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const anime = {
      anilistId: 200001,
      format: "TV",
      title: { english: "Retry Anime", romaji: null, native: null },
    };

    const firstResult = await findHeiwaAnimeForAniList(anime);
    const firstCallCount = fetchMock.mock.calls.length;
    const secondResult = await findHeiwaAnimeForAniList(anime);

    expect(firstResult).toMatchObject({ matched: false, reason: "NO_TMDB_MATCH" });
    expect(secondResult).toMatchObject({ matched: false, reason: "NO_TMDB_MATCH" });
    expect(fetchMock).toHaveBeenCalledTimes(firstCallCount * 2);
  });
});
