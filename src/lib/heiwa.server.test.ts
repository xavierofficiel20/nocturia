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
  const cache = globalThis as typeof globalThis & {
    __nocturiaFribbAnimeListCache?: unknown;
    __nocturiaCompleteSeriesCache?: unknown;
    __nocturiaSeriesSeasonsTreeCache?: unknown;
  };
  delete cache.__nocturiaFribbAnimeListCache;
  delete cache.__nocturiaCompleteSeriesCache;
  delete cache.__nocturiaSeriesSeasonsTreeCache;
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
  it("uses the mapped AniList ID and returns the fixed ZPLAYER TV URL without title lookups", async () => {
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
        embedUrl: "https://heiwastream.fr/embed/tv/220542/01/01?site=pk_ugCpAa3QbiMFjy7x",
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
        embedUrl: "https://heiwastream.fr/embed/tv/220542/01/01?site=pk_ugCpAa3QbiMFjy7x",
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
});
