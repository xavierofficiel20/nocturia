import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleAdminRoutes,
  OWNER_DISCORD_ID,
  resetAdminRuntimeStateForTests,
} from "./admin.routes";

const mockGetSessionFromRequest = vi.fn();

vi.mock("./auth.server", () => ({
  getSessionFromRequest: (req: Request) => mockGetSessionFromRequest(req),
}));

describe("admin.routes RBAC and new dashboard endpoints", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    resetAdminRuntimeStateForTests();
    mockGetSessionFromRequest.mockReset();
    mockGetSessionFromRequest.mockImplementation((req: Request) => {
      const id = req.headers.get("x-test-discord-id");
      if (!id) return null;
      return {
        discordId: id,
        username: id === OWNER_DISCORD_ID ? "FounderTest" : "RegularUser",
        avatar: null,
        iat: Date.now(),
        exp: Date.now() + 60_000,
      };
    });
  });

  function makeAuthRequest(url: string, discordId: string, init: RequestInit = {}) {
    return new Request(url, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        "x-test-discord-id": discordId,
      },
    });
  }

  it("rejects unauthenticated requests across all protected admin endpoints with 403", async () => {
    const paths = [
      ["GET", "http://localhost:3000/api/admin/stats"],
      ["GET", "http://localhost:3000/api/admin/analytics"],
      ["GET", "http://localhost:3000/api/admin/config"],
      ["PUT", "http://localhost:3000/api/admin/config"],
      ["POST", "http://localhost:3000/api/admin/config/preset"],
      ["GET", "http://localhost:3000/api/admin/audit"],
      ["DELETE", "http://localhost:3000/api/admin/audit"],
      ["GET", "http://localhost:3000/api/admin/logs"],
      ["DELETE", "http://localhost:3000/api/admin/logs"],
      ["POST", "http://localhost:3000/api/admin/bulk"],
    ] as const;

    for (const [method, url] of paths) {
      const res = await handleAdminRoutes(new Request(url, { method }));
      expect(res?.status).toBe(403);
    }
  });

  it("rejects regular non-admin users with 403", async () => {
    const req = makeAuthRequest("http://localhost:3000/api/admin/analytics", "123456789012345678");
    const res = await handleAdminRoutes(req);
    expect(res?.status).toBe(403);
  });

  it("allows founder to read analytics, update 300-feature config, apply presets, read audit logs, and manage site logs", async () => {
    const analyticsRes = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/analytics?days=14", OWNER_DISCORD_ID),
    );
    expect(analyticsRes?.status).toBe(200);
    const analyticsData = await analyticsRes?.json();
    expect(analyticsData.ok).toBe(true);
    expect(analyticsData.days).toBe(14);
    expect(analyticsData.timeline).toHaveLength(14);

    const configGet = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/config", OWNER_DISCORD_ID),
    );
    expect(configGet?.status).toBe(200);
    const configData = await configGet?.json();
    expect(configData.totalFeatures).toBe(300);
    expect(configData.modifiedCount).toBe(0);

    const configPut = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/config", OWNER_DISCORD_ID, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patch: { overview_refresh_interval_sec: 30, analytics_chart_mode: "bar" },
        }),
      }),
    );
    expect(configPut?.status).toBe(200);
    const putData = await configPut?.json();
    expect(putData.appliedCount).toBe(2);
    expect(putData.modifiedCount).toBe(2);

    const presetRes = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/config/preset", OWNER_DISCORD_ID, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presetId: "high_security" }),
      }),
    );
    expect(presetRes?.status).toBe(200);
    const presetData = await presetRes?.json();
    expect(presetData.values.mod_escalation_level).toBe("strict");

    const auditRes = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/audit", OWNER_DISCORD_ID),
    );
    expect(auditRes?.status).toBe(200);
    const auditData = await auditRes?.json();
    expect(auditData.entries.length).toBeGreaterThanOrEqual(2);

    const logsRes = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/logs", OWNER_DISCORD_ID),
    );
    expect(logsRes?.status).toBe(200);
    const logsData = await logsRes?.json();
    expect(logsData.ok).toBe(true);
    expect(logsData.logs.length).toBeGreaterThanOrEqual(2);

    const clearLogsRes = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/logs", OWNER_DISCORD_ID, {
        method: "DELETE",
      }),
    );
    expect(clearLogsRes?.status).toBe(200);
  });

  it("validates bulk payloads and rejects oversized batches", async () => {
    const oversizedIds = Array.from({ length: 55 }, (_, i) => String(100000000000000000 + i));
    const res = await handleAdminRoutes(
      makeAuthRequest("http://localhost:3000/api/admin/bulk", OWNER_DISCORD_ID, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "kick", discordIds: oversizedIds }),
      }),
    );
    expect(res?.status).toBe(400);
  });
});
