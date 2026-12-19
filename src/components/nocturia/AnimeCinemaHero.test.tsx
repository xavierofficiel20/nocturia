import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatResumeBadge } from "@/lib/anime-artwork";
import { ThemeProvider } from "@/lib/theme";
import type { MediaDetail } from "@/lib/anilist";
import { AnimeCinemaHero } from "./AnimeCinemaHero";

const sampleMedia: MediaDetail = {
  id: 154587,
  title: {
    english: "Frieren: Beyond Journey's End",
    romaji: "Sousou no Frieren",
    native: "葬送のフリーレン",
    userPreferred: "Frieren: Beyond Journey's End",
  },
  description: "Après dix ans d'aventure, l'elfe Frieren entame un nouveau voyage.",
  coverImage: {
    extraLarge: "https://images.example/frieren-cover.jpg",
    large: "https://images.example/frieren-cover.jpg",
    color: "#3f7d7d",
  },
  bannerImage: "https://images.example/frieren-banner.jpg",
  averageScore: 91,
  episodes: 28,
  duration: 24,
  season: "FALL",
  seasonYear: 2023,
  startDate: { year: 2023 },
  format: "TV",
  status: "FINISHED",
  genres: ["Adventure", "Drama", "Fantasy"],
  synonyms: [],
  popularity: 350000,
  trailer: { id: "tR8YH0G67Rk", site: "youtube" },
  nextAiringEpisode: null,
  studios: { nodes: [{ name: "MADHOUSE" }] },
  characters: { edges: [] },
  recommendations: { nodes: [] },
  relations: { edges: [] },
  streamingEpisodes: [],
  seriesRoot: {
    id: 154587,
    title: { english: "Frieren: Beyond Journey's End", romaji: "Sousou no Frieren", native: null },
    synonyms: [],
    year: 2023,
    targetSeason: 1,
    seasons: [
      { anilistId: 154587, season: 1, episodeCount: 28, name: "Frieren", year: 2023 },
      { anilistId: 182255, season: 2, episodeCount: 10, name: "Frieren Season 2", year: 2026 },
    ],
  },
};

