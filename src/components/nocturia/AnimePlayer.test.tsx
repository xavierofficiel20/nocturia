import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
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
  historyProgress: null,
  isWatchHistoryReady: true,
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
    window.localStorage.clear();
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
    // L'iframe remplit exactement la hauteur et déborde légèrement à droite (w-[102.8%])
    // avec scrolling="no" pour masquer la bande noire latérale de l'embed sans rogner haut/bas.
    expect(iframe).toHaveAttribute("scrolling", "no");
    expect(iframe).toHaveClass(
      "absolute",
      "inset-y-0",
      "left-0",
      "block",
      "h-full",
      "w-[102.8%]",
      "border-0",
    );
    expect(screen.getByRole("button", { name: "Plein écran sans bordure" })).toBeInTheDocument();
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(container.querySelectorAll("select, [role=combobox], [role=radiogroup]")).toHaveLength(
      0,
    );
    expect(screen.getByText("En cours : Saison 1 · Épisode 1")).toBeInTheDocument();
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
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AnimePlayer {...props} format="MOVIE" />
      </QueryClientProvider>,
    );

    expect(await screen.findByTitle("The Apothecary Diaries")).toHaveAttribute(
      "src",
      "https://heiwastream.fr/embed/movie/12345?site=pk_ugCpAa3QbiMFjy7x",
    );
  });

  it("opens the saved episode and keeps the iframe source stable when ZPLAYER changes episodes", async () => {
    window.localStorage.setItem(
      "nocturia_progress_161645",
      JSON.stringify({ season: 1, episode: 31, updatedAt: Date.now() }),
    );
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
    const originalSrc = "https://heiwastream.fr/embed/tv/220542/01/31?site=pk_ugCpAa3QbiMFjy7x";
    await waitFor(() => expect(iframe).toHaveAttribute("src", originalSrc));

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: (iframe as HTMLIFrameElement).contentWindow,
          data: { event: "episode", season: 1, episode: 32 },
        }),
      );
    });

    await waitFor(() => {
      expect(window.localStorage.getItem("nocturia_progress_161645")).toContain('"episode":32');
      expect(screen.getByText("En cours : Saison 1 · Épisode 32")).toBeInTheDocument();
    });
    expect(iframe).toHaveAttribute("src", originalSrc);
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(addToHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        animeId: 161645,
        season: 1,
        episode: 32,
      }),
    );

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: (iframe as HTMLIFrameElement).contentWindow,
          data: { type: "timeupdate", currentTime: 88, duration: 1440 },
        }),
      );
    });
    await waitFor(() => {
      expect(window.localStorage.getItem("nocturia_progress_161645")).toContain(
        '"progressSeconds":88',
      );
      expect(window.localStorage.getItem("nocturia_progress_161645")).toContain(
        '"durationSeconds":1440',
      );
    });
    expect(iframe).toHaveAttribute("src", originalSrc);
  });

  it("prefers the loaded watch history over local progress", async () => {
    window.localStorage.setItem(
      "nocturia_progress_161645",
      JSON.stringify({ season: 1, episode: 31, updatedAt: Date.now() }),
    );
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

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AnimePlayer {...props} historyProgress={{ season: 2, episode: 4 }} />
      </QueryClientProvider>,
    );
    expect(await screen.findByTitle("The Apothecary Diaries")).toHaveAttribute(
      "src",
      "https://heiwastream.fr/embed/tv/220542/02/04?site=pk_ugCpAa3QbiMFjy7x",
    );
  });

  it("hides and restores the player toolbar tools when clicking the Masquer toggle without setState-in-render warnings", async () => {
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

    const { fireEvent } = await import("@testing-library/react");
    const { ThemeProvider } = await import("@/lib/theme");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      render(
        <ThemeProvider>
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <AnimePlayer {...props} />
          </QueryClientProvider>
        </ThemeProvider>,
      );
      await screen.findByTitle("The Apothecary Diaries");

      expect(screen.getByText("Éclairage")).toBeInTheDocument();
      expect(screen.getByText("Studio")).toBeInTheDocument();

      const hideBtn = screen.getByRole("button", { name: "Masquer les outils du lecteur" });
      fireEvent.click(hideBtn);

      expect(screen.queryByText("Éclairage")).not.toBeInTheDocument();
      expect(screen.queryByText("Studio")).not.toBeInTheDocument();

      const showBtn = screen.getByRole("button", { name: "Afficher les outils du lecteur" });
      fireEvent.click(showBtn);

      expect(screen.getByText("Éclairage")).toBeInTheDocument();
      expect(screen.getByText("Studio")).toBeInTheDocument();

      const reactSetStateError = errorSpy.mock.calls.some((args) =>
        args.some((arg) => typeof arg === "string" && arg.includes("Cannot update a component")),
      );
      expect(reactSetStateError).toBe(false);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("adapts player max-width to viewport dimensions across Standard and Cinéma modes", async () => {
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

    const { fireEvent } = await import("@testing-library/react");
    renderPlayer();
    await screen.findByTitle("The Apothecary Diaries");

    const shell = screen.getByTestId("anime-player-shell");
    const stage = screen.getByTestId("anime-player-stage");
    expect(shell.getAttribute("data-player-width")).toBe("normal");
    expect(shell.style.maxWidth).toContain("100dvh");
    expect(stage.className).toContain("aspect-video");
    expect(stage.className).not.toContain(" border ");

    const cinemaBtn = screen.getByRole("button", { name: /Cinéma/i });
    fireEvent.click(cinemaBtn);
    expect(shell.getAttribute("data-player-width")).toBe("cinema");
    expect(shell.style.maxWidth).toContain("128rem");
  });
});
