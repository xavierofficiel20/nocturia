import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { FOOTER_GEMINI_SECRET_ID, GEMINI_THEME_SECRET_ID, readExtras } from "@/lib/nocturia-extras";
import { Footer } from "./Footer";

const setThemeMock = vi.fn();
const setGeminiGlowMock = vi.fn();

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
    THEMES: [{ id: "violet", label: "Violet", hex: "#8b5cf6" }],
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
      footerStatusNote: "",
    },
  }),
}));

describe("Footer — Nocturia x Gemini reveal & theme unlock", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setThemeMock.mockClear();
    setGeminiGlowMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("révèle Gemini au survol et débloque le thème spécial + glow au clic", () => {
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
    expect(screen.getAllByRole("button", { name: /Thème Gemini/i }).length).toBeGreaterThanOrEqual(
      1,
    );
  });
});
