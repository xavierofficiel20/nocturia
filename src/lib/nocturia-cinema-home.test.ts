import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Media } from "./anilist";
import { buildCinemaHomeSections } from "./nocturia-cinema-home";

function makeMedia(
  id: number,
  opts?: { format?: string; banner?: boolean; score?: number },
): Media {
  const slug = `Chronicle-${id}x`;
  return {
    id,
    title: {
      romaji: slug,
      english: slug,
      native: null,
      userPreferred: slug,
    },
    coverImage: { extraLarge: `https://img/${id}.jpg`, large: null, color: null },
    bannerImage: opts?.banner === false ? null : `https://img/${id}-banner.jpg`,
    format: opts?.format ?? "TV",
    status: "RELEASING",
    episodes: 12,
    duration: 24,
    season: "SPRING",
    seasonYear: 2026,
    averageScore: opts?.score ?? 82,
    popularity: 10000 - id,
    genres: ["Action"],
    description: "Synopsis",
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
    isAdult: false,
  };
}

describe("buildCinemaHomeSections", () => {
  it("never duplicates anime IDs across Hero, Spotlight, Trending, Airing, Movies, and Classics", () => {
    const trending = Array.from({ length: 14 }, (_, i) => makeMedia(100 + i));
    const season = Array.from({ length: 14 }, (_, i) => makeMedia(200 + i));
    const top = [
      ...Array.from({ length: 10 }, (_, i) => makeMedia(300 + i, { score: 90 - i })),
      makeMedia(401, { format: "MOVIE", score: 88 }),
      makeMedia(402, { format: "MOVIE", score: 86 }),
    ];
    const popular = [...trending.slice(0, 6), ...top.slice(0, 6)];

    const result = buildCinemaHomeSections({ trending, season, popular, top });

    assert.equal(result.heroSlides.length, 5);
    assert.ok(result.spotlight !== null);
    assert.equal(result.moviesRow.length, 2);
    assert.ok(result.trendingRow.length > 0);
    assert.ok(result.airingRow.length > 0);
    assert.ok(result.classicsRow.length > 0);

    const allIds = [
      ...result.heroSlides,
      ...(result.spotlight ? [result.spotlight] : []),
      ...result.trendingRow,
      ...result.airingRow,
      ...result.moviesRow,
      ...result.classicsRow,
    ].map((m) => m.id);

    const uniqueIds = new Set(allIds);
    assert.equal(uniqueIds.size, allIds.length, "Expected zero duplicate anime IDs across Home");
  });

  it("handles sparse pools without banners gracefully", () => {
    const sparse = [makeMedia(1, { banner: false }), makeMedia(2, { banner: false })];
    const result = buildCinemaHomeSections({
      trending: sparse,
      season: [],
      popular: [],
      top: [],
    });

    assert.equal(result.heroSlides.length, 2);
    assert.equal(result.spotlight, null);
    assert.equal(result.trendingRow.length, 0);
  });

  it("excludes sequel seasons and prevents duplicate franchises across sections", () => {
    const frierenS1 = makeMedia(154587);
    frierenS1.title = {
      romaji: "Sousou no Frieren",
      english: "Frieren: Beyond Journey's End",
      native: null,
      userPreferred: "Sousou no Frieren",
    };

    const frierenS2 = makeMedia(182255);
    frierenS2.title = {
      romaji: "Sousou no Frieren 2nd Season",
      english: "Frieren: Beyond Journey's End Season 2",
      native: null,
      userPreferred: "Sousou no Frieren 2nd Season",
    };
    frierenS2.catalogRelations = {
      edges: [{ relationType: "PREQUEL", node: { id: 154587, format: "TV" } }],
    };

    const dandadan = makeMedia(171018);
    dandadan.title = {
      romaji: "Dandadan",
      english: "DAN DA DAN",
      native: null,
      userPreferred: "DAN DA DAN",
    };

    const result = buildCinemaHomeSections({
      trending: [frierenS2, frierenS1, dandadan],
      season: [frierenS2],
      popular: [frierenS1],
      top: [frierenS2, dandadan],
    });

    const allIds = [
      ...result.heroSlides,
      ...(result.spotlight ? [result.spotlight] : []),
      ...result.trendingRow,
      ...result.airingRow,
      ...result.moviesRow,
      ...result.classicsRow,
    ].map((m) => m.id);

    assert.equal(allIds.includes(182255), false, "Season 2 must never appear on Home");
    assert.equal(
      allIds.filter((id) => id === 154587).length,
      1,
      "Root series should appear only once across all Home sections",
    );
  });
});
