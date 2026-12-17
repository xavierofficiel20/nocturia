import test from "node:test";
import assert from "node:assert/strict";
import {
  computeAccountFunnel,
  computeAnimeLoyaltyScatter,
  computeApiLatencyBenchmark,
  computeBreakdownDonut,
  computeHourlyActivity,
  computeListedAnimeComparison,
  computePlatformRadarData,
  computeTimelineInsights,
  computeWeekdayActivity,
} from "./admin-analytics-charts";
import type { AnalyticsPayload, HealthPayload, StatsPayload } from "@/components/admin/admin-types";

const sampleAnalytics: AnalyticsPayload = {
  ok: true,
  configured: true,
  days: 7,
  timeline: [
    { date: "2026-12-10", label: "10 déc.", signups: 10, active: 100, watches: 400 },
    { date: "2026-12-11", label: "11 déc.", signups: 12, active: 120, watches: 500 },
    { date: "2026-12-12", label: "12 déc.", signups: 15, active: 150, watches: 600 },
    { date: "2026-12-13", label: "13 déc.", signups: 20, active: 180, watches: 900 },
  ],
  topWatchedAnime: [
    { animeId: "1", title: "Solo Leveling Season 2", views: 1000, uniqueProfiles: 250 },
    { animeId: "2", title: "Frieren", views: 600, uniqueProfiles: 100 },
  ],
  topListedAnime: [
    { animeId: "1", title: "Solo Leveling Season 2", total: 400, favorites: 200 },
    { animeId: "2", title: "Frieren", total: 200, favorites: 50 },
  ],
  watchListByStatus: [
    { status: "watching", label: "En cours", count: 600 },
    { status: "completed", label: "Terminé", count: 400 },
  ],
  languageBreakdown: [
    { language: "VOSTFR", count: 750 },
    { language: "VF", count: 250 },
  ],
  themeBreakdown: [
    { theme: "violet", count: 500 },
    { theme: "ocean", count: 300 },
  ],
  roleBreakdown: [
    { role: "user", label: "Membres", count: 995 },
    { role: "staff", label: "Staff", count: 4 },
    { role: "founder", label: "Fondateurs", count: 1 },
  ],
  accountHealth: {
    total: 1000,
    active24h: 200,
    active7d: 500,
    active30d: 800,
    inactive30d: 200,
    banned: 5,
  },
  engagement: {
    avgProfilesPerUser: 1.5,
    avgEpisodesPerUser: 12,
    avgListPerUser: 4,
    favoriteRatePct: 30,
    completionRatePct: 68,
    retention7dPct: 50,
    retention30dPct: 80,
  },
  aiStatus: {
    configuredProviders: ["nvidia"],
    primaryProvider: "nvidia",
    activeModel: "llama-3.3",
    toolCount: 27,
    maxTokensLimit: 4096,
    rateLimitPerMin: 40,
  },
};

const sampleStats: StatsPayload = {
  ok: true,
  configured: true,
  counts: {
    users: 1000,
    banned: 5,
    active24h: 200,
    active7d: 500,
    new7d: 60,
    new30d: 210,
    staff: 4,
    founders: 1,
    profiles: 1500,
    history: 12000,
    list: 4000,
  },
  derived: {
    active24hRatePct: 20,
    banRatePct: 0.5,
    staffRatioPct: 0.4,
    avgProfilesPerUser: 1.5,
    avgEpisodesPerUser: 12,
    avgListPerUser: 4,
  },
  server: {
    uptimeSeconds: 3600,
    node: "v22",
    platform: "linux",
    memoryMb: 200,
    heapUsedMb: 90,
    heapTotalMb: 150,
    externalMb: 10,
  },
};

const sampleHealth: HealthPayload = {
  ok: true,
  checkedAt: "2026-12-17T10:00:00.000Z",
  database: {
    key: "database",
    name: "Supabase PostgreSQL",
    category: "DB",
    ok: true,
    status: 200,
    latency: 35,
    stats: { samples: 5, avg: 40, min: 28, p50: 36, p95: 54, max: 60, uptime: 100 },
    history: [30, 40, 35],
  },
  services: [
    {
      key: "anilist",
      name: "AniList GraphQL",
      category: "API",
      ok: true,
      status: 200,
      latency: 120,
      stats: { samples: 5, avg: 130, min: 95, p50: 125, p95: 180, max: 190, uptime: 98 },
      history: [110, 130, 120],
    },
  ],
  server: sampleStats.server,
};

