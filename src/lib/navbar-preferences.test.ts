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
  it("normalizes unknown, duplicate or empty arrays safely", () => {
    expect(normalizeNavbarItems(null)).toEqual([...DEFAULT_NAVBAR_ITEMS]);
    expect(normalizeNavbarItems([])).toEqual([...DEFAULT_NAVBAR_ITEMS]);
    expect(normalizeNavbarItems(["accueil", "invalid", "accueil", "assistant"])).toEqual([
      "accueil",
      "assistant",
    ]);
  });

  it("caps normalized navbar items at MAX_NAVBAR_ITEMS", () => {
    const tooMany = [
      "accueil",
      "catalogue",
      "saison",
      "populaires",
      "jeux",
      "outils",
      "communaute",
      "assistant",
      "ma-liste",
      "profil",
      "parametres",
    ];
    expect(normalizeNavbarItems(tooMany)).toHaveLength(MAX_NAVBAR_ITEMS);
  });

  it("toggles items while preventing empty navbar and respecting cap", () => {
    const added = toggleNavbarItem(["accueil", "catalogue"], "assistant");
    expect(added).toEqual(["accueil", "catalogue", "assistant"]);

    const removed = toggleNavbarItem(added, "catalogue");
    expect(removed).toEqual(["accueil", "assistant"]);

    // Cannot remove the last remaining item
    expect(toggleNavbarItem(["accueil"], "accueil")).toEqual(["accueil"]);
  });

  it("moves items left and right cleanly without mutating bounds", () => {
    const base = ["accueil", "catalogue", "saison"] as const;
    expect(moveNavbarItem(base, "saison", "left")).toEqual(["accueil", "saison", "catalogue"]);
    expect(moveNavbarItem(base, "accueil", "right")).toEqual(["catalogue", "accueil", "saison"]);
    expect(moveNavbarItem(base, "accueil", "left")).toEqual(["accueil", "catalogue", "saison"]);
    expect(moveNavbarItem(base, "saison", "right")).toEqual(["accueil", "catalogue", "saison"]);
  });

  it("resolves links including direct Atelier tab shortcuts", () => {
    const links = resolveNavbarLinks(["accueil", "jukebox", "assistant"]);
    expect(links.map((l) => l.label)).toEqual(["Accueil", "Musiques", "Assistant"]);
    expect(links[1]?.to).toBe("/outils");
    expect("tab" in links[1]! ? links[1].tab : undefined).toBe("jukebox");
  });
});
