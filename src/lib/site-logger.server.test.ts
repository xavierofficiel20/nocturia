import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearSiteActivityLogs,
  logSiteActivity,
  readSiteActivityLogs,
  resetSiteLogsForTests,
  sanitizeLogMetadata,
} from "./site-logger.server";

const h = vi.hoisted(() => ({
  client: null as null | Record<string, unknown>,
}));

vi.mock("./supabase.server", () => ({
  getOptionalSupabaseServer: () => h.client,
}));

describe("site-logger.server", () => {
  beforeEach(() => {
    h.client = null;
    resetSiteLogsForTests();
  });

  it("strips sensitive keys from log metadata", () => {
    const clean = sanitizeLogMetadata({
      animeId: 42,
      token: "secret-abc",
      apiKey: "nvapi-123",
      cookie: "session=xyz",
      provider: "nvidia",
    });
    expect(clean).toEqual({ animeId: 42, provider: "nvidia" });
  });

  it("logs to memory fallback, filters by category/level/query, and clears cleanly", async () => {
    logSiteActivity({
      category: "auth",
      level: "success",
      eventType: "auth:login",
      userId: "111",
      username: "Kirito",
      details: "Connexion réussie",
    });
    logSiteActivity({
      category: "ai",
      level: "error",
      eventType: "ai:error",
      userId: "222",
      username: "Asuna",
      details: "Timeout NVIDIA Build",
    });

    const all = await readSiteActivityLogs();
    expect(all.source).toBe("memory");
    expect(all.logs).toHaveLength(2);

    const onlyErrors = await readSiteActivityLogs({ category: "ai", level: "error", q: "nvidia" });
    expect(onlyErrors.logs).toHaveLength(1);
    expect(onlyErrors.logs[0]?.eventType).toBe("ai:error");

    const cleared = await clearSiteActivityLogs();
    expect(cleared).toBe(2);
    const empty = await readSiteActivityLogs();
    expect(empty.logs).toHaveLength(0);
  });

  it("persists inserts and reads from Supabase when configured", async () => {
    const insertedRows: Array<Record<string, unknown>> = [];
    const storedRows = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        category: "watch",
        level: "info",
        event_type: "watch:progress",
        user_id: "1409981197043372164",
        username: "Owner",
        path: "/api/watch/progress",
        method: "POST",
        status_code: 200,
        details: "Lecture Solo Leveling S1E4",
        metadata: { animeId: 1 },
        created_at: "2026-12-13T12:00:00.000Z",
      },
    ];

    const queryBuilder = {
      select: vi.fn(() => queryBuilder),
      order: vi.fn(() => queryBuilder),
      limit: vi.fn(() => queryBuilder),
      eq: vi.fn(() => queryBuilder),
      neq: vi.fn(async () => ({ error: null })),
      insert: vi.fn(async (row: Record<string, unknown>) => {
        insertedRows.push(row);
        return { error: null };
      }),
      then: (resolve: (val: unknown) => void) =>
        Promise.resolve({ data: storedRows, count: storedRows.length, error: null }).then(resolve),
    };

    h.client = {
      from: vi.fn(() => queryBuilder),
    };

    logSiteActivity({
      category: "watch",
      level: "info",
      eventType: "watch:progress",
      userId: "1409981197043372164",
      username: "Owner",
      details: "Lecture Solo Leveling S1E4",
      metadata: { animeId: 1, token: "should-strip" },
    });

    await new Promise((r) => setTimeout(r, 10));
    expect(insertedRows).toHaveLength(1);
    expect(insertedRows[0]?.["metadata"]).toEqual({ animeId: 1 });

    const res = await readSiteActivityLogs({ category: "watch" });
    expect(res.source).toBe("supabase");
    expect(res.logs).toHaveLength(1);
    expect(res.logs[0]?.eventType).toBe("watch:progress");
  });
});
