import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/lib/theme";
import type { Media } from "@/lib/anilist";
import { Hero } from "./Hero";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    ...rest
  }: {
    to?: string;
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={typeof to === "string" ? to : "#"} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/heiwa.server.fn", () => ({
  fetchAnimeArtworkFromAniList: vi.fn().mockResolvedValue({
    logoUrl: null,
    backdropUrl: null,
    episodeStillUrl: null,
    tmdbId: null,
    imdbId: null,
    synopsisFr: null,
  }),
}));

vi.mock("@/lib/profiles", () => ({
  useProfile: () => ({
    activeProfileId: null,
    watchList: [],
    addToWatchList: vi.fn(),
    removeFromWatchList: vi.fn(),
    updateWatchEntry: vi.fn(),
  }),
}));

function makeMedia(id: number, english: string, trailerId: string): Media {
  return {
    id,
    title: { english, romaji: english, native: null, userPreferred: english },
    coverImage: {
      extraLarge: `https://images.example/${id}-cover.jpg`,
      large: `https://images.example/${id}-cover.jpg`,
      color: "#4455aa",
    },
    bannerImage: `https://images.example/${id}-banner.jpg`,
    averageScore: 86,
    episodes: 24,
    duration: 24,
    season: "FALL",
    seasonYear: 2025,
    startDate: { year: 2025 },
    format: "TV",
    status: "FINISHED",
    genres: ["Action", "Drama"],
    popularity: 120000,
    trailer: { id: trailerId, site: "youtube" },
    nextAiringEpisode: null,
    studios: { nodes: [{ name: "MAPPA" }] },
    streamingEpisodes: [
      {
        title: "Episode 1",
        thumbnail: `https://images.example/${id}-ep1.jpg`,
      },
    ],
    description: `${english} synopsis text.`,
  };
}

const SLIDES: Media[] = [
  makeMedia(101, "Alpha Chronicle", "aaa111"),
  makeMedia(202, "Beta Odyssey", "bbb222"),
  makeMedia(303, "Gamma Eclipse", "ccc333"),
];

function renderHero(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("Hero", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders title, metadata, synopsis, and episode still immediately without hidden initial opacity", () => {
    renderHero(<Hero items={SLIDES} />);

    const heading = screen.getByRole("heading", { level: 1, name: "Alpha Chronicle" });
    expect(heading).toBeInTheDocument();
    expect(screen.getByTestId("home-hero-synopsis")).toHaveTextContent(
      "Alpha Chronicle synopsis text.",
    );

    const imgs = document.querySelectorAll("img");
    const heroBg = Array.from(imgs).find((img) => img.getAttribute("src")?.includes("101-ep1.jpg"));
    expect(heroBg).toBeTruthy();
    expect(heroBg?.className).toContain("opacity-100");
  });

  it("switches slides immediately via thumbnails and next/previous buttons", () => {
    renderHero(<Hero items={SLIDES} />);

    fireEvent.click(screen.getByTestId("home-hero-thumb-1"));
    expect(screen.getByRole("heading", { level: 1, name: "Beta Odyssey" })).toBeInTheDocument();
    expect(screen.getByTestId("home-hero-thumb-1")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Animé suivant" }));
    expect(screen.getByRole("heading", { level: 1, name: "Gamma Eclipse" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Animé précédent" }));
    expect(screen.getByRole("heading", { level: 1, name: "Beta Odyssey" })).toBeInTheDocument();
  });

  it("mounts background trailer after 5s, reveals on playing, and advances strictly when ended", () => {
    renderHero(<Hero items={SLIDES} />);

    expect(screen.queryByTestId("home-hero-background-trailer")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });

    const trailerWrapper = screen.getByTestId("home-hero-background-trailer");
    const iframe = trailerWrapper.querySelector("iframe") as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    expect(iframe.getAttribute("src")).toContain("youtube.com/embed/aaa111");
    expect(iframe.getAttribute("src")).toContain("controls=0");
    expect(trailerWrapper).toHaveAttribute("data-trailer-playing", "false");

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: iframe.contentWindow,
          data: JSON.stringify({ event: "infoDelivery", info: { playerState: 1 } }),
        }),
      );
    });

    expect(trailerWrapper).toHaveAttribute("data-trailer-playing", "true");

    // Stays on slide 1 while trailer is still playing
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.getByRole("heading", { level: 1, name: "Alpha Chronicle" })).toBeInTheDocument();

    // Advances immediately once trailer finishes
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: iframe.contentWindow,
          data: JSON.stringify({ event: "onStateChange", info: 0 }),
        }),
      );
    });
    expect(screen.getByRole("heading", { level: 1, name: "Beta Odyssey" })).toBeInTheDocument();
  });

  it("recovers quickly from YouTube auth block and opens fallback modal on Bande-annonce click", () => {
    renderHero(<Hero items={SLIDES} />);

    fireEvent.click(screen.getByRole("button", { name: /Bande-annonce/i }));
    const wrapper = screen.getByTestId("home-hero-background-trailer");
    const iframe = wrapper.querySelector("iframe") as HTMLIFrameElement;

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: iframe.contentWindow,
          data: JSON.stringify({
            event: "infoDelivery",
            info: { playerState: -1, videoData: { errorCode: "auth" } },
          }),
        }),
      );
    });

    act(() => {
      vi.advanceTimersByTime(1_300);
    });

    // Opens Cinema modal with interactive controls + external YouTube fallback link
    expect(
      screen.getByRole("dialog", { name: /Bande-annonce — Alpha Chronicle/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ouvrir sur YouTube/i })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=aaa111",
    );
  });
});
