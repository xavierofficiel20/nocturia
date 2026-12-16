import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Le menu « Mon espace » dépend du routeur, de la session et des profils : on les
// remplace par des doublures pour vérifier uniquement le contenu du menu.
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
  it("s'ouvre au clic et propose l'assistant à côté de Ma Liste", () => {
    render(<Navbar />);

    const trigger = screen.getByRole("button", { name: /Menu du profil/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("link", { name: /Assistant/i })).toBeNull();

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Mon espace")).toBeInTheDocument();

    const assistant = screen.getByRole("link", { name: /Assistant/i });
    expect(assistant.getAttribute("href")).toBe("/ia");

    // L'ordre demandé : Ma Liste puis Paramètres, l'Assistant figurant dans la section suivante, dans le menu seul
    // (la barre de navigation contient aussi un lien « Paramètres »).
    const panel = screen.getByText("Mon espace").closest("div");
    expect(panel).not.toBeNull();
    const labels = within(panel as HTMLElement)
      .getAllByRole("link")
      .map((node) => node.textContent?.trim())
      .filter((label): label is string => Boolean(label));
    const listIndex = labels.findIndex((label) => label.includes("Ma Liste"));
    const assistantIndex = labels.findIndex((label) => label.includes("Assistant"));
    const settingsIndex = labels.findIndex((label) => label === "Paramètres");

    expect(listIndex).toBeGreaterThanOrEqual(0);
    expect(assistantIndex).toBeGreaterThan(listIndex);
    expect(settingsIndex).toBeGreaterThan(listIndex);
  });
});
