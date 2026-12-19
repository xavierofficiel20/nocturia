import test from "node:test";
import assert from "node:assert/strict";
import type { Media } from "./anilist";
import {
  CORE_PRIMARY_NAV,
  filterActiveRouteItems,
  getPausedFeatureInfo,
  isPausedFeatureRoute,
  selectHomeFeedItems,
  selectTopTenList,
} from "./nocturia-simplified";

function makeMedia(id: number, overrides: Partial<Media> = {}): Media {
  return {
    id,
    title: {
      romaji: `Anime ${id}`,
      english: `Anime ${id}`,
      native: null,
      userPreferred: `Anime ${id}`,
    },
    coverImage: { extraLarge: null, large: null, color: null },
    bannerImage: null,
    averageScore: 80,
    genres: ["Action"],
    seasonYear: 2025,
    season: "SPRING",
    format: "TV",
    episodes: 12,
    status: "RELEASING",
    description: null,
    popularity: 10000,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
    ...overrides,
  };
}

test("CORE_PRIMARY_NAV exposes only the 3 streamlined core destinations", () => {
  assert.deepEqual(
    CORE_PRIMARY_NAV.map((item) => item.to),
    ["/", "/catalogue", "/ma-liste"],
  );
});

test("isPausedFeatureRoute accurately detects paused feature paths and ignores active routes", () => {
  for (const path of [
    "/communaute",
    "/populaires",
    "/saison",
    "/jeux",
    "/ia",
    "/outils",
    "/outils/scene",
  ]) {
    assert.equal(isPausedFeatureRoute(path), true, `Expected ${path} to be paused`);
  }

  for (const path of ["/", "/catalogue", "/ma-liste", "/anime/21", "/profil", "/parametres"]) {
    assert.equal(isPausedFeatureRoute(path), false, `Expected ${path} to stay active`);
  }
});

test("getPausedFeatureInfo returns title and description for paused routes", () => {
  const info = getPausedFeatureInfo("/ia");
  assert.ok(info);
  assert.equal(info.title, "Assistant IA");
  assert.equal(getPausedFeatureInfo("/catalogue"), null);
});

test("selectHomeFeedItems deduplicates and filters by tab cleanly", () => {
  const pools = {
    trending: [makeMedia(1), makeMedia(2, { format: "MOVIE" })],
    season: [makeMedia(3), makeMedia(1)],
    popular: [makeMedia(2, { format: "MOVIE" }), makeMedia(4)],
    top: [makeMedia(5), makeMedia(6, { format: "MOVIE" })],
  };

  assert.deepEqual(
    selectHomeFeedItems("trending", pools).map((m) => m.id),
    [1, 2, 4],
  );
  assert.deepEqual(
    selectHomeFeedItems("airing", pools).map((m) => m.id),
    [3, 1],
  );
  assert.deepEqual(
    selectHomeFeedItems("top", pools).map((m) => m.id),
    [5, 6],
  );
  assert.deepEqual(
    selectHomeFeedItems("movies", pools).map((m) => m.id),
    [2, 6],
  );
});

test("selectTopTenList switches cleanly between week and alltime with limit enforcement", () => {
  const pools = {
    trending: [makeMedia(10), makeMedia(11)],
    season: [makeMedia(11), makeMedia(12)],
    popular: [makeMedia(13), makeMedia(14)],
    top: [makeMedia(20), makeMedia(21), makeMedia(22)],
  };

  assert.deepEqual(
    selectTopTenList("week", pools, 3).map((m) => m.id),
    [10, 11, 12],
  );
  assert.deepEqual(
    selectTopTenList("alltime", pools, 3).map((m) => m.id),
    [20, 21, 22],
  );
});

test("filterActiveRouteItems removes paused destinations while keeping active routes and actions", () => {
  const commands = [
    { id: "cat", routeTo: "/catalogue" },
    { id: "jeux", routeTo: "/jeux" },
    { id: "ia", routeTo: "/ia" },
    { id: "surprise", routeTo: undefined },
  ];
  assert.deepEqual(
    filterActiveRouteItems(commands).map((c) => c.id),
    ["cat", "surprise"],
  );
});
