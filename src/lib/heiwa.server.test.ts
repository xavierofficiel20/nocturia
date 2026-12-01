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
  kind: "movie" | "series";
}) {
  return {
    ...input,
    ids: { tmdb: input.tmdb },
    languages: ["VOSTFR"],
  };
}

describe("findHeiwaAnimeForAniList", () => {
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
      anilistId: 166500,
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
});
