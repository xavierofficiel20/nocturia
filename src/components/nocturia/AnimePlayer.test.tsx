import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findHeiwaAnimeFromAniList, getHeiwaAnimeDetails } = vi.hoisted(() => ({
  findHeiwaAnimeFromAniList: vi.fn(),
  getHeiwaAnimeDetails: vi.fn(),
}));

vi.mock("@/lib/heiwa.server.fn", () => ({
  findHeiwaAnimeFromAniList,
  getHeiwaAnimeDetails,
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
    getHeiwaAnimeDetails.mockImplementation(() => new Promise(() => {}));
  });

  it("opens the Fribb embed while Heiwa season details are still pending", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AnimePlayer
          animeId={195516}
          rootAniListId={161645}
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
    expect(getHeiwaAnimeDetails).toHaveBeenCalledWith({
      data: { type: "tv", tmdb: 220542 },
    });
  });
});
