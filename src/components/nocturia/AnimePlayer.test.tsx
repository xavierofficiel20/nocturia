import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

describe("AnimePlayer HeiwaStream", () => {
  beforeEach(() => {
    findHeiwaAnimeFromAniList.mockReset();
    addToHistory.mockReset().mockResolvedValue(true);
    window.localStorage.clear();
  });

  it("renders a compliant non-sandboxed official HeiwaStream iframe with non-padded URL and ambient colors=1", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
    });

    const { container } = renderPlayer();

    const iframe = await screen.findByTitle("The Apothecary Diaries");
    await waitFor(() => {
      expect(iframe).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x&colors=1",
      );
    });
    expect(iframe).toHaveAttribute("allow", "autoplay; fullscreen; picture-in-picture");
    expect(iframe).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    // Per /docs/api-regles: no blocking sandbox attribute by default
    expect(iframe).not.toHaveAttribute("sandbox");
    expect(iframe).toHaveClass("block", "h-full", "w-full", "border-0");
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(screen.getByText("En cours : Saison 1 · Épisode 1")).toBeInTheDocument();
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
      "https://heiwastream.fr/embed/movie/12345?site=pk_ugCpAa3QbiMFjy7x&colors=1",
    );
  });

  it("opens the saved episode, keeps iframe src stable on official postMessage events, and resumes on first play", async () => {
    window.localStorage.setItem(
      "nocturia_progress_161645",
      JSON.stringify({ season: 1, episode: 12, progressSeconds: 145, updatedAt: Date.now() }),
    );
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
      seasons: [{ season: 1, episodeCount: 24, name: "Saison 1" }],
    });

    const { container } = renderPlayer();
    const iframe = (await screen.findByTitle("The Apothecary Diaries")) as HTMLIFrameElement;
    const originalSrc =
      "https://heiwastream.fr/embed/tv/220542/1/12?site=pk_ugCpAa3QbiMFjy7x&colors=1";
    await waitFor(() => expect(iframe).toHaveAttribute("src", originalSrc));

    const postMessageSpy = vi.fn();
    Object.defineProperty(iframe, "contentWindow", {
      configurable: true,
      value: { postMessage: postMessageSpy },
    });

    // 1. Official ready + play -> sends { heiwa: "seek", position: 145 } once
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: iframe.contentWindow,
          data: { heiwa: "ready", type: "tv", season: 1, episode: 12 },
        }),
      );
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: iframe.contentWindow,
          data: { heiwa: "play", position: 0 },
        }),
      );
    });

    expect(postMessageSpy).toHaveBeenCalledWith(
      { heiwa: "seek", position: 145 },
      "https://heiwastream.fr",
    );

    // 2. Clicking episode 14 after `ready` sends postMessage without reloading iframe
    fireEvent.click(screen.getByRole("button", { name: "Saison 1 Épisode 14" }));
    expect(postMessageSpy).toHaveBeenCalledWith(
      { heiwa: "episode", season: 1, episode: 14 },
      "https://heiwastream.fr",
    );
    expect(iframe).toHaveAttribute("src", originalSrc);
    expect(screen.getByText("En cours : Saison 1 · Épisode 14")).toBeInTheDocument();

    // 3. Official `episode` & `time` events update state & storage cleanly
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: iframe.contentWindow,
          data: { heiwa: "episode", season: 1, episode: 15 },
        }),
      );
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: iframe.contentWindow,
          data: { heiwa: "time", position: 88, duration: 1440 },
        }),
      );
    });

    await waitFor(() => {
      expect(window.localStorage.getItem("nocturia_progress_161645")).toContain('"episode":15');
      expect(window.localStorage.getItem("nocturia_progress_161645")).toContain(
        '"progressSeconds":88',
      );
      expect(window.localStorage.getItem("nocturia_ep_pos_220542_1_15")).toBe("88");
      expect(screen.getByText("En cours : Saison 1 · Épisode 15")).toBeInTheDocument();
    });
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
  });

  it("applies live 4-edge Mode Ambiant colors received from HeiwaStream postMessage", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
    });

    renderPlayer();
    const iframe = (await screen.findByTitle("The Apothecary Diaries")) as HTMLIFrameElement;
    const stage = screen.getByTestId("anime-player-stage");
    const backdrop = screen.getByTestId("cinema-ambient-backdrop");
    expect(backdrop.getAttribute("data-ambient-live")).toBe("false");

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: iframe.contentWindow,
          data: {
            heiwa: "colors",
            available: true,
            average: "rgb(20, 40, 80)",
            top: "rgb(10, 20, 30)",
            right: "rgb(40, 50, 60)",
            bottom: "rgb(70, 80, 90)",
            left: "rgb(100, 110, 120)",
          },
        }),
      );
    });

    await waitFor(() => {
      expect(stage.style.boxShadow).toContain("rgb(10, 20, 30)");
      expect(stage.style.boxShadow).toContain("rgb(100, 110, 120)");
      expect(backdrop.getAttribute("data-ambient-live")).toBe("true");
      expect(backdrop.style.getPropertyValue("--amb-top")).toBe("rgb(10, 20, 30)");
      expect(backdrop.style.getPropertyValue("--amb-avg")).toBe("rgb(20, 40, 80)");
    });
  });

  it("self-heals an estimated Season 2 episode error to cumulative Season 1 episode 25", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 95479,
        type: "tv",
        title: "Jujutsu Kaisen",
        embedUrl: "https://heiwastream.fr/embed/tv/95479/2/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 2,
      initialEpisode: 1,
      seasonsSource: "estimated",
      seasons: [
        { season: 1, episodeCount: 24, name: "Saison 1" },
        { season: 2, episodeCount: 23, name: "Saison 2" },
      ],
    });

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AnimePlayer {...props} animeId={145064} targetSeason={2} />
      </QueryClientProvider>,
    );

    const iframe = (await screen.findByTitle("The Apothecary Diaries")) as HTMLIFrameElement;
    await waitFor(() => {
      expect(iframe).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/95479/2/1?site=pk_ugCpAa3QbiMFjy7x&colors=1",
      );
    });

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: iframe.contentWindow,
          data: { heiwa: "error", message: "Cet épisode n'existe pas (ou plus)." },
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTitle("The Apothecary Diaries")).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/95479/1/25?site=pk_ugCpAa3QbiMFjy7x&colors=1",
      );
    });
    expect(screen.getByText("En cours : Saison 1 · Épisode 25")).toBeInTheDocument();
  });

  it("prefers the loaded watch history over local progress when valid for the resolved seasons", async () => {
    window.localStorage.setItem(
      "nocturia_progress_161645",
      JSON.stringify({ season: 1, episode: 20, updatedAt: Date.now() }),
    );
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
      seasons: [
        { season: 1, episodeCount: 24, name: "Saison 1" },
        { season: 2, episodeCount: 24, name: "Saison 2" },
      ],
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
      "https://heiwastream.fr/embed/tv/220542/2/4?site=pk_ugCpAa3QbiMFjy7x&colors=1",
    );
  });

  it("discards stale invalid saved Season 2 progress when TMDB groups all episodes in Season 1", async () => {
    window.localStorage.setItem(
      "nocturia_progress_145064",
      JSON.stringify({ season: 2, episode: 1, updatedAt: Date.now() }),
    );
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 95479,
        type: "tv",
        title: "Jujutsu Kaisen",
        embedUrl: "https://heiwastream.fr/embed/tv/95479/1/25?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
      initialEpisode: 25,
      seasons: [{ season: 1, episodeCount: 59, name: "JUJUTSU KAISEN" }],
    });

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AnimePlayer {...props} animeId={145064} targetSeason={2} />
      </QueryClientProvider>,
    );

    expect(await screen.findByTitle("The Apothecary Diaries")).toHaveAttribute(
      "src",
      "https://heiwastream.fr/embed/tv/95479/1/25?site=pk_ugCpAa3QbiMFjy7x&colors=1",
    );
    expect(screen.getByText("En cours : Saison 1 · Épisode 25")).toBeInTheDocument();
  });

  it("hides and restores the player toolbar tools when clicking the Masquer toggle without setState-in-render warnings", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
    });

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

  it("toggles player layout cleanly between normal side-by-side and cinema wide mode", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 220542,
        type: "tv",
        title: "The Apothecary Diaries",
        embedUrl: "https://heiwastream.fr/embed/tv/220542/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
    });

    renderPlayer();
    await screen.findByTitle("The Apothecary Diaries");

    const shell = screen.getByTestId("anime-player-shell");
    const stage = screen.getByTestId("anime-player-stage");
    const backdrop = screen.getByTestId("cinema-ambient-backdrop");
    expect(shell.getAttribute("data-player-width")).toBe("normal");
    expect(shell.className).toContain("max-w-[1440px]");
    expect(backdrop.className).toContain("lg:grid-cols-[minmax(0,1fr)_360px]");
    expect(stage.className).toContain("aspect-video");

    const cinemaBtn = screen.getByRole("button", { name: /Cinéma/i });
    fireEvent.click(cinemaBtn);
    expect(shell.getAttribute("data-player-width")).toBe("cinema");
    expect(backdrop.className).not.toContain("lg:grid-cols-[minmax(0,1fr)_360px]");
  });

  it("opens split-cour anime at the resolved TMDB season & episode and lets users switch episodes directly", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 1429,
        type: "tv",
        title: "Attack on Titan",
        embedUrl: "https://heiwastream.fr/embed/tv/1429/3/13?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 3,
      initialEpisode: 13,
      seasons: [
        { season: 1, episodeCount: 25, name: "Saison 1" },
        { season: 2, episodeCount: 12, name: "Saison 2" },
        { season: 3, episodeCount: 22, name: "Saison 3" },
      ],
    });

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AnimePlayer {...props} animeId={104578} targetSeason={4} />
      </QueryClientProvider>,
    );

    const iframe = await screen.findByTitle("The Apothecary Diaries");
    await waitFor(() => {
      expect(iframe).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/1429/3/13?site=pk_ugCpAa3QbiMFjy7x&colors=1",
      );
    });
    expect(screen.getByText("En cours : Saison 3 · Épisode 13")).toBeInTheDocument();

    const ep14Btn = screen.getByRole("button", { name: "Saison 3 Épisode 14" });
    fireEvent.click(ep14Btn);

    await waitFor(() => {
      expect(screen.getByTitle("The Apothecary Diaries")).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/1429/3/14?site=pk_ugCpAa3QbiMFjy7x&colors=1",
      );
    });
    expect(screen.getByText("En cours : Saison 3 · Épisode 14")).toBeInTheDocument();
  });

  it("renders rich season cards and episode thumbnails while mapping Display Saison 2 Ep 1 to TMDB 1/29", async () => {
    findHeiwaAnimeFromAniList.mockResolvedValue({
      matched: true,
      anime: {
        tmdb: 209867,
        type: "tv",
        title: "Frieren",
        embedUrl: "https://heiwastream.fr/embed/tv/209867/1/1?site=pk_ugCpAa3QbiMFjy7x",
      },
      initialSeason: 1,
      initialEpisode: 1,
      seasons: [{ season: 1, episodeCount: 38, name: "Saison 1" }],
      displaySeasons: [
        {
          displaySeason: 1,
          name: "Saison 1",
          year: 2023,
          episodeCount: 28,
          thumbnail: "https://images.example/frieren-s1e1.jpg",
          episodes: [
            {
              displayEpisode: 1,
              tmdbSeason: 1,
              tmdbEpisode: 1,
              title: "La fin de l’aventure",
              thumbnail: "https://images.example/frieren-s1e1.jpg",
              runtime: 26,
            },
          ],
        },
        {
          displaySeason: 2,
          name: "Saison 2",
          year: 2026,
          episodeCount: 10,
          thumbnail: "https://images.example/frieren-s2e1.jpg",
          episodes: [
            {
              displayEpisode: 1,
              tmdbSeason: 1,
              tmdbEpisode: 29,
              title: "Et si on y allait ?",
              thumbnail: "https://images.example/frieren-s2e1.jpg",
              runtime: 24,
            },
            {
              displayEpisode: 2,
              tmdbSeason: 1,
              tmdbEpisode: 30,
              title: "Le héros du Sud",
              thumbnail: "https://images.example/frieren-s2e2.jpg",
              runtime: 24,
            },
          ],
        },
      ],
    });

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AnimePlayer {...props} animeId={154587} targetSeason={1} />
      </QueryClientProvider>,
    );

    await screen.findByTitle("The Apothecary Diaries");
    expect(screen.getByText("2023 · 28 ép.")).toBeInTheDocument();
    expect(screen.getByText("2026 · 10 ép.")).toBeInTheDocument();
    expect(screen.getAllByText("La fin de l’aventure").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("26 min").length).toBeGreaterThanOrEqual(1);

    // Switch to Saison 2 visual card -> click Ép. 01 -> maps transparently to TMDB 1/29!
    fireEvent.click(screen.getByRole("button", { name: /Saison 2/i }));
    expect(screen.getByText("Et si on y allait ?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Saison 2 Épisode 1" }));
    await waitFor(() => {
      expect(screen.getByTitle("The Apothecary Diaries")).toHaveAttribute(
        "src",
        "https://heiwastream.fr/embed/tv/209867/1/29?site=pk_ugCpAa3QbiMFjy7x&colors=1",
      );
    });
    expect(screen.getByText("En cours : Saison 2 · Épisode 1")).toBeInTheDocument();

    // Official postMessage { heiwa: "episode", season: 1, episode: 30 } maps back to Saison 2 · Épisode 2
    const activeIframe = screen.getByTitle("The Apothecary Diaries") as HTMLIFrameElement;
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://heiwastream.fr",
          source: activeIframe.contentWindow,
          data: { heiwa: "episode", season: 1, episode: 30 },
        }),
      );
    });
    await waitFor(() => {
      expect(screen.getByText("En cours : Saison 2 · Épisode 2")).toBeInTheDocument();
    });
  });
});
