import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findHeiwaAnimeFromAniList, getHeiwaCompleteSeriesData } = vi.hoisted(() => ({
  findHeiwaAnimeFromAniList: vi.fn(),
  getHeiwaCompleteSeriesData: vi.fn(),
}));

vi.mock("@/lib/heiwa.server.fn", () => ({
  findHeiwaAnimeFromAniList,
  getHeiwaCompleteSeriesData,
}));

vi.mock("@/lib/profiles", () => ({
  useProfile: () => ({ activeProfileId: null, addToHistory: vi.fn() }),
}));

import AnimePlayer from "./AnimePlayer";

describe("AnimePlayer mapped fallback", () => {
  beforeEach(() => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        languages: ["VOSTFR", "VF", "VO"],
      },
      initialSeason: 3,
      seasons: [{ season: 3, episodeCount: 1 }],
    });
    getHeiwaCompleteSeriesData.mockResolvedValue({
      tmdbId: 220542,
      mediaType: "tv",
      verified: true,
      seasons: [{
        seasonNumber: 3,
        episodeCount: 1,
        episodes: [{ number: 1, available: true, languages: ["VOSTFR"] }],
      }],
      languages: ["VOSTFR"],
    });
  });

  it("opens the Fribb embed while complete Heiwa data is still pending", async () => {
    getHeiwaCompleteSeriesData.mockImplementation(() => new Promise(() => {}));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AnimePlayer
          animeId={195516}
          rootAniListId={161645}
          rootSeasons={[{ season: 1, episodeCount: 24 }, { season: 2, episodeCount: 24 }]}
          title={{
            english: "The Apothecary Diaries Season 3",
            romaji: "Kusuriya no Hitorigoto 3rd Season",
            native: null,
          }}
          format="TV"
          seasonYear={2027}
          startYear={2027}
          synonyms={[]}
          rootTitle={{
            english: "The Apothecary Diaries",
            romaji: "Kusuriya no Hitorigoto",
            native: null,
          }}
          rootSynonyms={[]}
          rootYear={2023}
          targetSeason={3}
          coverImage={null}
          totalEpisodes={1}
          defaultLanguage="VOSTFR"
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTitle(/The Apothecary Diaries Season 3 - S03E01/))
        .toHaveAttribute("src", expect.stringContaining("/embed/tv/220542/3/1?"));
    });
    expect(getHeiwaCompleteSeriesData).toHaveBeenCalledWith({
      data: { type: "tv", tmdb: 220542 },
    });
  });

  it("shows only detected seasons, selects the requested season, and resets an out-of-range episode", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        languages: ["VOSTFR", "VF"],
      },
      initialSeason: 2,
      seasons: [
        { season: 1, episodeCount: 24 },
        { season: 2, episodeCount: 24 },
        { season: 3, episodeCount: 1 },
      ],
    });
    getHeiwaCompleteSeriesData.mockResolvedValue({
      tmdbId: 220542,
      mediaType: "tv",
      verified: true,
      seasons: [
        {
          seasonNumber: 1,
          episodeCount: 2,
          episodes: [
            { number: 1, available: true, languages: ["VOSTFR"] },
            { number: 3, available: true, languages: ["VF", "VOSTFR"] },
          ],
        },
        {
          seasonNumber: 2,
          episodeCount: 24,
          episodes: Array.from({ length: 24 }, (_, index) => ({
            number: index + 1,
            available: true,
            languages: ["VF", "VOSTFR"],
          })),
        },
      ],
      languages: ["VOSTFR", "VF"],
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { fireEvent } = await import("@testing-library/react");
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AnimePlayer
          animeId={176496}
          rootAniListId={161645}
          rootSeasons={[
            { season: 1, episodeCount: 24 },
            { season: 2, episodeCount: 24 },
            { season: 3, episodeCount: 1 },
          ]}
          title={{
            english: "The Apothecary Diaries Season 2",
            romaji: "Kusuriya no Hitorigoto 2nd Season",
            native: null,
          }}
          format="TV"
          seasonYear={2025}
          startYear={2025}
          synonyms={[]}
          rootTitle={{
            english: "The Apothecary Diaries",
            romaji: "Kusuriya no Hitorigoto",
            native: null,
          }}
          rootSynonyms={[]}
          rootYear={2023}
          targetSeason={2}
          coverImage={null}
          totalEpisodes={24}
          defaultLanguage="VOSTFR"
          initialSeason={2}
          initialEpisode={24}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTitle(/The Apothecary Diaries Season 2 - S02E24/)).toBeInTheDocument();
    });
    const seasonSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Saison"]')!;
    expect(Array.from(seasonSelect.options).map((option) => option.textContent)).toEqual([
      "Saison 1 (2 ép.)",
      "Saison 2 (24 ép.)",
    ]);
    expect(seasonSelect.value).toBe("2");
    const episodeSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Épisode"]')!;
    expect(episodeSelect).toHaveValue("24");
    fireEvent.change(seasonSelect, { target: { value: "1" } });
    await waitFor(() => {
      expect(screen.getByTitle(/The Apothecary Diaries Season 2 - S01E01/)).toBeInTheDocument();
    });
    expect(episodeSelect).toHaveValue("1");
    expect(Array.from(episodeSelect.options).map((option) => option.value)).toEqual(["1", "3"]);
  });
});
