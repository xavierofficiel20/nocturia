import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const FRIBB_URL =
  "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-mini.json";

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubEnv("HEIWA_API_KEY", "test-key");
  vi.stubGlobal("fetch", fetchMock);
  const cache = globalThis as typeof globalThis & {
    __nocturiaFribbAnimeListCache?: unknown;
    __nocturiaSeriesSeasonsTreeCache?: unknown;
    __nocturiaJikanRequestQueue?: unknown;
  };
  delete cache.__nocturiaFribbAnimeListCache;
  delete cache.__nocturiaSeriesSeasonsTreeCache;
  delete cache.__nocturiaJikanRequestQueue;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("buildSeriesSeasonsTree", () => {
  it("combines Fribb, AniList, Jikan, and Heiwa data and caches the result", async () => {
    const nodes = new Map([
      [161645, {
        id: 161645,
        format: "TV",
        title: { english: "The Apothecary Diaries", romaji: "Kusuriya no Hitorigoto", native: null },
        seasonYear: 2023,
        startDate: { year: 2023 },
        episodes: 24,
        status: "FINISHED",
        nextAiringEpisode: null,
        relations: [{ relationType: "SEQUEL", node: { id: 176496, format: "TV" } }],
      }],
      [176496, {
        id: 176496,
        format: "TV",
        title: { english: "The Apothecary Diaries Season 2", romaji: "Kusuriya no Hitorigoto 2nd Season", native: null },
        seasonYear: 2025,
        startDate: { year: 2025 },
        episodes: 24,
        status: "FINISHED",
        nextAiringEpisode: null,
        relations: [
          { relationType: "PREQUEL", node: { id: 161645, format: "TV" } },
          { relationType: "SEQUEL", node: { id: 195516, format: "TV" } },
        ],
      }],
      [195516, {
        id: 195516,
        format: "TV",
        title: { english: "The Apothecary Diaries Season 3", romaji: "Kusuriya no Hitorigoto 3rd Season", native: null },
        seasonYear: 2027,
        startDate: { year: 2027 },
        episodes: null,
        status: "NOT_YET_RELEASED",
        nextAiringEpisode: { episode: 1 },
        relations: [{ relationType: "PREQUEL", node: { id: 176496, format: "TV" } }],
      }],
    ]);

    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (String(input) === FRIBB_URL) {
        return new Response(JSON.stringify([
          { anilist_id: 161645, mal_id: 50602, type: "TV", themoviedb_id: { tv: 220542 } },
          { anilist_id: 176496, mal_id: 58738, type: "TV", themoviedb_id: { tv: 220542 } },
          { anilist_id: 195516, mal_id: 99999, type: "TV", themoviedb_id: { tv: 220542 } },
        ]), { status: 200 });
      }
      if (url.hostname === "graphql.anilist.co") {
        const requestBody = JSON.parse(String(init?.body)) as { variables: { id: number } };
        const node = nodes.get(requestBody.variables.id);
        return new Response(JSON.stringify({
          data: {
            Media: node ? { ...node, relations: { edges: node.relations } } : null,
          },
        }), { status: 200 });
      }
      if (url.hostname === "api.jikan.moe") {
        const malId = Number(url.pathname.split("/")[3]);
        const title = malId === 50602 ? "Mao Mao" : "The New Journey";
        return new Response(JSON.stringify({
          data: [{ mal_id: 1, title, aired: { from: "2023-10-22T00:00:00+00:00" } }],
          pagination: { has_next_page: false, items: { total: 24 } },
        }), { status: 200 });
      }
      const availableMatch = url.pathname.match(/\/available\/tv\/220542\/(\d+)\/1$/);
      if (availableMatch) {
        expect(new Headers(init?.headers).get("Authorization")).toBeTruthy();
        expect(new Headers(init?.headers).get("User-Agent")).toBe("Nocturia/1.0");
        return new Response(JSON.stringify({
          available: Number(availableMatch[1]) < 3,
          languages: ["VF", "VOSTFR"],
        }), { status: 200 });
      }
      const seasonMatch = url.pathname.match(/\/tv\/220542\/(\d+)$/);
      if (seasonMatch) {
        const seasonNumber = Number(seasonMatch[1]);
        return new Response(JSON.stringify({
          tmdb: 220542,
          seasons: [{
            season: seasonNumber,
            episodes: seasonNumber === 1
              ? [
                  { episode: 1, title: "Mao Mao (FR)", languages: ["VOSTFR"] },
                  { episode: 3, title: "Épisode trois", languages: ["VF", "VOSTFR"] },
                ]
              : [{ episode: 1, title: "Saison deux", languages: ["VF"] }],
          }],
        }), { status: 200 });
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    const { buildSeriesSeasonsTree } = await import("./heiwa.server");
    const tree = await buildSeriesSeasonsTree(195516);
    const repeatedTree = await buildSeriesSeasonsTree(195516);

    expect(tree).toMatchObject({
      anilistId: 195516,
      tmdbId: 220542,
      seasons: [
        {
          seasonNumber: 1,
          anilistId: 161645,
          malId: 50602,
          year: 2023,
          expectedEpisodes: 24,
          availableEpisodeCount: 2,
          isAvailable: true,
          episodes: [
            { number: 1, title: "Mao Mao", languages: ["VOSTFR"] },
            { number: 3, languages: ["VF", "VOSTFR"] },
          ],
        },
        {
          seasonNumber: 2,
          anilistId: 176496,
          malId: 58738,
          year: 2025,
          expectedEpisodes: 24,
          availableEpisodeCount: 1,
          isAvailable: true,
          episodes: [{ number: 1, title: "The New Journey", languages: ["VF"] }],
        },
        {
          seasonNumber: 3,
          anilistId: 195516,
          malId: 99999,
          year: 2027,
          status: "NOT_YET_RELEASED",
          availableEpisodeCount: 0,
          isAvailable: false,
          statusLabel: "Bientôt",
          episodes: [],
        },
      ],
      languages: ["VOSTFR", "VF"],
    });
    expect(repeatedTree).toEqual(tree);
    expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("api.jikan.moe"),
    )).toHaveLength(2);
    expect(fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/available/tv/220542/"),
    )).toHaveLength(3);
    expect(fetchMock.mock.calls.filter(([input]) =>
      /\/tv\/220542\/[12]$/.test(String(input)),
    )).toHaveLength(2);
    const treeCache = (globalThis as typeof globalThis & {
      __nocturiaSeriesSeasonsTreeCache?: Map<number, { expiresAt: number; value?: unknown }>;
    }).__nocturiaSeriesSeasonsTreeCache?.get(195516);
    expect(treeCache?.value).toEqual(tree);
    expect(treeCache?.expiresAt).toBeGreaterThan(Date.now() + 12 * 60 * 60 * 1000 - 1_000);
  });

  it("does not cache an AniList failure", async () => {
    let anilistRequests = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (String(input) === FRIBB_URL) {
        return new Response(JSON.stringify([
          { anilist_id: 161645, type: "TV", themoviedb_id: { tv: 220542 } },
        ]), { status: 200 });
      }
      if (url.hostname === "graphql.anilist.co") {
        anilistRequests += 1;
        if (anilistRequests === 1) {
          return new Response(JSON.stringify({}), { status: 503 });
        }
        return new Response(JSON.stringify({
          data: {
            Media: {
              id: 161645,
              format: "TV",
              title: { english: "The Apothecary Diaries", romaji: "Kusuriya no Hitorigoto", native: null },
              seasonYear: 2023,
              startDate: { year: 2023 },
              episodes: 24,
              status: "NOT_YET_RELEASED",
              nextAiringEpisode: { episode: 1 },
              relations: { edges: [] },
            },
          },
        }), { status: 200 });
      }
      if (url.pathname === "/api/v1/available/tv/220542/1/1") {
        return new Response("not found", { status: 404 });
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    const { buildSeriesSeasonsTree } = await import("./heiwa.server");
    await expect(buildSeriesSeasonsTree(161645)).rejects.toThrow("AniList 503");
    await expect(buildSeriesSeasonsTree(161645)).resolves.toMatchObject({
      tmdbId: 220542,
      seasons: [{ seasonNumber: 1, isAvailable: false }],
    });
    expect(anilistRequests).toBe(2);
  });
});
