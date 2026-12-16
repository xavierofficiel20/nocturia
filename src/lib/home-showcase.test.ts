import { test } from "vitest";
import assert from "node:assert/strict";
import {
  computeCoverflowSlot,
  computeTiltTransform,
  selectShowcaseSlices,
  signedCyclicOffset,
  wrapIndex,
} from "./home-showcase";
import type { Media } from "./anilist";

function mockMedia(id: number, score: number): Media {
  return {
    id,
    title: {
      romaji: `Anime ${id}`,
      english: `Anime ${id}`,
      native: null,
      userPreferred: `Anime ${id}`,
    },
    coverImage: { extraLarge: `https://example.com/${id}.jpg`, large: null, color: null },
    bannerImage: `https://example.com/${id}-banner.jpg`,
    averageScore: score,
    genres: ["Action"],
    seasonYear: 2026,
    season: "SPRING",
    format: "TV",
    episodes: 12,
    status: "RELEASING",
    description: "Description test",
    popularity: 10000,
    trailer: null,
    studios: { nodes: [{ name: "Studio Test" }] },
    nextAiringEpisode: null,
  };
}

test("wrapIndex and signedCyclicOffset handle cyclic carousel math", () => {
  assert.equal(wrapIndex(-1, 5), 4);
  assert.equal(wrapIndex(6, 5), 1);
  assert.equal(wrapIndex(0, 0), 0);

  assert.equal(signedCyclicOffset(0, 0, 7), 0);
  assert.equal(signedCyclicOffset(6, 0, 7), -1);
  assert.equal(signedCyclicOffset(1, 0, 7), 1);
  assert.equal(signedCyclicOffset(0, 6, 7), 1);
});

test("computeCoverflowSlot centers active card and mirrors left/right perspective", () => {
  const center = computeCoverflowSlot(2, 2, 7);
  assert.equal(center.offset, 0);
  assert.equal(center.scale, 1);
  assert.equal(center.rotateY, 0);
  assert.equal(center.opacity, 1);

  const left = computeCoverflowSlot(1, 2, 7);
  const right = computeCoverflowSlot(3, 2, 7);
  assert.equal(left.offset, -1);
  assert.equal(right.offset, 1);
  assert.equal(left.translateX, -right.translateX);
  assert.equal(left.rotateY, -right.rotateY);
  assert.equal(left.visible, true);
  assert.equal(right.visible, true);
});

test("computeTiltTransform clamps pointer coords and returns neutral tilt at center", () => {
  const rect = { left: 100, top: 200, width: 200, height: 100 };
  const center = computeTiltTransform(200, 250, rect, 10);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.pointerX, 50);
  assert.equal(center.pointerY, 50);

  const corner = computeTiltTransform(999, -50, rect, 10);
  assert.equal(corner.pointerX, 100);
  assert.equal(corner.pointerY, 0);
  assert.equal(corner.rotateY, 10);
  assert.equal(corner.rotateX, 10);
});

test("selectShowcaseSlices picks highest-scored season item for holo card without duplicating deck", () => {
  const season = [
    mockMedia(1, 74),
    mockMedia(2, 91),
    mockMedia(3, 82),
    mockMedia(4, 79),
    mockMedia(5, 85),
    mockMedia(6, 77),
  ];
  const trending = [mockMedia(10, 80), mockMedia(11, 81)];
  const popular = [mockMedia(20, 88)];
  const top = [
    mockMedia(30, 92),
    mockMedia(31, 90),
    mockMedia(32, 89),
    mockMedia(33, 88),
    mockMedia(34, 87),
  ];

  const slices = selectShowcaseSlices({ trending, season, popular, top });
  assert.equal(slices.holoFeature?.id, 2);
  assert.equal(slices.deckItems.length, 5);
  assert.equal(
    slices.deckItems.some((m) => m.id === 2),
    false,
  );
  assert.equal(slices.coverflowItems.length, 5);
});
