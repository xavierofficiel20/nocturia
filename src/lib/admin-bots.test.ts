import assert from "node:assert/strict";
import { test } from "vitest";
import {
  ADMIN_BOT_DEFINITIONS,
  ADMIN_BOT_IDS,
  analyzeSecurityActivityLogs,
  computeAdminBotsTotals,
  createInitialBotReports,
  evaluateApiWatchdogServices,
  evaluateSeoFilesAudit,
  isValidAdminBotId,
} from "./admin-bots";
import type { SiteActivityLogEntry } from "./admin-features";

test("defines exactly 7 distinct specialized verification bots", () => {
  assert.equal(ADMIN_BOT_DEFINITIONS.length, 7);
  assert.equal(ADMIN_BOT_IDS.length, 7);
  const uniqueIds = new Set(ADMIN_BOT_DEFINITIONS.map((d) => d.id));
  assert.equal(uniqueIds.size, 7);
  assert.equal(isValidAdminBotId("security_audit"), true);
  assert.equal(isValidAdminBotId("unknown_bot"), false);
});

test("security audit bot detects SQLi, XSS, path traversal, and missing SESSION_SECRET", () => {
  const logs: SiteActivityLogEntry[] = [
    {
      id: "1",
      createdAt: new Date().toISOString(),
      category: "admin",
      level: "warning",
      eventType: "admin:unauthorized_probe",
      userId: "555",
      username: "attacker",
      path: "/api/admin/users?q=' UNION SELECT * FROM users--",
      method: "GET",
      statusCode: 403,
      details: "Probe SQLi",
      metadata: {},
    },
    {
      id: "2",
      createdAt: new Date().toISOString(),
      category: "error",
      level: "error",
      eventType: "http:error",
      userId: null,
      username: null,
      path: "/search?q=<script>alert(1)</script>",
      method: "GET",
      statusCode: 400,
      details: "XSS payload",
      metadata: {},
    },
    {
      id: "3",
      createdAt: new Date().toISOString(),
      category: "error",
      level: "warning",
      eventType: "http:404",
      userId: null,
      username: null,
      path: "/../../.env",
      method: "GET",
      statusCode: 404,
      details: "Path traversal",
      metadata: {},
    },
  ];

  const report = analyzeSecurityActivityLogs(logs, {
    hasSessionSecret: false,
    sessionSecretStrong: false,
    hasSupabase: true,
    hasDiscordOAuth: true,
    siteLocked: false,
    aiRequireAuth: false,
  });

  assert.equal(report.status, "critical");
  assert.equal(report.metrics["Alertes SQLi/XSS"], 2);
  assert.ok(report.findings.some((f) => f.id === "sec_env_session_missing"));
  assert.ok(report.findings.some((f) => f.title.includes("SQL Injection")));
  assert.ok(report.findings.some((f) => f.title.includes("XSS")));
  assert.ok(report.findings.some((f) => f.title.includes("Path Traversal")));
});

test("SEO audit bot validates sitemap.xml, robots.txt, and Google Search Console file", () => {
  const validSitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset>${Array.from({ length: 15 }, (_, i) => `<url><loc>https://nocturia.app/anime/${i + 1}</loc></url>`).join("")}</urlset>`;
  const okAudit = evaluateSeoFilesAudit({
    sitemapXml: validSitemap,
    robotsTxt: "User-agent: *\nAllow: /\nSitemap: https://nocturia.app/sitemap.xml\n",
    googleVerificationHtml: "google-site-verification: google9320e6ab5f5bb3bc.html",
    googleVerificationFilename: "google9320e6ab5f5bb3bc.html",
  });

  assert.equal(okAudit.status, "ok");
  assert.equal(okAudit.metrics["URLs Sitemap"], 15);
  assert.equal(okAudit.findings.length, 0);

  const brokenAudit = evaluateSeoFilesAudit({
    sitemapXml: null,
    robotsTxt: "User-agent: *\nDisallow: /\n",
    googleVerificationHtml: null,
    googleVerificationFilename: "google9320e6ab5f5bb3bc.html",
  });

  assert.equal(brokenAudit.status, "critical");
  assert.ok(brokenAudit.findings.some((f) => f.id === "seo_sitemap_missing"));
  assert.ok(brokenAudit.findings.some((f) => f.id === "seo_robots_disallow_all"));
});

test("API watchdog bot flags offline critical services and slow latencies (>1500ms)", () => {
  const report = evaluateApiWatchdogServices(
    [
      { key: "anilist", name: "AniList", ok: false, status: 503, latency: 410, error: "HTTP 503" },
      { key: "jikan", name: "Jikan", ok: true, status: 200, latency: 1850 },
    ],
    { key: "database", name: "Supabase DB", ok: true, status: 200, latency: 45, configured: true },
    ["groq"],
  );

  assert.equal(report.status, "critical");
  assert.equal(report.metrics["Hors ligne"], 1);
  assert.equal(report.metrics["Lents (>1.5s)"], 1);
  assert.ok(report.findings.some((f) => f.id === "wd_down_anilist" && f.severity === "critical"));
  assert.ok(report.findings.some((f) => f.id === "wd_slow_jikan" && f.severity === "warning"));
});

test("computeAdminBotsTotals aggregates statuses across all 7 bots", () => {
  const reports = createInitialBotReports();
  reports.moderation.status = "ok";
  reports.security_audit.status = "warning";
  reports.api_watchdog.status = "critical";

  const totals = computeAdminBotsTotals(reports);
  assert.equal(totals.totalBots, 7);
  assert.equal(totals.okCount, 1);
  assert.equal(totals.warningCount, 1);
  assert.equal(totals.criticalCount, 1);
  assert.equal(totals.idleCount, 4);
});
