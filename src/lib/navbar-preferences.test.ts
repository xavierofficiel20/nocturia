import { describe, expect, it } from "vitest";
import {
  DEFAULT_NAVBAR_ITEMS,
  MAX_NAVBAR_ITEMS,
  moveNavbarItem,
  normalizeNavbarItems,
  resolveNavbarLinks,
  toggleNavbarItem,
} from "./navbar-preferences";

describe("navbar-preferences", () => {
  it("normalizes unknown, paused, duplicate or empty arrays safely", () => {
    expect(normalizeNavbarItems(null)).toEqual([...DEFAULT_NAVBAR_ITEMS]);
    expect(normalizeNavbarItems([])).toEqual([...DEFAULT_NAVBAR_ITEMS]);
    expect(
      normalizeNavbarItems(["accueil", "invalid", "jeux", "communaute", "accueil", "ma-liste"]),
    ).toEqual(["accueil", "ma-liste"]);
  });

  it("caps normalized navbar items at MAX_NAVBAR_ITEMS", () => {
    const tooMany = ["accueil", "catalogue", "ma-liste", "profil", "parametres", "extra"];
    expect(normalizeNavbarItems(tooMany)).toHaveLength(MAX_NAVBAR_ITEMS);
  });

  it("toggles items while preventing empty navbar and respecting cap", () => {
    const added = toggleNavbarItem(["accueil", "catalogue"], "profil");
    expect(added).toEqual(["accueil", "catalogue", "profil"]);

    const removed = toggleNavbarItem(added, "catalogue");
    expect(removed).toEqual(["accueil", "profil"]);

    expect(toggleNavbarItem(["accueil"], "accueil")).toEqual(["accueil"]);
  });

  it("moves items left and right cleanly without mutating bounds", () => {
    const base = ["accueil", "catalogue", "ma-liste"] as const;
    expect(moveNavbarItem(base, "ma-liste", "left")).toEqual(["accueil", "ma-liste", "catalogue"]);
    expect(moveNavbarItem(base, "accueil", "right")).toEqual(["catalogue", "accueil", "ma-liste"]);
    expect(moveNavbarItem(base, "accueil", "left")).toEqual(["accueil", "catalogue", "ma-liste"]);
    expect(moveNavbarItem(base, "ma-liste", "right")).toEqual(["accueil", "catalogue", "ma-liste"]);
  });

  it("resolves active core links cleanly", () => {
    const links = resolveNavbarLinks(["accueil", "catalogue", "ma-liste"]);
    expect(links.map((l) => l.label)).toEqual(["Accueil", "Catalogue", "Ma Liste"]);
    expect(links[1]?.to).toBe("/catalogue");
  });
});
