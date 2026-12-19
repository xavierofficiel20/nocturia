import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { FOOTER_GEMINI_SECRET_ID, GEMINI_THEME_SECRET_ID, readExtras } from "@/lib/nocturia-extras";
import { Footer } from "./Footer";

const setThemeMock = vi.fn();
const setGeminiGlowMock = vi.fn();
let mockFooterStatusNote = "";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: { children?: ReactNode; to?: string }) => (
    <a href={to ?? "/"} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/theme", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/theme")>();
  return {
    ...actual,
    useThemePreferences: () => ({
      preferences: { theme: "violet", geminiGlow: false, showFooterQuotes: false },
      setTheme: setThemeMock,
      setGeminiGlow: setGeminiGlowMock,
    }),
  };
});

vi.mock("@/lib/site-config", () => ({
  useSiteConfig: () => ({
    siteConfig: {
      changelogVersion: "2.0.0",
      footerStatusNote: mockFooterStatusNote,
    },
  }),
}));

describe("Footer — refonte nocturne & thème dynamique", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setThemeMock.mockClear();
    setGeminiGlowMock.mockClear();
    mockFooterStatusNote = "";
  });

  afterEach(() => {
    cleanup();
  });

  it("révèle Gemini au survol et débloque le thème spécial + glow au clic sans sélecteur de couleurs", () => {
    render(<Footer />);

    const triggers = screen.getAllByRole("button", { name: /Nocturia — Propulsé avec Gemini/i });
    expect(triggers.length).toBeGreaterThanOrEqual(1);

    const desktopTrigger = triggers[0]!;
    expect(desktopTrigger.getAttribute("data-revealed")).toBe("false");
    expect(screen.queryByText("Gemini")).toBeNull();
    expect(readExtras().discoveredSecrets).toEqual([]);

    fireEvent.mouseEnter(desktopTrigger);
    expect(desktopTrigger.getAttribute("data-revealed")).toBe("true");
    expect(screen.getAllByText("Gemini").length).toBeGreaterThanOrEqual(1);
    expect(readExtras().discoveredSecrets).toContain(FOOTER_GEMINI_SECRET_ID);
    expect(setThemeMock).not.toHaveBeenCalled();

    fireEvent.mouseLeave(desktopTrigger);
    expect(desktopTrigger.getAttribute("data-revealed")).toBe("false");

    fireEvent.click(desktopTrigger);
    expect(desktopTrigger.getAttribute("data-revealed")).toBe("true");
    expect(readExtras().discoveredSecrets).toContain(GEMINI_THEME_SECRET_ID);
    expect(setThemeMock).toHaveBeenCalledWith("gemini");
    expect(setGeminiGlowMock).toHaveBeenCalledWith(true);

    // Le sélecteur de pastilles de couleurs doit avoir disparu du pied de page
    expect(screen.queryByLabelText("Couleur du thème")).toBeNull();
    expect(screen.queryByRole("button", { name: /Thème Violet/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Thème Gemini/i })).toBeNull();
  });

  it("reste noir sans barre de séparation supérieure et affiche les rubriques", () => {
    render(<Footer />);

    const footer = screen.getByTestId("site-footer");
    expect(footer.className).toContain("bg-background");
    expect(footer.className).not.toContain("border-t");
    expect(screen.queryByTestId("site-footer-backdrop")).toBeNull();
    expect(footer.querySelector("img")).toBeNull();

    expect(screen.getByRole("heading", { name: "Découvrir" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Espace" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Informations" })).toBeDefined();
    expect(screen.queryByRole("link", { name: /Personnaliser l'ambiance/i })).toBeNull();
    expect(screen.queryByText(/Catalogue alimenté par AniList/i)).toBeNull();
    expect(screen.getByRole("link", { name: /Signaler un contenu/i }).getAttribute("href")).toBe(
      "mailto:nocturia.contact.professionel@gmail.com?subject=Signalement%20DMCA%20Nocturia",
    );
    expect(screen.getByText(/Espace communautaire indépendant/i)).toBeDefined();
  });

  it("remplace l'ancienne note par défaut tout en respectant une note admin personnalisée", () => {
    mockFooterStatusNote = "Projet indépendant, gratuit et sans publicité intrusive.";
    const { rerender } = render(<Footer />);
    expect(screen.getByText(/Espace communautaire indépendant/i)).toBeDefined();

    mockFooterStatusNote = "Merci de faire vivre la communauté Nocturia.";
    rerender(<Footer />);
    expect(screen.getByText("Merci de faire vivre la communauté Nocturia.")).toBeDefined();
  });
});
