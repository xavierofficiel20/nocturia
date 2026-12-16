import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { unlockGeminiThemeSecret } from "@/lib/nocturia-extras";
import { normalizePreferences, ThemeProvider, useThemePreferences } from "@/lib/theme";
import { TVProvider } from "@/lib/tv-context";
import { DesktopSettings } from "./DesktopSettings";
import { GeminiSiteGlow } from "./GeminiThemeVisuals";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: { children?: ReactNode; to?: string }) => (
    <a href={to ?? "/"} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

function TestHarness() {
  const { preferences } = useThemePreferences();
  return (
    <>
      <div data-testid="prefs-theme">{preferences.theme}</div>
      <div data-testid="prefs-glow">{String(preferences.geminiGlow)}</div>
      <GeminiSiteGlow />
      <DesktopSettings />
    </>
  );
}

function renderWithProviders() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <TVProvider>
          <TestHarness />
        </TVProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("Gemini Special Theme, Site Glow & Settings Unlock", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("normalizes theme='gemini' and geminiGlow boolean", () => {
    const normalized = normalizePreferences({ theme: "gemini", geminiGlow: true });
    expect(normalized.theme).toBe("gemini");
    expect(normalized.geminiGlow).toBe(true);
  });

  it("garde la section Gemini masquée (???) puis la débloque dans les Paramètres et active le glow", () => {
    renderWithProviders();

    expect(screen.getByText(/Thème & Effet Glow Secrets/i)).toBeTruthy();
    expect(screen.queryByTestId("gemini-site-glow")).toBeNull();
    expect(screen.queryByRole("switch", { name: /Effet Glow autour du site/i })).toBeNull();

    act(() => {
      unlockGeminiThemeSecret();
    });

    expect(screen.getByText(/Thème Spécial Gemini/i)).toBeTruthy();
    const themeBtn = screen.getByRole("button", { name: /Activer le thème Gemini/i });
    fireEvent.click(themeBtn);
    expect(screen.getByTestId("prefs-theme").textContent).toBe("gemini");
    expect(document.documentElement.getAttribute("data-theme")).toBe("gemini");

    const glowSwitch = screen.getByRole("switch", { name: /Effet Glow autour du site/i });
    fireEvent.click(glowSwitch);
    expect(screen.getByTestId("prefs-glow").textContent).toBe("true");
    expect(document.documentElement.getAttribute("data-gemini-glow")).toBe("true");
    expect(screen.getByTestId("gemini-site-glow")).toBeTruthy();
  });
});
