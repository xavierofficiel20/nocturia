import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BADGE_ICON_BY_ID } from "../components/profiles/NocturiaBadgeIcon";
import {
  BADGE_RARITY_ORDER,
  EPISODE_XP_REWARD,
  FOOTER_GEMINI_SECRET_ID,
  GEMINI_THEME_SECRET_ID,
  WEEKLY_STREAK_DAYS,
  WEEKLY_STREAK_XP_REWARD,
  claimQuestReward,
  computeEffectiveRankXp,
  computeNocturiaBadges,
  computeNocturiaQuests,
  createCollection,
  getPlayerRank,
  getRankMinXp,
  getRankStepXp,
  hasUnlockedGeminiTheme,
  MAX_PLAYER_RANK,
  readExtras,
  readQuestState,
  recordGameRound,
  touchDailyStreak,
  unlockGeminiThemeSecret,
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

  afterEach(() => {
    vi.useRealTimers();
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

  it("computes 18 Nocturia badges spanning all 6 rarities with 100% unique icons", () => {
    const empty = computeNocturiaBadges({
      watchListCount: 0,
      episodesWatched: 0,
      notesCount: 0,
      favoritesCount: 0,
      completedCount: 0,
      extras: makeExtras(),
    });
    expect(empty).toHaveLength(18);
    for (const rarity of BADGE_RARITY_ORDER) {
      expect(empty.some((b) => b.rarity === rarity)).toBe(true);
    }
    expect(empty.every((b) => !b.unlocked)).toBe(true);

    // Every badge (plus founder/staff/member) must have a unique Lucide icon component
    const checkedIds = ["founder", "staff", "member", ...empty.map((b) => b.id)];
    const iconSet = new Set<unknown>();
    for (const id of checkedIds) {
      const icon = BADGE_ICON_BY_ID[id];
      expect(icon, `missing icon for badge "${id}"`).toBeDefined();
      expect(iconSet.has(icon), `duplicate icon reused by badge "${id}"`).toBe(false);
      iconSet.add(icon);
    }
    expect(iconSet.size).toBe(checkedIds.length);

    const maxExtras = makeExtras({
      recentlyViewed: [1, 2, 3, 4, 5].map((id) => ({
        id,
        title: `Anime ${id}`,
        coverImage: null,
        score: 80,
        year: 2025,
        viewedAt: Date.now(),
      })),
      collections: [{ id: "c1", name: "Top 1", animeIds: [1], createdAt: 1 }],
      bestStreakDays: 30,
      gameStats: {
        totalXp: getRankMinXp(50),
        gamesPlayed: 5,
        bestStreak: 5,
        bestScores: {},
        recentRounds: [],
      },
    });

    const full = computeNocturiaBadges({
      watchListCount: 25,
      episodesWatched: 300,
      notesCount: 1,
      favoritesCount: 1,
      completedCount: 5,
      extras: maxExtras,
    });
    expect(full.every((b) => b.unlocked)).toBe(true);
    expect(full.find((b) => b.id === "rank-50")?.rarity).toBe("ultra_mythic");
    expect(full.find((b) => b.id === "rank-25")?.rarity).toBe("mythic");
  });

  it("adds +20 XP per watched episode and +1000 XP every 7 consecutive login days", () => {
    expect(EPISODE_XP_REWARD).toBe(20);
    expect(WEEKLY_STREAK_DAYS).toBe(7);
    expect(WEEKLY_STREAK_XP_REWARD).toBe(1000);

    expect(computeEffectiveRankXp(0, 0)).toBe(0);
    expect(computeEffectiveRankXp(150, 17)).toBe(150 + 17 * 20);
    expect(computeEffectiveRankXp(-50, -3)).toBe(0);

    vi.useFakeTimers();
    const start = new Date(2026, 5, 1, 12, 0, 0);

    for (let day = 1; day <= 14; day += 1) {
      vi.setSystemTime(new Date(start.getTime() + (day - 1) * 86_400_000));
      const res = touchDailyStreak();
      expect(res.streakDays).toBe(day);
      if (day === 7 || day === 14) {
        expect(res.awardedBonusXp).toBe(1000);
      } else {
        expect(res.awardedBonusXp).toBe(0);
      }

      // Calling again on the same day must not increment streak or award XP twice
      const repeat = touchDailyStreak();
      expect(repeat.streakDays).toBe(day);
      expect(repeat.awardedBonusXp).toBe(0);
    }

    expect(readExtras().gameStats.totalXp).toBe(2000);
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

  it("unlocks the special Gemini theme & glow secret once and persists both secret IDs", () => {
    expect(hasUnlockedGeminiTheme(readExtras())).toBe(false);
    expect(unlockGeminiThemeSecret()).toBe(true);
    expect(unlockGeminiThemeSecret()).toBe(false);

    const state = readExtras();
    expect(hasUnlockedGeminiTheme(state)).toBe(true);
    expect(state.discoveredSecrets).toContain(FOOTER_GEMINI_SECRET_ID);
    expect(state.discoveredSecrets).toContain(GEMINI_THEME_SECRET_ID);
  });
});
