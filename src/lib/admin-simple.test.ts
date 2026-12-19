import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterAdminMembers, summarizeAdminHealth } from "./admin-simple";
import type { AdminUserRow, HealthPayload, SiteStatusState } from "@/components/admin/admin-types";

const sampleUsers: AdminUserRow[] = [
  {
    discordId: "1001",
    username: "FounderOne",
    avatar: null,
    role: "founder",
    isOwner: true,
    discordCreatedAt: null,
    createdAt: null,
    lastLoginAt: null,
    isBanned: false,
    banReason: null,
    bannedAt: null,
    profilesCount: 2,
    historyCount: 10,
    watchListCount: 5,
    lastWatched: null,
  },
  {
    discordId: "1002",
    username: "KiritoTest",
    avatar: null,
    role: "user",
    isOwner: false,
    discordCreatedAt: null,
    createdAt: null,
    lastLoginAt: null,
    isBanned: true,
    banReason: "Spam",
    bannedAt: "2026-12-01T00:00:00.000Z",
    profilesCount: 1,
    historyCount: 3,
    watchListCount: 2,
    lastWatched: null,
  },
];

const openSite: SiteStatusState = {
  isLocked: false,
  reasonType: "maintenance",
  reasonTitle: "",
  reasonMessage: "",
};

const healthyPayload: HealthPayload = {
  ok: true,
  checkedAt: "2026-12-19T00:00:00.000Z",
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
      ok: true,
      status: 200,
      latency: 120,
      stats: { samples: 1, avg: 120, min: 120, p50: 120, p95: 120, max: 120, uptime: 100 },
      history: [120],
    },
  ],
  server: {
    uptimeSeconds: 3600,
    node: "v22",
    platform: "linux",
    memoryMb: 120,
    heapUsedMb: 60,
    heapTotalMb: 90,
    externalMb: 10,
  },
};

describe("admin-simple", () => {
  it("filters members by search query and category", () => {
    assert.equal(filterAdminMembers(sampleUsers, "", "all").length, 2);
    assert.equal(filterAdminMembers(sampleUsers, "", "banned").length, 1);
    assert.equal(filterAdminMembers(sampleUsers, "", "staff")[0]?.username, "FounderOne");
    assert.equal(filterAdminMembers(sampleUsers, "kirito", "all")[0]?.discordId, "1002");
  });

  it("summarizes healthy, degraded, and locked states accurately", () => {
    const ok = summarizeAdminHealth(healthyPayload, openSite);
    assert.equal(ok.tone, "ok");
    assert.equal(ok.label, "Tout fonctionne");
    assert.equal(ok.healthyServices, 2);
    assert.equal(ok.avgLatencyMs, 80);

    const locked = summarizeAdminHealth(healthyPayload, { ...openSite, isLocked: true });
    assert.equal(locked.tone, "locked");
    assert.equal(locked.label, "Site verrouillé");

    const degraded = summarizeAdminHealth(
      {
        ...healthyPayload,
        services: [{ ...healthyPayload.services[0]!, ok: false }],
      },
      openSite,
    );
    assert.equal(degraded.tone, "warn");
    assert.equal(degraded.healthyServices, 1);
  });
});
