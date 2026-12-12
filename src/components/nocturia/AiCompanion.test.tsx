import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { AiCompanion } from "./AiCompanion";

const mockNavigate = vi.fn();
const mockFetchProactive = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    onClick,
  }: {
    children: ReactNode;
    className?: string;
    onClick?: () => void;
  }) => (
    <a href="#mock-link" className={className} onClick={onClick}>
      {children}
    </a>
  ),
  useNavigate: () => mockNavigate,
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: "1", globalName: "Sora", discordUsername: "sora" },
    loading: false,
    isAuthenticated: false,
  }),
}));

vi.mock("@/lib/profiles", () => ({
  useProfile: () => ({
    activeProfile: { id: "p1", name: "Sora" },
    watchList: [],
    watchHistory: [],
    isCloudReady: true,
  }),
}));

vi.mock("@/lib/theme", () => ({
  useThemePreferences: () => ({
    preferences: { defaultLanguage: "VOSTFR", theme: "violet" },
  }),
}));

vi.mock("@/lib/nocturia-extras", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/nocturia-extras")>();
  return {
    ...actual,
    useNocturiaExtras: () => ({
      compareItems: [],
    }),
  };
});

vi.mock("@/lib/ai-client", () => ({
  fetchProactiveMessage: (...args: unknown[]) => mockFetchProactive(...args),
}));

describe("AiCompanion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    window.localStorage.clear();
    mockNavigate.mockReset();
    mockFetchProactive.mockReset();
    mockFetchProactive.mockResolvedValue({
      id: "comeback-154587-1",
      kind: "comeback",
      headline: "Ça faisait longtemps qu'on ne t'avait pas vu",
      message: "Sora, content de te revoir après 4 jours ! Frieren pourrait bien te plaire.",
      anime: {
        id: 154587,
        title: "Frieren: Beyond Journey's End",
        coverImage: "https://example.com/frieren.jpg",
        averageScore: 91,
        genres: ["Adventure", "Drama", "Fantasy"],
        seasonYear: 2023,
        episodes: 28,
      },
      ctaLabel: "Voir la fiche",
      ctaTo: "/anime/154587",
      followUpPrompt: "Pourquoi me recommandes-tu Frieren ?",
      source: "local",
      generatedAt: "2026-12-12T10:00:00.000Z",
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("apparaît sur l'accueil après le délai et permet de fermer ou d'ouvrir le chat IA", async () => {
    render(<AiCompanion pathname="/" />);

    await act(async () => {
      vi.advanceTimersByTime(3300);
      await Promise.resolve();
    });

    expect(mockFetchProactive).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Ça faisait longtemps qu'on ne t'avait pas vu/i)).toBeInTheDocument();
    expect(screen.getByText(/Frieren: Beyond Journey's End/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /En parler/i }));
    expect(window.sessionStorage.getItem("nocturia.ai.starter_prompt")).toBe(
      "Pourquoi me recommandes-tu Frieren ?",
    );
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/ia" });
  });

  it("ne s'affiche pas sur les fiches d'animé ni sur /ia", async () => {
    const { rerender } = render(<AiCompanion pathname="/anime/16498" />);

    await act(async () => {
      vi.advanceTimersByTime(4000);
      await Promise.resolve();
    });

    expect(mockFetchProactive).not.toHaveBeenCalled();

    rerender(<AiCompanion pathname="/ia" />);
    await act(async () => {
      vi.advanceTimersByTime(4000);
      await Promise.resolve();
    });

    expect(mockFetchProactive).not.toHaveBeenCalled();
  });

  it("enregistre la fermeture dans sessionStorage", async () => {
    render(<AiCompanion pathname="/" />);

    await act(async () => {
      vi.advanceTimersByTime(3300);
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole("button", { name: /Fermer la suggestion IA/i }));
    expect(window.sessionStorage.getItem("nocturia.ai.companion_dismissed")).toBe("1");
  });
});
