import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const FRIBB_URL = "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json";
const rootMapping = {
  type: "TV",
  anilist_id: 161645,
  themoviedb_id: { tv: 220542 },
};

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("HEIWA_API_KEY", "");
  vi.stubEnv("TMDB_READ_TOKEN", "");
  vi.stubEnv("TMDB_API_KEY", "");
  const cache = globalThis as typeof globalThis & {
    __nocturiaFribbAnimeListCache?: unknown;
    __nocturiaCompleteSeriesCache?: unknown;
    __nocturiaSeriesSeasonsTreeCache?: unknown;
    __nocturiaSeasonMetaCache?: unknown;
    __nocturiaHeiwaApiState?: unknown;
    __nocturiaEpisodeMetaCache?: unknown;
  };
  delete cache.__nocturiaFribbAnimeListCache;
  delete cache.__nocturiaCompleteSeriesCache;
  delete cache.__nocturiaSeriesSeasonsTreeCache;
  delete cache.__nocturiaSeasonMetaCache;
  delete cache.__nocturiaHeiwaApiState;
  delete cache.__nocturiaEpisodeMetaCache;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const apothecary = {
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
};

describe("findHeiwaAnimeForAniList", () => {
  it("uses the mapped AniList ID and returns the official non-padded HeiwaStream TV URL", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify([rootMapping]), { status: 200 }));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const result = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      targetSeason: 1,
      ...apothecary,
    });

    expect(result).toMatchObject({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(FRIBB_URL);
  });

  it("resolves a later AniList season through its PREQUEL root and embeds the TMDB series", async () => {
    const sequelMapping = {
      ...rootMapping,
      anilist_id: 195516,
      themoviedb_id: { tv: 999111 },
    };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([rootMapping, sequelMapping]), { status: 200 }),
    );
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const result = await findHeiwaAnimeForAniList({
      anilistId: 195516,
      rootAniListId: 161645,
      format: "TV",
      targetSeason: 3,
      ...apothecary,
    });

    expect(result).toMatchObject({
      matched: true,
      initialSeason: 3,
      anime: {
        tmdb: 220542,
        embedUrl: "https://heiwastream.fr/embed/tv/220542/3/1?site=pk_ugCpAa3QbiMFjy7x",
      },
    });
  });

  it("never treats an AniList ID as a TMDB ID when no Fribb mapping exists", async () => {
    fetchMock.mockResolvedValue(new Response("[]", { status: 200 }));
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const result = await findHeiwaAnimeForAniList({
      anilistId: 161645,
      format: "TV",
      ...apothecary,
    });

    expect(result).toEqual({
      matched: false,
      reason: "NO_TMDB_MATCH",
      initialSeason: 1,
    });
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it("uses the movie embed URL for a mapped movie", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            type: "MOVIE",
            anilist_id: 100,
            themoviedb_id: { movie: 200 },
          },
        ]),
        { status: 200 },
      ),
    );
    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");

    const result = await findHeiwaAnimeForAniList({
      anilistId: 100,
      format: "MOVIE",
      title: { english: "Example Movie", romaji: null, native: null },
    });

    expect(result).toMatchObject({
      matched: true,
      anime: {
        tmdb: 200,
        type: "movie",
        embedUrl: "https://heiwastream.fr/embed/movie/200?site=pk_ugCpAa3QbiMFjy7x",
      },
    });
  });

  it("enriches missing seasons chronologically and reconciles Jujutsu Kaisen S2 into TMDB Season 1 ep 25", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { type: "TV", anilist_id: 113415, themoviedb_id: { tv: 95479 }, season: { tmdb: 1 } },
            { type: "TV", anilist_id: 145064, themoviedb_id: { tv: 95479 }, season: { tmdb: 2 } },
            {
              type: "TV",
              anilist_id: 172463,
              themoviedb_id: { tv: 95479 },
              season: { tmdb: 1 },
              episode_offset: { tmdb: 47 },
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              Page: {
                media: [
                  {
                    id: 172463,
                    episodes: 12,
                    status: "FINISHED",
                    seasonYear: 2026,
                    title: { english: "JUJUTSU KAISEN Season 3", romaji: "Jujutsu Kaisen 3" },
                  },
                ],
              },
            },
          }),
          { status: 200 },
        ),
      );

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const result = await findHeiwaAnimeForAniList({
      anilistId: 145064,
      rootAniListId: 113415,
      format: "TV",
      targetSeason: 2,
      aniListSeasons: [
        { anilistId: 113415, season: 1, episodeCount: 24, name: "JUJUTSU KAISEN", year: 2020 },
        {
          anilistId: 145064,
          season: 2,
          episodeCount: 23,
          name: "JUJUTSU KAISEN Season 2",
          year: 2023,
        },
      ],
      title: {
        english: "JUJUTSU KAISEN Season 2",
        romaji: "Jujutsu Kaisen 2nd Season",
        native: null,
      },
    });

    expect(result).toMatchObject({
      matched: true,
      initialSeason: 1,
      initialEpisode: 25,
      seasonsSource: "estimated",
      seasons: [{ season: 1, episodeCount: 59 }],
      anime: {
        tmdb: 95479,
        embedUrl: "https://heiwastream.fr/embed/tv/95479/1/25?site=pk_ugCpAa3QbiMFjy7x",
      },
    });
  });

  it("queries HeiwaStream API v1 directly with Bearer + User-Agent when HEIWA_API_KEY is configured", async () => {
    vi.stubEnv("HEIWA_API_KEY", "hs_test_secret_key");

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { type: "TV", anilist_id: 113415, themoviedb_id: { tv: 95479 }, season: { tmdb: 1 } },
            { type: "TV", anilist_id: 145064, themoviedb_id: { tv: 95479 }, season: { tmdb: 2 } },
            {
              type: "TV",
              anilist_id: 172463,
              themoviedb_id: { tv: 95479 },
              season: { tmdb: 1 },
              episode_offset: { tmdb: 47 },
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            tmdb: 95479,
            type: "tv",
            title: "Jujutsu Kaisen",
            seasons: [
              {
                season: 1,
                anilist: 113415,
                episodes: [
                  { episode: 1, title: "Ryomen Sukuna", languages: ["VF", "VOSTFR"] },
                  { episode: 25, title: "Trésor caché", languages: ["VOSTFR"] },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const result = await findHeiwaAnimeForAniList({
      anilistId: 145064,
      rootAniListId: 113415,
      format: "TV",
      targetSeason: 2,
      aniListSeasons: [
        { anilistId: 113415, season: 1, episodeCount: 24, name: "JUJUTSU KAISEN", year: 2020 },
        {
          anilistId: 145064,
          season: 2,
          episodeCount: 23,
          name: "JUJUTSU KAISEN Season 2",
          year: 2023,
        },
        {
          anilistId: 172463,
          season: 3,
          episodeCount: 12,
          name: "JUJUTSU KAISEN Season 3",
          year: 2026,
        },
      ],
      title: {
        english: "JUJUTSU KAISEN Season 2",
        romaji: "Jujutsu Kaisen 2nd Season",
        native: null,
      },
    });

    expect(result).toMatchObject({
      matched: true,
      seasonsSource: "heiwa_api",
      initialSeason: 1,
      initialEpisode: 25,
      anime: {
        tmdb: 95479,
        embedUrl: "https://heiwastream.fr/embed/tv/95479/1/25?site=pk_ugCpAa3QbiMFjy7x",
      },
    });

    const apiCall = fetchMock.mock.calls[1];
    expect(String(apiCall?.[0])).toBe("https://heiwastream.fr/api/v1/tv/95479");
    const headers = apiCall?.[1]?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer hs_test_secret_key");
    expect(headers["User-Agent"]).toBe("Nocturia/1.0");
  });

  it("respects 429 Retry-After cooldown and stops calling HeiwaStream API during the cooldown window", async () => {
    vi.stubEnv("HEIWA_API_KEY", "hs_test_secret_key");
    fetchMock.mockResolvedValueOnce(
      new Response("Too Many Requests", { status: 429, headers: { "Retry-After": "120" } }),
    );

    const { fetchHeiwaTvSeries } = await import("./heiwa-api.server");
    const first = await fetchHeiwaTvSeries(95479);
    const second = await fetchHeiwaTvSeries(209867);

    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("enriches missing seasons truncated by AniList relation depth and preserves split-cour episode offset", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { type: "TV", anilist_id: 16498, themoviedb_id: { tv: 1429 }, season: { tmdb: 1 } },
            { type: "TV", anilist_id: 20958, themoviedb_id: { tv: 1429 }, season: { tmdb: 2 } },
            { type: "TV", anilist_id: 99147, themoviedb_id: { tv: 1429 }, season: { tmdb: 3 } },
            {
              type: "TV",
              anilist_id: 104578,
              themoviedb_id: { tv: 1429 },
              season: { tmdb: 3 },
              episode_offset: { tmdb: 12 },
            },
          ]),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              Page: {
                media: [
                  {
                    id: 16498,
                    episodes: 25,
                    status: "FINISHED",
                    seasonYear: 2013,
                    title: { english: "Attack on Titan", romaji: "Shingeki no Kyojin" },
                  },
                ],
              },
            },
          }),
          { status: 200 },
        ),
      );

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const result = await findHeiwaAnimeForAniList({
      anilistId: 104578,
      rootAniListId: 20958,
      format: "TV",
      targetSeason: 3,
      aniListSeasons: [
        { anilistId: 20958, season: 1, episodeCount: 12, name: "Attack on Titan Season 2" },
        { anilistId: 99147, season: 2, episodeCount: 12, name: "Attack on Titan Season 3" },
        { anilistId: 104578, season: 3, episodeCount: 10, name: "Attack on Titan Season 3 Part 2" },
      ],
      title: {
        english: "Attack on Titan Season 3 Part 2",
        romaji: "Shingeki no Kyojin Season 3 Part 2",
        native: null,
      },
    });

    expect(result).toMatchObject({
      matched: true,
      initialSeason: 3,
      initialEpisode: 13,
      seasons: [
        { season: 1, episodeCount: 25 },
        { season: 2, episodeCount: 12 },
        { season: 3, episodeCount: 22 },
      ],
    });
  });

  it("enriches displaySeasons with AniZip thumbnails and TMDB fr-FR titles while keeping exact TMDB player coordinates", async () => {
    vi.stubEnv("TMDB_READ_TOKEN", "tmdb_test_bearer_token");

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === FRIBB_URL) {
        return new Response(
          JSON.stringify([
            { type: "TV", anilist_id: 154587, themoviedb_id: { tv: 209867 }, season: { tmdb: 1 } },
            {
              type: "TV",
              anilist_id: 182255,
              themoviedb_id: { tv: 209867 },
              season: { tmdb: 1 },
              episode_offset: { tmdb: 28 },
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes("api.ani.zip/mappings?anilist_id=154587")) {
        return new Response(
          JSON.stringify({
            episodes: {
              "1": {
                seasonNumber: 1,
                episodeNumber: 1,
                absoluteEpisodeNumber: 1,
                title: { fr: "La fin de l’aventure", en: "The Journey's End" },
                image: "https://artworks.thetvdb.com/frieren-1.jpg",
                runtime: 26,
              },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.ani.zip/mappings?anilist_id=182255")) {
        return new Response(
          JSON.stringify({
            episodes: {
              "1": {
                seasonNumber: 2,
                episodeNumber: 1,
                absoluteEpisodeNumber: 29,
                title: { en: "Shall We Go, Then?" },
                image: "https://artworks.thetvdb.com/frieren-29.jpg",
                runtime: 24,
              },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.themoviedb.org/3/tv/209867/season/1")) {
        return new Response(
          JSON.stringify({
            episodes: [
              {
                episode_number: 29,
                name: "Et si on y allait ?",
                still_path: "/frieren-ep29.jpg",
                runtime: 24,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const { findHeiwaAnimeForAniList } = await import("./heiwa.server");
    const result = await findHeiwaAnimeForAniList({
      anilistId: 154587,
      rootAniListId: 154587,
      format: "TV",
      targetSeason: 1,
      aniListSeasons: [
        { anilistId: 154587, season: 1, episodeCount: 28, name: "Frieren", year: 2023 },
        { anilistId: 182255, season: 2, episodeCount: 10, name: "Frieren Season 2", year: 2026 },
      ],
      title: {
        english: "Frieren: Beyond Journey's End",
        romaji: "Sousou no Frieren",
        native: null,
      },
    });

    expect(result.matched).toBe(true);
    if (!result.matched) return;
    expect(result.displaySeasons).toHaveLength(2);
    expect(result.displaySeasons?.[0]).toMatchObject({
      displaySeason: 1,
      year: 2023,
      episodeCount: 28,
    });
    expect(result.displaySeasons?.[0]?.episodes[0]).toMatchObject({
      displayEpisode: 1,
      tmdbSeason: 1,
      tmdbEpisode: 1,
      title: "La fin de l’aventure",
      thumbnail: "https://artworks.thetvdb.com/frieren-1.jpg",
      runtime: 26,
    });
    expect(result.displaySeasons?.[1]).toMatchObject({
      displaySeason: 2,
      year: 2026,
      episodeCount: 10,
    });
    expect(result.displaySeasons?.[1]?.episodes[0]).toMatchObject({
      displayEpisode: 1,
      tmdbSeason: 1,
      tmdbEpisode: 29,
      title: "Et si on y allait ?",
      thumbnail: "https://image.tmdb.org/t/p/w500/frieren-ep29.jpg",
      runtime: 24,
    });
  });
});
