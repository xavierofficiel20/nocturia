import test from "node:test";
import assert from "node:assert/strict";
import {
  SIMPLE_ADMIN_SECTIONS,
  computeBotFleetSummary,
  computeLanguageDistribution,
  computeMemoryUsage,
  computeSystemHealthScore,
  computeTopAnimeBars,
} from "./admin-visuals";

test("SIMPLE_ADMIN_SECTIONS exposes all 9 full-feature domains for Simplified mode", () => {
  const ids = SIMPLE_ADMIN_SECTIONS.map((s) => s.id);
  assert.deepEqual(ids, [
    "essential",
    "users",
    "security",
    "agents",
    "analytics",
    "health",
    "site",
    "features",
    "audit",
  ]);
});

test("computeSystemHealthScore returns 100 and healthy verdict when all services and bots are green", () => {
  const result = computeSystemHealthScore({
    siteStatus: {
      isLocked: false,
      reasonType: "maintenance",
      reasonTitle: "",
      reasonMessage: "",
    },
    health: {
      ok: true,
      checkedAt: "2026-12-16T10:00:00Z",
      database: {
        key: "database",
        name: "Supabase",
        category: "DB",
        ok: true,
        status: 200,
        latency: 40,
        stats: { samples: 2, avg: 40, min: 35, p50: 40, p95: 45, max: 45, uptime: 100 },
        history: [35, 40],
      },
      services: [
        {
          key: "anilist",
          name: "AniList",
          category: "Catalogue",
          ok: true,
          status: 200,
          latency: 120,
          stats: { samples: 2, avg: 120, min: 100, p50: 120, p95: 140, max: 140, uptime: 100 },
          history: [100, 120],
        },
      ],
      server: {
        uptimeSeconds: 3600,
        node: "v22",
        platform: "linux",
        memoryMb: 180,
        heapUsedMb: 80,
        heapTotalMb: 128,
        externalMb: 12,
      },
    },
    moderation: null,
    botsState: null,
  });

  assert.equal(result.score, 100);
  assert.equal(result.tone, "healthy");
  assert.equal(result.title, "Tout fonctionne parfaitement");
  assert.equal(result.onlineServices, 2);
  assert.equal(result.totalServices, 2);
  assert.equal(result.avgLatencyMs, 80);
});

test("computeSystemHealthScore prioritizes maintenance lock and penalizes offline services or alerts", () => {
  const locked = computeSystemHealthScore({
    siteStatus: {
      isLocked: true,
      reasonType: "maintenance",
      reasonTitle: "Maintenance",
      reasonMessage: "Mise à jour en cours",
    },
    health: null,
    moderation: null,
    botsState: null,
  });
  assert.equal(locked.tone, "maintenance");
  assert.equal(locked.badge, "Maintenance active");

  const degraded = computeSystemHealthScore({
    siteStatus: {
      isLocked: false,
      reasonType: "maintenance",
      reasonTitle: "",
      reasonMessage: "",
    },
    health: {
      ok: false,
      checkedAt: "2026-12-16T10:00:00Z",
      database: {
        key: "database",
        name: "Supabase",
        category: "DB",
        ok: true,
        status: 200,
        latency: 40,
        stats: { samples: 1, avg: 40, min: 40, p50: 40, p95: 40, max: 40, uptime: 100 },
        history: [40],
      },
      services: [
        {
          key: "anilist",
          name: "AniList",
          category: "Catalogue",
          ok: false,
          status: 503,
          latency: 900,
          stats: { samples: 1, avg: 900, min: 900, p50: 900, p95: 900, max: 900, uptime: 0 },
          history: [900],
        },
      ],
      server: {
        uptimeSeconds: 100,
        node: "v22",
        platform: "linux",
        memoryMb: 200,
        heapUsedMb: 90,
        heapTotalMb: 128,
        externalMb: 10,
      },
    },
    moderation: null,
    botsState: null,
  });
  assert.equal(degraded.tone, "warning");
  assert.ok(degraded.score < 80);
});

test("computeMemoryUsage computes heap/rss percentages and warning thresholds accurately", () => {
  const okMem = computeMemoryUsage(
    {
      ok: true,
      configured: true,
      counts: {
        users: 10,
        banned: 0,
        active24h: 2,
        active7d: 5,
        new7d: 1,
        new30d: 3,
        staff: 1,
        founders: 1,
        profiles: 12,
        history: 50,
        list: 20,
      },
      derived: {
        active24hRatePct: 20,
        banRatePct: 0,
        staffRatioPct: 10,
        avgProfilesPerUser: 1.2,
        avgEpisodesPerUser: 5,
        avgListPerUser: 2,
      },
      server: {
        uptimeSeconds: 1000,
        node: "v22",
        platform: "linux",
        memoryMb: 180,
        heapUsedMb: 64,
        heapTotalMb: 128,
        externalMb: 10,
      },
    },
    null,
    512,
  );
  assert.equal(okMem.heapPct, 50);
  assert.equal(okMem.tone, "healthy");

  const critMem = computeMemoryUsage(
    {
      ok: true,
      configured: true,
      counts: {
        users: 10,
        banned: 0,
        active24h: 2,
        active7d: 5,
        new7d: 1,
        new30d: 3,
        staff: 1,
        founders: 1,
        profiles: 12,
        history: 50,
        list: 20,
      },
      derived: {
        active24hRatePct: 20,
        banRatePct: 0,
        staffRatioPct: 10,
        avgProfilesPerUser: 1.2,
        avgEpisodesPerUser: 5,
        avgListPerUser: 2,
      },
      server: {
        uptimeSeconds: 1000,
        node: "v22",
        platform: "linux",
        memoryMb: 500,
        heapUsedMb: 118,
        heapTotalMb: 128,
        externalMb: 10,
      },
    },
    null,
    512,
  );
  assert.equal(critMem.tone, "critical");
});

test("computeTopAnimeBars, computeLanguageDistribution, and computeBotFleetSummary normalize cleanly", () => {
  const bars = computeTopAnimeBars([
    { animeId: "1", title: "Solo Leveling", views: 400, uniqueProfiles: 120 },
    { animeId: "2", title: "Frieren", views: 200, uniqueProfiles: 80 },
  ]);
  assert.equal(bars.length, 2);
  assert.equal(bars[0]?.pct, 100);
  assert.equal(bars[1]?.pct, 50);

  const langs = computeLanguageDistribution([
    { language: "VOSTFR", count: 300 },
    { language: "VF", count: 100 },
  ]);
  assert.equal(langs[0]?.pct, 75);
  assert.equal(langs[1]?.pct, 25);

  const fleet = computeBotFleetSummary(null, 7);
  assert.equal(fleet.total, 7);
  assert.equal(fleet.scorePct, 100);
});
