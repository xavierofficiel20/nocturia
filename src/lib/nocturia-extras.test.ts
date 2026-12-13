import { beforeEach, describe, expect, it } from "vitest";
import {
  BADGE_RARITY_ORDER,
  claimQuestReward,
  computeNocturiaBadges,
  computeNocturiaQuests,
  createCollection,
  getPlayerRank,
  getRankMinXp,
  getRankStepXp,
  MAX_PLAYER_RANK,
  readExtras,
  readQuestState,
  recordGameRound,
  voteInPoll,
  type NocturiaExtrasState,
} from "./nocturia-extras";

function makeExtras(overrides?: Partial<NocturiaExtrasState>): NocturiaExtrasState {
  const base = readExtras();
  return {
    ...base,
    ...overrides,
    gameStats: {
      ...base.gameStats,
      ...(overrides?.gameStats ?? {}),
    },
  };
}

describe("nocturia-extras rank 100 & badge rarity system", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("scales rank XP thresholds monotonically up to MAX_PLAYER_RANK (100)", () => {
    expect(MAX_PLAYER_RANK).toBe(100);
    expect(getRankMinXp(1)).toBe(0);

    let prevStep = 0;
    for (let lvl = 1; lvl < MAX_PLAYER_RANK; lvl += 1) {
      const step = getRankStepXp(lvl);
      expect(step).toBeGreaterThanOrEqual(prevStep);
      expect(getRankMinXp(lvl + 1)).toBe(getRankMinXp(lvl) + step);
      prevStep = step;
    }

    const r1 = getPlayerRank(0);
    expect(r1.level).toBe(1);
    expect(r1.maxLevel).toBe(100);
    expect(r1.isMaxRank).toBe(false);
    expect(r1.progressPct).toBe(0);

    const rank10Min = getRankMinXp(10);
    const r10 = getPlayerRank(rank10Min);
    expect(r10.level).toBe(10);
    expect(r10.xpInLevel).toBe(0);
    expect(r10.xpRemaining).toBe(getRankStepXp(10));

    expect(getRankMinXp(100)).toBeGreaterThan(1_000_000);

    const rMax = getPlayerRank(getRankMinXp(100) + 50000);
    expect(rMax.level).toBe(100);
    expect(rMax.isMaxRank).toBe(true);
    expect(rMax.progressPct).toBe(100);
    expect(rMax.xpRemaining).toBe(0);
  });

  it("records game rounds with xpMultiplier and reports rank-ups", () => {
    const first = recordGameRound("blur", "Image Floutée", 100, 3, 1.25);
    expect(first.xpGain).toBe(125);
    expect(first.prevRank.level).toBe(1);
    expect(first.nextRank.level).toBe(2);
    expect(first.rankedUp).toBe(true);
    expect(readExtras().gameStats.totalXp).toBe(125);
  });

  it("computes 24 badges spanning all 5 rarities and unlocks pantheon & rank-100", () => {
    const empty = computeNocturiaBadges({
      watchListCount: 0,
      episodesWatched: 0,
      notesCount: 0,
      extras: makeExtras(),
    });
    expect(empty).toHaveLength(24);
    for (const rarity of BADGE_RARITY_ORDER) {
      expect(empty.some((b) => b.rarity === rarity)).toBe(true);
    }
    expect(empty.every((b) => !b.unlocked)).toBe(true);

    const maxExtras = makeExtras({
      tagsByAnime: { "1": ["Culte"] },
      momentsByAnime: { "1": [{ id: "m1", episode: 1, label: "Intro", createdAt: 1 }] },
      collections: [
        { id: "c1", name: "Top 1", animeIds: [1], createdAt: 1 },
        { id: "c2", name: "Top 2", animeIds: [2], createdAt: 2 },
        { id: "c3", name: "Top 3", animeIds: [3], createdAt: 3 },
      ],
      pollVotes: { "poll-genre": "action" },
      bingoChecked: [0, 1, 2],
      bestStreakDays: 14,
      gameStats: {
        totalXp: getRankMinXp(100),
        gamesPlayed: 12,
        bestStreak: 10,
        bestScores: {
          blur: 500,
          higher: 400,
          year: 600,
          synopsis: 480,
          studio: 550,
          blindtest: 1200,
        },
        recentRounds: [],
      },
    });

    const full = computeNocturiaBadges({
      watchListCount: 30,
      episodesWatched: 320,
      notesCount: 5,
      extras: maxExtras,
    });
    expect(full.every((b) => b.unlocked)).toBe(true);
    expect(full.find((b) => b.id === "rank-100")?.rarity).toBe("mythic");
    expect(full.find((b) => b.id === "pantheon")?.unlocked).toBe(true);
  });

  it("tracks daily/weekly XP quests and awards XP only once on claim", () => {
    const round = recordGameRound("blur", "Image Floutée", 200, 2, 1.25);
    const xpAfterRound = round.totalXp;

    const quests = computeNocturiaQuests(readQuestState());
    const warmup = quests.find((q) => q.id === "daily-warmup");
    const chrono = quests.find((q) => q.id === "daily-chrono");
    expect(warmup?.completed).toBe(true);
    expect(warmup?.claimed).toBe(false);
    expect(chrono?.completed).toBe(true);

    const reward = claimQuestReward("daily-warmup");
    expect(reward).not.toBeNull();
    expect(reward?.xpGain).toBe(250);
    expect(readExtras().gameStats.totalXp).toBe(xpAfterRound + 250);

    // Second claim on the same quest must be rejected
    expect(claimQuestReward("daily-warmup")).toBeNull();
    expect(readExtras().gameStats.totalXp).toBe(xpAfterRound + 250);

    voteInPoll("poll-genre", "action");
    const afterPoll = computeNocturiaQuests(readQuestState());
    expect(afterPoll.find((q) => q.id === "weekly-community")?.current).toBe(1);
  });

  it("clones collections cleanly with initialAnimeIds", () => {
    const createdId = createCollection("Top Seinen", [1, 1535, 1, -10]);
    expect(typeof createdId).toBe("string");
    const collections = readExtras().collections;
    expect(collections).toHaveLength(1);
    expect(collections[0]?.id).toBe(createdId);
    expect(collections[0]?.animeIds).toEqual([1, 1535]);
  });
});
