import { describe, expect, it } from "vitest";
import {
  ADMIN_DOMAINS,
  ADMIN_FEATURES,
  ADMIN_PRESETS,
  applyAdminPreset,
  buildCsvDocument,
  computeDerivedSiteMetrics,
  computeLatencyPercentiles,
  countAdminFeatures,
  decodeDiscordSnowflake,
  diffFeatureConfigs,
  filterAdminFeatures,
  getDefaultFeatureValues,
  validateFeaturePatch,
} from "./admin-features";

describe("admin-features catalog (300 features)", () => {
  it("contains exactly 300 unique features distributed evenly across 12 domains", () => {
    expect(countAdminFeatures()).toBe(300);
    expect(ADMIN_FEATURES).toHaveLength(300);
    expect(ADMIN_DOMAINS).toHaveLength(12);

    const ids = new Set(ADMIN_FEATURES.map((f) => f.id));
    const keys = new Set(ADMIN_FEATURES.map((f) => f.key));
    expect(ids.size).toBe(300);
    expect(keys.size).toBe(300);

    for (const domain of ADMIN_DOMAINS) {
      const domainItems = ADMIN_FEATURES.filter((f) => f.domain === domain.id);
      expect(domainItems).toHaveLength(25);
    }
  });

  it("ensures every select option, number range, and action kind is valid", () => {
    for (const feature of ADMIN_FEATURES) {
      if (feature.kind === "select") {
        expect(feature.options?.length).toBeGreaterThanOrEqual(2);
        const allowed = feature.options?.map((o) => o.value) ?? [];
        expect(allowed).toContain(String(feature.defaultValue));
      }
      if (feature.kind === "number") {
        expect(typeof feature.defaultValue).toBe("number");
        if (feature.min !== undefined) {
          expect(Number(feature.defaultValue)).toBeGreaterThanOrEqual(feature.min);
        }
        if (feature.max !== undefined) {
          expect(Number(feature.defaultValue)).toBeLessThanOrEqual(feature.max);
        }
      }
      if (feature.kind === "action") {
        expect(feature.actionKind).toBeTruthy();
      }
    }
  });

  it("validates feature patches with strict RBAC and bounds clamping", () => {
    const staffAttempt = validateFeaturePatch(
      {
        overview_auto_refresh: false, // staff-allowed
        overview_refresh_interval_sec: 9999, // clamped to 600
        accounts_allow_new_signups: false, // founder-only!
        non_existent_key: true,
      },
      false,
    );
    expect(staffAttempt.validPatch).toEqual({
      overview_auto_refresh: false,
      overview_refresh_interval_sec: 600,
    });
    expect(staffAttempt.rejected).toHaveLength(2);
    expect(staffAttempt.rejected.some((r) => r.key === "accounts_allow_new_signups")).toBe(true);

    const founderAttempt = validateFeaturePatch(
      {
        accounts_allow_new_signups: false,
        overview_default_period: "invalid_period",
      },
      true,
    );
    expect(founderAttempt.validPatch).toEqual({ accounts_allow_new_signups: false });
    expect(founderAttempt.rejected).toHaveLength(1);
  });

  it("applies presets and computes diffs cleanly", () => {
    const defaults = getDefaultFeatureValues();
    expect(diffFeatureConfigs(defaults)).toHaveLength(0);

    const highSec = applyAdminPreset("high_security", defaults);
    const diffs = diffFeatureConfigs(highSec);
    expect(diffs.length).toBeGreaterThan(0);
    expect(highSec["mod_escalation_level"]).toBe("strict");

    const reset = applyAdminPreset("defaults", highSec);
    expect(diffFeatureConfigs(reset)).toHaveLength(0);
    expect(ADMIN_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it("filters features by query, domain, kind, and modified state", () => {
    const defaults = getDefaultFeatureValues();
    const modified = { ...defaults, overview_auto_refresh: false };

    expect(
      filterAdminFeatures(ADMIN_FEATURES, { domain: "ai", kind: "toggle" }).every(
        (f) => f.domain === "ai" && f.kind === "toggle",
      ),
    ).toBe(true);

    expect(filterAdminFeatures(ADMIN_FEATURES, { query: "F002" })).toHaveLength(1);
    expect(
      filterAdminFeatures(ADMIN_FEATURES, { modifiedOnly: true, values: modified }),
    ).toHaveLength(1);
  });

  it("computes latency percentiles, decodes Discord snowflakes, and builds formula-safe CSV", () => {
    const p = computeLatencyPercentiles([120, 45, 300, 90, 210, 500, 80, 150, 95, 110]);
    expect(p.min).toBe(45);
    expect(p.max).toBe(500);
    expect(p.p50).toBe(110);
    expect(p.p95).toBe(500);
    expect(p.count).toBe(10);

    const snow = decodeDiscordSnowflake("1409981197043372164");
    expect(snow.valid).toBe(true);
    expect(snow.createdAt).toBeTruthy();
    expect(decodeDiscordSnowflake("not-an-id").valid).toBe(false);

    const csv = buildCsvDocument(["Name", "Note"], [["=CMD()", 'Hello, "World"']]);
    expect(csv).toContain("'=CMD()");
    expect(csv).toContain('"Hello, ""World"""');

    const metrics = computeDerivedSiteMetrics({
      users: 100,
      banned: 5,
      active24h: 25,
      staff: 4,
      profiles: 160,
      history: 850,
      list: 420,
    });
    expect(metrics.active24hRatePct).toBe(25);
    expect(metrics.banRatePct).toBe(5);
    expect(metrics.avgProfilesPerUser).toBe(1.6);
  });
});
