import { describe, expect, it } from "vitest";
import {
  decodeCollectionShare,
  decodeTierListShare,
  encodeCollectionShare,
  encodeTierListShare,
  safeShareImageUrl,
} from "./nocturia-share";
import { createDefaultTiers } from "./nocturia-tools";

describe("nocturia-share encoding & validation", () => {
  it("roundtrips Tier List payloads and preserves UTF-8 accents", () => {
    const tiers = createDefaultTiers();
    tiers[0]!.items.push({
      id: 21,
      title: "L'Attaque des Titans : Saison Finale",
      coverImage: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21.jpg",
      score: 90,
    });

    const token = encodeTierListShare({
      title: "Mes Chefs-d'œuvre 2026",
      author: "Yūki",
      tiers,
    });
    const decoded = decodeTierListShare(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.title).toBe("Mes Chefs-d'œuvre 2026");
    expect(decoded?.author).toBe("Yūki");
    expect(decoded?.tiers[0]?.items[0]?.title).toBe("L'Attaque des Titans : Saison Finale");
    expect(decoded?.tiers[0]?.items[0]?.coverImage).toContain("https://s4.anilist.co/");
  });

  it("roundtrips Collections and deduplicates invalid or duplicate IDs", () => {
    const token = encodeCollectionShare({
      name: "Classiques Sombre",
      author: "Kuro",
      animeIds: [1, 1535, 1, -5, 0, 999],
      items: [
        {
          id: 1535,
          title: "Death Note",
          coverImage: "https://s4.anilist.co/dn.jpg",
        },
      ],
    });
    const decoded = decodeCollectionShare(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.animeIds).toEqual([1, 1535, 999]);
    expect(decoded?.items?.[0]?.title).toBe("Death Note");
  });

  it("rejects malformed, oversized, or unsafe URL tokens", () => {
    expect(decodeTierListShare("")).toBeNull();
    expect(decodeTierListShare("not!valid!base64")).toBeNull();
    expect(decodeTierListShare("A".repeat(9000))).toBeNull();
    expect(decodeCollectionShare("not-json-payload")).toBeNull();

    expect(safeShareImageUrl("javascript:alert(1)")).toBe("");
    expect(safeShareImageUrl("data:image/png;base64,abc")).toBe("");
    expect(safeShareImageUrl("https://cdn.example.com/poster.jpg")).toBe(
      "https://cdn.example.com/poster.jpg",
    );
  });
});
