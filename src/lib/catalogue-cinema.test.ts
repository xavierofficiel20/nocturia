import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalogueHeroCopy,
  buildCatalogueMetaSegments,
  pickCatalogueSpotlight,
} from "./catalogue-cinema";
import type { Media } from "./anilist";

function makeMedia(overrides: Partial<Media> & { id: number }): Media {
  return {
    title: {
      romaji: `Anime ${overrides.id}`,
      english: `Anime ${overrides.id}`,
      native: null,
      userPreferred: `Anime ${overrides.id}`,
    },
    coverImage: { extraLarge: null, large: null, color: null },
    bannerImage: null,
    format: "TV",
    status: "FINISHED",
    episodes: 12,
    duration: 24,
    season: "SPRING",
    seasonYear: 2025,
    averageScore: 84,
    popularity: 10000,
    genres: ["Action"],
    description: "Synopsis",
    studios: { nodes: [{ name: "MAPPA" }] },
    trailer: null,
    nextAiringEpisode: null,
    ...overrides,
  };
}

test("pickCatalogueSpotlight prefers entries with bannerImage and cover color", () => {
  const noBanner = makeMedia({
    id: 1,
    coverImage: { extraLarge: "https://img/1.jpg", large: null, color: "#7c3aed" },
  });
  const bannerNoColor = makeMedia({
    id: 2,
    bannerImage: "https://img/2-banner.jpg",
  });
  const bannerWithColor = makeMedia({
    id: 3,
    bannerImage: "https://img/3-banner.jpg",
    coverImage: { extraLarge: "https://img/3.jpg", large: null, color: "#a855f7" },
  });

  assert.equal(pickCatalogueSpotlight([noBanner, bannerNoColor, bannerWithColor])?.id, 3);
  assert.equal(pickCatalogueSpotlight([noBanner, bannerNoColor])?.id, 2);
  assert.equal(pickCatalogueSpotlight([noBanner])?.id, 1);
  assert.equal(pickCatalogueSpotlight([]), null);
});

test("buildCatalogueHeroCopy adapts cleanly to search, format, genre, year, and sort", () => {
  assert.equal(buildCatalogueHeroCopy({ q: "Frieren" }).title, "« Frieren »");
  assert.equal(buildCatalogueHeroCopy({ format: "MOVIE" }).title, "Films d'animation");
  assert.equal(buildCatalogueHeroCopy({ genre: "Action" }).title, "Action");
  assert.equal(buildCatalogueHeroCopy({ year: 2026 }).title, "Sorties 2026");
  assert.equal(buildCatalogueHeroCopy({ sort: "SCORE_DESC" }).title, "Mieux notés");
  assert.equal(buildCatalogueHeroCopy({ sort: "TRENDING_DESC" }).title, "Tendances du moment");
  assert.equal(buildCatalogueHeroCopy({}).title, "Catalogue");
});

test("buildCatalogueMetaSegments returns concise unboxed segments", () => {
  assert.deepEqual(buildCatalogueMetaSegments({ shownCount: 0, page: 1, loading: true }), [
    "Chargement du catalogue…",
  ]);
  const segments = buildCatalogueMetaSegments({
    shownCount: 24,
    totalCount: 5000,
    page: 2,
    lastPage: 200,
    sortLabel: "Tendances",
  });
  assert.equal(segments[0], "24 titres affichés");
  assert.equal(segments[2], "Page 2 / 200");
  assert.equal(segments[3], "Tendances");
});