describe("AnimeCinemaHero", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders official Clearlogo, Reprendre S01E01 button, and progress bar", () => {
    const onWatchClick = vi.fn();
    render(
      <ThemeProvider>
        <AnimeCinemaHero
          media={sampleMedia}
          artwork={{
            logoUrl: "https://artworks.thetvdb.com/clearlogo/frieren.png",
            backdropUrl: "https://artworks.thetvdb.com/backgrounds/frieren.jpg",
            tmdbId: 209867,
            imdbId: "tt22248376",
          }}
          seasonCount={2}
          inList={false}
          isFavorite={false}
          shared={false}
          resumeInfo={{ season: 1, episode: 1, progressRatio: 0.35 }}
          onWatchClick={onWatchClick}
          onListToggle={vi.fn()}
          onFavoriteToggle={vi.fn()}
          onShare={vi.fn()}
        />
      </ThemeProvider>,
    );

    const logo = screen.getByTestId("anime-hero-clearlogo");
    expect(logo).toHaveAttribute("src", "https://artworks.thetvdb.com/clearlogo/frieren.png");
    expect(screen.getByText("2 saisons")).toBeInTheDocument();
    expect(screen.getByText("9,1")).toBeInTheDocument();

    const resumeBtn = screen.getByRole("button", { name: /Reprendre S01E01/i });
    fireEvent.click(resumeBtn);
    expect(onWatchClick).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Progression de lecture")).toBeInTheDocument();

    // Share button stays inside the same sm:flex-nowrap row as Watch
    const shareBtn = screen.getByRole("button", { name: /Partager cet animé/i });
    expect(shareBtn.parentElement?.className).toContain("sm:flex-nowrap");
  });

  it("falls back cleanly to display typography when Clearlogo fails to load", () => {
    render(
      <ThemeProvider>
        <AnimeCinemaHero
          media={sampleMedia}
          artwork={{
            logoUrl: "https://images.example/broken-logo.png",
            backdropUrl: null,
            tmdbId: 209867,
            imdbId: null,
          }}
          seasonCount={1}
          inList={false}
          isFavorite={false}
          shared={false}
          onWatchClick={vi.fn()}
          onListToggle={vi.fn()}
          onFavoriteToggle={vi.fn()}
          onShare={vi.fn()}
        />
      </ThemeProvider>,
    );

    const logo = screen.getByTestId("anime-hero-clearlogo");
    fireEvent.error(logo);
    expect(screen.queryByTestId("anime-hero-clearlogo")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Frieren: Beyond Journey's End" }),
    ).toBeInTheDocument();
  });

  it("mounts zero-chrome overscan YouTube trailer with controls=0 and crossfades only when playing", () => {
    render(
      <ThemeProvider>
        <AnimeCinemaHero
          media={sampleMedia}
          artwork={null}
          seasonCount={2}
          inList={false}
          isFavorite={false}
          shared={false}
          onWatchClick={vi.fn()}
          onListToggle={vi.fn()}
          onFavoriteToggle={vi.fn()}
          onShare={vi.fn()}
        />
      </ThemeProvider>,
    );

    // Click Bande-annonce to immediately mount trailer
    fireEvent.click(screen.getByRole("button", { name: /Bande-annonce/i }));

    const wrapper = screen.getByTestId("hero-background-trailer");
    const iframe = wrapper.querySelector("iframe") as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    expect(iframe.getAttribute("src")).toContain("youtube.com/embed/tR8YH0G67Rk");
    expect(iframe.getAttribute("src")).toContain("controls=0");
    expect(iframe.className).toContain("pointer-events-none");
    expect(iframe.className).toContain("scale-[1.36]");
    expect(wrapper.getAttribute("data-trailer-playing")).toBe("false");

    // Crossfades in ONLY when YouTube reports playerState === 1 (playing)
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: iframe.contentWindow,
          data: JSON.stringify({ event: "infoDelivery", info: { playerState: 1 } }),
        }),
      );
    });
    expect(wrapper.getAttribute("data-trailer-playing")).toBe("true");
  });

  it("displays French synopsis unblurred by default when spoilerFree is disabled", () => {
    render(
      <ThemeProvider>
        <AnimeCinemaHero
          media={{
            ...sampleMedia,
            description: "The adventure is over but life goes on for an elf mage.",
          }}
          artwork={{
            logoUrl: null,
            backdropUrl: null,
            tmdbId: 209867,
            imdbId: null,
            synopsisFr: "L’aventure est terminée, mais la vie continue pour l’elfe Frieren.",
          }}
          seasonCount={2}
          inList={false}
          isFavorite={false}
          shared={false}
          onWatchClick={vi.fn()}
          onListToggle={vi.fn()}
          onFavoriteToggle={vi.fn()}
          onShare={vi.fn()}
        />
      </ThemeProvider>,
    );

    const synopsisEl = screen.getByTestId("anime-hero-synopsis");
    expect(synopsisEl).toHaveTextContent(
      "L’aventure est terminée, mais la vie continue pour l’elfe Frieren.",
    );
    expect(synopsisEl).toHaveAttribute("data-blurred", "false");
    expect(screen.queryByRole("button", { name: /Afficher le synopsis/i })).not.toBeInTheDocument();
  });

  it("renders visibly blurred synopsis text with a centered reveal button when spoilerFree is enabled", () => {
    window.localStorage.setItem("nocturia.preferences.v2", JSON.stringify({ spoilerFree: true }));
    render(
      <ThemeProvider>
        <AnimeCinemaHero
          media={sampleMedia}
          artwork={{
            logoUrl: null,
            backdropUrl: null,
            tmdbId: 209867,
            imdbId: null,
            synopsisFr: "Après dix ans d’aventure, l’elfe Frieren entame un nouveau voyage.",
          }}
          seasonCount={2}
          inList={false}
          isFavorite={false}
          shared={false}
          onWatchClick={vi.fn()}
          onListToggle={vi.fn()}
          onFavoriteToggle={vi.fn()}
          onShare={vi.fn()}
        />
      </ThemeProvider>,
    );

    const synopsisEl = screen.getByTestId("anime-hero-synopsis");
    expect(synopsisEl).toHaveTextContent(/Après dix ans d’aventure/);
    expect(synopsisEl).toHaveAttribute("data-blurred", "true");
    expect(synopsisEl.className).toContain("blur-[6px]");

    const revealBtn = screen.getByRole("button", { name: /Afficher le synopsis/i });
    fireEvent.click(revealBtn);

    expect(screen.getByTestId("anime-hero-synopsis")).toHaveAttribute("data-blurred", "false");
    expect(screen.queryByRole("button", { name: /Afficher le synopsis/i })).not.toBeInTheDocument();
  });

  it("formats resume badges as S01E01 / S02E12", () => {
    expect(formatResumeBadge(1, 1)).toBe("S01E01");
    expect(formatResumeBadge(2, 12)).toBe("S02E12");
  });
});
