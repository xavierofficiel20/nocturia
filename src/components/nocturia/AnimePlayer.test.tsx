import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findHeiwaAnimeFromAniList, addToHistory } = vi.hoisted(() => ({
  findHeiwaAnimeFromAniList: vi.fn(),
  addToHistory: vi.fn(),
}));

vi.mock("@/lib/heiwa.server.fn", () => ({ findHeiwaAnimeFromAniList }));
vi.mock("@/lib/profiles", () => ({
  useProfile: () => ({ activeProfileId: "profile-id", addToHistory }),
}));

import AnimePlayer from "./AnimePlayer";

const props = {
  animeId: 161645,
  title: {
    english: "The Apothecary Diaries",
    romaji: "Kusuriya no Hitorigoto",
    native: "薬屋のひとりごと",
  },
  format: "TV",
  seasonYear: 2023,
  startYear: 2023,
  synonyms: [],
  rootAniListId: 161645,
  rootSeasons: [{ season: 1, episodeCount: 24 }],
  rootTitle: {
    english: "The Apothecary Diaries",
    romaji: "Kusuriya no Hitorigoto",
    native: "薬屋のひとりごと",
  },
  rootSynonyms: [],
  rootYear: 2023,
  targetSeason: 1,
  coverImage: "https://images.example/anime.jpg",
  totalEpisodes: 24,
};

function renderPlayer() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AnimePlayer {...props} />
    </QueryClientProvider>,
  );
}

describe("AnimePlayer ZPLAYER", () => {
  beforeEach(() => {
    findHeiwaAnimeFromAniList.mockReset();
    addToHistory.mockReset().mockResolvedValue(true);
  });

  it("uses the mapped TMDB id directly and renders the only ZPLAYER iframe", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/01/01?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
    });

    const { container } = renderPlayer();

    const iframe = await screen.findByTitle("The Apothecary Diaries");
    await waitFor(() => {
      expect(iframe).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/220542/01/01?site=pk_ugCpAa3QbiMFjy7x",
      );
    });
    expect(iframe).toHaveAttribute("allow", "autoplay; fullscreen; picture-in-picture");
    expect(iframe).toHaveAttribute("allowfullscreen");
    expect(iframe).toHaveClass("aspect-video", "w-full", "border-0");
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(container.querySelectorAll("select, [role=combobox], [role=radiogroup]")).toHaveLength(0);
    expect(screen.queryByText(/Saison \d/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Épisode \d/)).not.toBeInTheDocument();
    expect(screen.queryByText("VOSTFR")).not.toBeInTheDocument();
    expect(findHeiwaAnimeFromAniList).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(addToHistory).toHaveBeenCalledWith({
        animeId: 161645,
        title: "The Apothecary Diaries",
        coverImage: "https://images.example/anime.jpg",
        season: 1,
        episode: 1,
        totalEpisodes: 24,
        language: "VOSTFR",
        progressSeconds: 0,
      });
    });
  });

  it("renders a movie embed without TV season or episode segments", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 12345,
        type: "movie",
        title: "Example Movie",
        embedUrl: "https://heiwastream.fr/embed/movie/12345?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AnimePlayer {...props} format="MOVIE" />
      </QueryClientProvider>,
    );

    expect(await screen.findByTitle("The Apothecary Diaries")).toHaveAttribute(
      "src",
      "https://heiwastream.fr/embed/movie/12345?site=pk_ugCpAa3QbiMFjy7x",
    );
  });
});
