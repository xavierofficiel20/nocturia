import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    activeProps: _activeProps,
    activeOptions: _activeOptions,
    ...rest
  }: {
    to: string;
    children: React.ReactNode;
    activeProps?: unknown;
    activeOptions?: unknown;
    [key: string]: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: "/" } }),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: null, signOut: vi.fn() }),
}));

vi.mock("@/lib/profiles", () => ({
  useProfile: () => ({ activeProfile: null }),
}));

vi.mock("@/components/nocturia/SearchModal", () => ({
  SearchModal: () => null,
}));

import { Navbar } from "./Navbar";

describe("Menu « Mon espace »", () => {
  it("s'ouvre au clic et propose uniquement les liens actifs essentiels", () => {
    render(<Navbar />);

    const trigger = screen.getByRole("button", { name: /Menu du profil/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Mon espace")).toBeInTheDocument();

    const panel = screen.getByText("Mon espace").closest("div");
    expect(panel).not.toBeNull();
    const labels = within(panel as HTMLElement)
      .getAllByRole("link")
      .map((node) => node.textContent?.trim())
      .filter((label): label is string => Boolean(label));

    expect(labels).toContain("Mon Profil");
    expect(labels).toContain("Ma Liste");
    expect(labels).toContain("Paramètres");
    expect(labels.some((l) => /Assistant|Jeux|Atelier|Communauté/i.test(l))).toBe(false);
  });

  it("intègre le logo Nocturia dans la hotbar arrondie centrée avec effet verre dépoli, sans inclure la recherche ni le profil", () => {
    render(<Navbar />);

    const dock = screen.getByTestId("navbar-center-dock");
    expect(dock.className).toContain("rounded-full");
    expect(dock.className).toContain("backdrop-blur-md");
    expect(dock.className).toContain("bg-white/[0.08]");

    const brandLink = screen.getByRole("link", { name: /Nocturia, accueil/i });
    expect(dock.contains(brandLink)).toBe(true);
    expect(brandLink.firstElementChild?.className).toContain("font-logo");

    const dockLabels = within(dock)
      .getAllByRole("link")
      .map((link) => link.textContent?.trim());
    expect(dockLabels).toEqual(["Nocturia", "Accueil", "Catalogue", "Ma Liste"]);

    const searchBtn = screen.getByTestId("navbar-search-trigger");
    const profileBtn = screen.getByRole("button", { name: /Menu du profil/i });
    expect(searchBtn.className).toContain("rounded-full");
    expect(searchBtn.className).toContain("bg-white/[0.08]");
    expect(profileBtn.className).toContain("rounded-full");
    expect(profileBtn.className).toContain("bg-white/[0.08]");
    expect(dock.contains(searchBtn)).toBe(false);
    expect(dock.contains(profileBtn)).toBe(false);
  });

  it("garde l'en-tête transparent et les boutons en verre dépoli d'origine lors du défilement", () => {
    Object.defineProperty(window, "scrollY", { value: 400, writable: true, configurable: true });
    render(<Navbar />);
    fireEvent.scroll(window);

    const header = screen.getByTestId("site-navbar-header");
    expect(header.className).toContain("bg-transparent");
    expect(header.className).toContain("pointer-events-none");
    expect(header.className).not.toContain("bg-[#0a0c14]");
    expect(header.className).not.toContain("border-b");

    const dock = screen.getByTestId("navbar-center-dock");
    const searchBtn = screen.getByTestId("navbar-search-trigger");
    const profileBtn = screen.getByRole("button", { name: /Menu du profil/i });
    for (const el of [dock, searchBtn, profileBtn]) {
      expect(el.className).toContain("bg-white/[0.08]");
      expect(el.className).toContain("border-white/18");
      expect(el.className).not.toContain("bg-[#0d1018]");
    }
  });
});