test("computeTimelineInsights calculates moving average, cumulative totals, peak day and trend %", () => {
  const res = computeTimelineInsights(sampleAnalytics.timeline);
  assert.equal(res.totalWatches, 2400);
  assert.equal(res.totalSignups, 57);
  assert.equal(res.avgDailyWatches, 600);
  assert.equal(res.peakDayLabel, "13 déc.");
  assert.equal(res.peakDayWatches, 900);
  // First half avg = (400+500)/2 = 450, second half avg = (600+900)/2 = 750 => +67%
  assert.equal(res.trendPct, 67);
  // 3rd point moving avg = (400+500+600)/3 = 500
  assert.equal(res.points[2]?.watchesMovingAvg, 500);
  // 4th point cumulative watches = 2400, watchesPerActive = 900/180 = 5
  assert.equal(res.points[3]?.cumulativeWatches, 2400);
  assert.equal(res.points[3]?.watchesPerActive, 5);
});

test("computePlatformRadarData returns 6 bounded axes with real uptime and engagement", () => {
  const axes = computePlatformRadarData(sampleAnalytics, sampleStats, sampleHealth);
  assert.equal(axes.length, 6);
  assert.equal(axes[0]?.score, 50);
  assert.equal(axes[1]?.score, 80);
  assert.equal(axes[2]?.score, 68);
  assert.equal(axes[5]?.score, 99); // avg(100, 98) = 99
});

test("computeAccountFunnel preserves monotonic stage counts and conversion rates", () => {
  const stages = computeAccountFunnel(sampleAnalytics, sampleStats);
  assert.equal(stages.length, 4);
  assert.equal(stages[0]?.pctOfTotal, 100);
  assert.equal(stages[1]?.pctOfTotal, 80);
  assert.equal(stages[2]?.stepConversionPct, 63); // 500/800 = 62.5 => 63
  assert.equal(stages[3]?.stepConversionPct, 40); // 200/500 = 40
});

test("computeWeekdayActivity, computeAnimeLoyaltyScatter, and computeListedAnimeComparison compute accurate metrics", () => {
  const weekdays = computeWeekdayActivity(sampleAnalytics.timeline);
  assert.equal(weekdays.length, 7);
  assert.equal(weekdays[0]?.day, "Lun");
  // 2026-12-10 is a Thursday (index 3)
  assert.equal(weekdays[3]?.avgWatches, 400);

  const scatter = computeAnimeLoyaltyScatter(sampleAnalytics.topWatchedAnime);
  assert.equal(scatter[0]?.episodesPerViewer, 4);
  assert.equal(scatter[1]?.episodesPerViewer, 6);

  const listed = computeListedAnimeComparison(sampleAnalytics.topListedAnime);
  assert.equal(listed[0]?.favoriteRatioPct, 50);
  assert.equal(listed[1]?.favoriteRatioPct, 25);
});

test("computeApiLatencyBenchmark, computeBreakdownDonut, and computeHourlyActivity handle inputs cleanly", () => {
  const bench = computeApiLatencyBenchmark(sampleHealth);
  assert.equal(bench.length, 2);
  assert.equal(bench[0]?.p95, 54);
  assert.equal(bench[1]?.shortName, "AniList");

  const langs = computeBreakdownDonut(sampleAnalytics, "language");
  assert.equal(langs[0]?.label, "VOSTFR");
  assert.equal(langs[0]?.pct, 75);

  const themes = computeBreakdownDonut(sampleAnalytics, "theme");
  assert.equal(themes[0]?.label, "Violet");

  const hourly = computeHourlyActivity(
    [
      {
        id: "1",
        createdAt: "2026-12-16T14:30:00.000Z",
        category: "auth",
        level: "info",
        eventType: "login",
        userId: null,
        username: null,
        path: null,
        method: null,
        statusCode: 200,
        details: "ok",
        metadata: {},
      },
    ],
    [],
  );
  assert.equal(hourly.length, 12);
  const sumEvents = hourly.reduce((acc, s) => acc + s.events, 0);
  assert.equal(sumEvents, 1);
});
