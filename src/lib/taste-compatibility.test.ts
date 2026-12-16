import { test } from "vitest";
import assert from "node:assert/strict";
import {
  MAX_PINNED_FAVORITES,
  computeTasteCompatibility,
  resolvePinnedTopFive,
  type TasteEntry,
} from "./taste-compatibility";

function entry(
  animeId: number,
  title: string,
  opts?: Partial<Omit<TasteEntry, "animeId" | "title">>,
): TasteEntry {
  return {
    animeId,
    title,
    coverImage: `https://example.com/${animeId}.jpg`,
    status: opts?.status ?? "Terminés",
    isFavorite: opts?.isFavorite ?? false,
    episode: opts?.episode ?? 12,
  };
}

test("computeTasteCompatibility returns null score when viewer or member list is empty", () => {
  const member = [entry(1, "Frieren", { isFavorite: true }), entry(2, "Dandadan")];
  const emptyViewer = computeTasteCompatibility([], member);
  assert.equal(emptyViewer.score, null);
  assert.equal(emptyViewer.tier.id, "insufficient");
  assert.equal(emptyViewer.uniqueMemberPicks.length, 2);

  const emptyMember = computeTasteCompatibility(member, []);
  assert.equal(emptyMember.score, null);
  assert.equal(emptyMember.uniqueMemberPicks.length, 0);
});

test("computeTasteCompatibility handles zero overlap as complementary universes", () => {
  const viewer = [entry(1, "Frieren"), entry(2, "Vinland Saga")];
  const member = [entry(3, "One Piece", { isFavorite: true }), entry(4, "Haikyuu!!")];
  const res = computeTasteCompatibility(viewer, member);
  assert.equal(res.score, 0);
  assert.equal(res.tier.id, "complementary");
  assert.equal(res.sharedCount, 0);
  assert.equal(res.uniqueMemberPicks[0]?.animeId, 3);
});

test("computeTasteCompatibility scores identical lists with shared favorites at 100%", () => {
  const list = [
    entry(1, "Frieren", { isFavorite: true }),
    entry(2, "Attack on Titan", { isFavorite: true }),
    entry(3, "Steins;Gate", { isFavorite: true }),
  ];
  const res = computeTasteCompatibility(list, list);
  assert.equal(res.score, 100);
  assert.equal(res.tier.id, "soulmates");
  assert.equal(res.sharedCount, 3);
  assert.equal(res.sharedFavoritesCount, 3);
  assert.equal(res.uniqueMemberPicks.length, 0);
});

test("computeTasteCompatibility prioritizes mutual favorites and handles unequal list sizes fairly", () => {
  const viewer = [
    entry(10, "Frieren", { isFavorite: true, status: "Terminés" }),
    entry(20, "Jujutsu Kaisen", { isFavorite: false, status: "En cours" }),
    entry(30, "Monster", { isFavorite: true, status: "Terminés" }),
    entry(40, "Fullmetal Alchemist", { isFavorite: false, status: "Terminés" }),
  ];
  const member = [
    entry(10, "Frieren", { isFavorite: true, status: "Terminés" }),
    entry(20, "Jujutsu Kaisen", { isFavorite: false, status: "En cours" }),
    entry(30, "Monster", { isFavorite: true, status: "Terminés" }),
    entry(50, "Cowboy Bebop", { isFavorite: true, status: "Terminés" }),
    entry(60, "Mob Psycho 100", { isFavorite: false, status: "Terminés" }),
    entry(70, "Chainsaw Man", { isFavorite: false, status: "En cours" }),
    entry(80, "Bocchi the Rock!", { isFavorite: true, status: "Terminés" }),
    entry(90, "Oshi no Ko", { isFavorite: false, status: "À voir" }),
  ];

  const res = computeTasteCompatibility(viewer, member);
  assert.ok(res.score !== null && res.score >= 60 && res.score <= 90, `got ${res.score}`);
  assert.equal(res.sharedCount, 3);
  assert.equal(res.sharedFavoritesCount, 2);
  // Mutual favorites come first in sharedAnimes
  assert.equal(res.sharedAnimes[0]?.isFavorite, true);
  assert.equal(res.sharedAnimes[1]?.isFavorite, true);
  assert.equal(res.sharedAnimes[2]?.animeId, 20);
  // Unique member picks prioritize member's favorites and cap at 4
  assert.equal(res.uniqueMemberPicks.length, 4);
  assert.equal(res.uniqueMemberPicks[0]?.isFavorite, true);
});

test("resolvePinnedTopFive preserves explicit order up to 5 and deduplicates", () => {
  const watchList = [
    entry(1, "A", { isFavorite: true }),
    entry(2, "B", { isFavorite: true }),
    entry(3, "C", { isFavorite: false }),
    entry(4, "D", { isFavorite: true }),
    entry(5, "E", { isFavorite: false }),
    entry(6, "F", { isFavorite: true }),
  ];

  const pinned = resolvePinnedTopFive([5, 2, 2, 999, 1, 6, 4, 3], watchList);
  assert.equal(pinned.length, MAX_PINNED_FAVORITES);
  assert.deepEqual(
    pinned.map((p) => p.animeId),
    [5, 2, 1, 6, 4],
  );

  const withFallback = resolvePinnedTopFive([3], watchList, { fallbackToFavorites: true });
  assert.equal(withFallback.length, 5);
  assert.equal(withFallback[0]?.animeId, 3);
  assert.equal(withFallback.filter((item) => item.isFavorite).length, 4);
});
