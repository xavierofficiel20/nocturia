import { describe, expect, it } from "vitest";
import type { Media } from "@/lib/anilist";
import {
  addSavedPreset,
  buildActivityHeatmap,
  computeGoalProgress,
  computeRankingProgress,
  computeStatusBreakdown,
  filterCatalogueMedia,
  filterCommandActions,
  formatCatalogueExportList,
  formatSessionClock,
  getAmbientGlowHex,
  getPlayerVideoFilterCss,
  getUnlockedProfileTitles,
  isSlashCommandQuery,
  matchesDecade,
  normalizeSavedPresets,
  removeSavedPreset,
  validateProfileBackupJson,
} from "./nocturia-wave2";

function makeMedia(overrides: Partial<Media> & { id: number }): Media {
  return {
    id: overrides.id,
    title: overrides.title ?? {
      romaji: `Anime ${overrides.id}`,
      english: `Anime ${overrides.id}`,
      native: null,
      userPreferred: `Anime ${overrides.id}`,
    },
    coverImage: { extraLarge: null, large: null, color: null },
    bannerImage: null,
    averageScore: overrides.averageScore ?? 82,
    genres: overrides.genres ?? ["Action"],
    seasonYear: overrides.seasonYear ?? 2023,
    season: overrides.season ?? "SPRING",
    format: overrides.format ?? "TV",
    episodes: overrides.episodes ?? 12,
    status: "FINISHED",
    description: null,
    popularity: overrides.popularity ?? 120000,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

describe("nocturia-wave2 pure logic", () => {
  it("normalizes, deduplicates and removes saved catalogue presets", () => {
    const base = normalizeSavedPresets([
      { id: "p1", name: "Action 2020s", genre: "Action", decade: "2020s", minScore: 8 },
      { id: "bad", name: "   " },
      "not-an-object",
    ]);
    expect(base).toHaveLength(1);
    expect(base[0]?.decade).toBe("2020s");

    const updated = addSavedPreset(base, {
      id: "p2",
      name: "action 2020s",
      genre: "Fantasy",
      createdAt: 2000,
    });
    expect(updated).toHaveLength(1);
    expect(updated[0]?.genre).toBe("Fantasy");

    const removed = removeSavedPreset(updated, "p2");
    expect(removed).toHaveLength(0);
  });

  it("filters catalogue media by minScore, excluded genres, hidden IDs, decade and maxEpisodes", () => {
    const items = [
      makeMedia({
        id: 1,
        averageScore: 88,
        genres: ["Action", "Sci-Fi"],
        seasonYear: 2022,
        episodes: 12,
      }),
      makeMedia({ id: 2, averageScore: 74, genres: ["Romance"], seasonYear: 2015, episodes: 24 }),
      makeMedia({ id: 3, averageScore: 91, genres: ["Drama"], seasonYear: 1998, episodes: 26 }),
      makeMedia({
        id: 4,
        averageScore: 85,
        genres: ["Comedy", "Slice of Life"],
        seasonYear: 2024,
        episodes: 12,
      }),
    ];

    const res = filterCatalogueMedia(items, {
      minScore: 8,
      excludeGenres: ["Comedy"],
      hideIds: new Set([3]),
      decade: "2020s",
      maxEpisodes: 13,
    });
    expect(res.map((m) => m.id)).toEqual([1]);
    expect(matchesDecade(1988, "classic")).toBe(true);
    expect(matchesDecade(2005, "2000s")).toBe(true);
    expect(matchesDecade(null, "2020s")).toBe(false);
  });

  it("formats catalogue export list cleanly", () => {
    const txt = formatCatalogueExportList([
      makeMedia({ id: 10, averageScore: 90, seasonYear: 2023 }),
    ]);
    expect(txt).toBe("1. Anime 10 (2023) — 9.0/10");
  });

  it("computes ranking completion stats and score gap between #1 and #2", () => {
    const list = [
      makeMedia({ id: 1, averageScore: 92 }),
      makeMedia({ id: 2, averageScore: 88 }),
      makeMedia({ id: 3, averageScore: 84 }),
      makeMedia({ id: 4, averageScore: 80 }),
    ];
    const stats = computeRankingProgress(list, new Set([1, 3]));
    expect(stats.total).toBe(4);
    expect(stats.watchedCount).toBe(2);
    expect(stats.unseenCount).toBe(2);
    expect(stats.completionPct).toBe(50);
    expect(stats.averageScore).toBe(8.6);
    expect(stats.scoreGapTop2).toBe(0.4);
  });

  it("matches slash commands and keywords for the command palette", () => {
    expect(isSlashCommandQuery("/juke")).toBe(true);
    expect(isSlashCommandQuery("frieren")).toBe(false);

    const jukeboxMatches = filterCommandActions("/juke");
    expect(jukeboxMatches.some((c) => c.id === "cmd-jukebox")).toBe(true);

    const sleepMatches = filterCommandActions("/sommeil");
    expect(sleepMatches.length).toBe(3);

    const spoilerMatches = filterCommandActions("spoiler");
    expect(spoilerMatches[0]?.id).toBe("cmd-spoiler");
  });

  it("resolves player cinema video filters and ambient glow presets", () => {
    expect(getPlayerVideoFilterCss("standard")).toBe("none");
    expect(getPlayerVideoFilterCss("noir")).toContain("grayscale(1)");
    expect(getAmbientGlowHex("auto")).toBeNull();
    expect(getAmbientGlowHex("gold")).toBe("#e5a93c");
  });

  it("computes profile status breakdown, 28-day heatmap, titles and backup validation", () => {
    const breakdown = computeStatusBreakdown([
      { status: "En cours" },
      { status: "En cours" },
      { status: "Terminés" },
      { status: "À voir" },
    ]);
    expect(breakdown.total).toBe(4);
    expect(breakdown.segments.find((s) => s.status === "En cours")?.pct).toBe(50);

    const now = Date.UTC(2026, 4, 20, 12, 0, 0);
    const heatmap = buildActivityHeatmap([now, now - 1000, now - 2 * 86400000], 28, now);
    expect(heatmap).toHaveLength(28);
    expect(heatmap[27]?.count).toBe(2);
    expect(heatmap[27]?.level).toBe(2);
    expect(heatmap[25]?.count).toBe(1);

    const titles = getUnlockedProfileTitles({
      episodesWatched: 30,
      watchListCount: 6,
      xp: 350,
      streakDays: 4,
      unlockedBadges: 3,
    });
    expect(titles.filter((t) => t.unlocked).length).toBe(5);

    const goodBackup = validateProfileBackupJson(
      JSON.stringify({ app: "nocturia", exportedAt: "2026-05-20", watchList: [1, 2] }),
    );
    expect(goodBackup.valid).toBe(true);
    expect(goodBackup.watchListCount).toBe(2);

    const badBackup = validateProfileBackupJson('{"app":"other"}');
    expect(badBackup.valid).toBe(false);
  });

  it("formats session clock and computes watch-goal progress", () => {
    expect(formatSessionClock(125)).toBe("02:05");
    expect(formatSessionClock(3665)).toBe("1h 01m");
    expect(computeGoalProgress(2, 4)).toEqual({ pct: 50, remaining: 2, completed: false });
    expect(computeGoalProgress(5, 3)).toEqual({ pct: 100, remaining: 0, completed: true });
  });
});
