import { test } from "vitest";
import assert from "node:assert/strict";
import {
  DEFAULT_MODERATION_CONFIG,
  HOUR_MS,
  DAY_MS,
  evaluateUserBehavior,
  formatDurationLabel,
  formatRemainingTime,
  formatTimedBanReason,
  isTimedSuspensionExpired,
  parseTimedSuspension,
  sanitizeModerationConfig,
  type ModerationBotConfig,
  type ModerationUserInput,
} from "./moderation-bot";
import { OWNER_DISCORD_ID, type SiteActivityLogEntry } from "./admin-features";

const NOW = Date.parse("2026-12-14T12:00:00.000Z");

function makeLog(overrides: Partial<SiteActivityLogEntry>): SiteActivityLogEntry {
  return {
    id: `log_${Math.random().toString(36).slice(2)}`,
    createdAt: new Date(NOW - 60_000).toISOString(),
    category: "watch",
    level: "info",
    eventType: "watch:progress",
    userId: "999999999999999999",
    username: "regular_user",
    path: "/api/watch",
    method: "POST",
    statusCode: 200,
    details: "Lecture épisode",
    metadata: {},
    ...overrides,
  };
}

function makeUser(overrides: Partial<ModerationUserInput> = {}): ModerationUserInput {
  return {
    discordId: "999999999999999999",
    username: "anime_fan_42",
    avatar: null,
    role: "user",
    discordCreatedAt: "2022-05-01T00:00:00.000Z",
    createdAt: "2025-01-10T00:00:00.000Z",
    lastLoginAt: new Date(NOW - 5 * 60_000).toISOString(),
    isBanned: false,
    profilesCount: 2,
    historyCount: 18,
    watchListCount: 12,
    priorOffenses: 0,
    logs: [],
    ...overrides,
  };
}

test("normal user with routine activity receives score 0 and is not flagged", () => {
  const user = makeUser({
    logs: [makeLog({}), makeLog({ createdAt: new Date(NOW - 120_000).toISOString() })],
  });
  const result = evaluateUserBehavior(user, DEFAULT_MODERATION_CONFIG, NOW);
  assert.equal(result.riskScore, 0);
  assert.equal(result.severity, "low");
  assert.equal(result.shouldFlag, false);
  assert.equal(result.shouldSuspend, false);
  assert.equal(result.recommendedDurationMs, null);
});

test("owner, founder, and whitelisted accounts are strictly protected while staff accounts ARE evaluated and auto-suspendable", () => {
  const probeLogsFor = (uid: string) =>
    Array.from({ length: 5 }, (_, idx) =>
      makeLog({
        userId: uid,
        category: "admin",
        level: "warning",
        path: "/api/admin/users",
        statusCode: 403,
        createdAt: new Date(NOW - idx * 10_000).toISOString(),
      }),
    );

  const ownerRes = evaluateUserBehavior(
    makeUser({
      discordId: OWNER_DISCORD_ID,
      username: "https://discord.gg/spam",
      role: "user",
      logs: probeLogsFor(OWNER_DISCORD_ID),
    }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );
  assert.equal(ownerRes.protectedReason, "owner");
  assert.equal(ownerRes.shouldSuspend, false);
  assert.equal(ownerRes.riskScore, 0);

  const founderRes = evaluateUserBehavior(
    makeUser({
      discordId: "333333333333333333",
      username: "https://discord.gg/spam",
      role: "founder",
      logs: probeLogsFor("333333333333333333"),
    }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );
  assert.equal(founderRes.protectedReason, "founder");
  assert.equal(founderRes.shouldSuspend, false);
  assert.equal(founderRes.riskScore, 0);

  // Staff accounts MUST now be analyzed and auto-suspended just like regular members
  const staffId = "111111111111111111";
  const staffRes = evaluateUserBehavior(
    makeUser({
      discordId: staffId,
      username: "rogue_staff_member",
      role: "staff",
      logs: probeLogsFor(staffId),
    }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );
  assert.equal(staffRes.protectedReason, null);
  assert.equal(staffRes.shouldFlag, true);
  assert.equal(staffRes.shouldSuspend, true);
  assert.ok(staffRes.riskScore >= 56);
  assert.ok(staffRes.recommendedDurationMs !== null);

  const wlConfig: ModerationBotConfig = {
    ...DEFAULT_MODERATION_CONFIG,
    whitelistUserIds: ["222222222222222222"],
  };
  const wlRes = evaluateUserBehavior(
    makeUser({
      discordId: "222222222222222222",
      username: "https://discord.gg/promo",
      role: "user",
    }),
    wlConfig,
    NOW,
  );
  assert.equal(wlRes.protectedReason, "whitelist");
  assert.equal(wlRes.shouldSuspend, false);
});

test("unauthorized admin probes combined with burst activity trigger auto-suspension with adaptive duration", () => {
  const userId = "777777777777777777";
  const logs: SiteActivityLogEntry[] = [
    ...Array.from({ length: 4 }, (_, i) =>
      makeLog({
        userId,
        category: "admin",
        level: "error",
        path: "/api/admin/config",
        statusCode: 403,
        createdAt: new Date(NOW - i * 30_000).toISOString(),
      }),
    ),
    ...Array.from({ length: 30 }, (_, i) =>
      makeLog({
        userId,
        createdAt: new Date(NOW - i * 5_000).toISOString(),
      }),
    ),
  ];

  const evalResult = evaluateUserBehavior(
    makeUser({ discordId: userId, username: "scanner_bot", logs }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );

  assert.equal(evalResult.shouldFlag, true);
  assert.equal(evalResult.shouldSuspend, true);
  assert.equal(evalResult.severity, "critical");
  assert.ok(evalResult.riskScore >= 80);
  assert.ok(evalResult.signals.some((s) => s.code === "admin_probe"));
  assert.ok(evalResult.signals.some((s) => s.code === "activity_burst"));
  assert.equal(evalResult.recommendedDurationMs, 72 * HOUR_MS);
  assert.equal(evalResult.recommendedDurationLabel, "3 jours");
});

test("repeat offenses escalate suspension duration and critical repeat probes reach permanent", () => {
  const userId = "888888888888888888";
  const logs: SiteActivityLogEntry[] = Array.from({ length: 4 }, (_, i) =>
    makeLog({
      userId,
      category: "admin",
      level: "error",
      path: "/api/admin/users/ban",
      statusCode: 403,
      createdAt: new Date(NOW - i * 20_000).toISOString(),
    }),
  );

  const firstOffense = evaluateUserBehavior(
    makeUser({ discordId: userId, priorOffenses: 0, logs }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );
  const secondOffense = evaluateUserBehavior(
    makeUser({ discordId: userId, priorOffenses: 1, logs }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );
  const fourthOffense = evaluateUserBehavior(
    makeUser({ discordId: userId, priorOffenses: 3, logs }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );

  assert.ok((secondOffense.recommendedDurationMs ?? 0) > (firstOffense.recommendedDurationMs ?? 0));
  assert.equal(fourthOffense.recommendedDurationMs, 0);
  assert.equal(fourthOffense.recommendedDurationLabel, "Permanente");
});

test("suspicious username + brand-new Discord account triggers flagging and suspension", () => {
  const freshUser = makeUser({
    discordId: "666666666666666666",
    username: "discord.gg/freenitro-promo",
    discordCreatedAt: new Date(NOW - 2 * DAY_MS).toISOString(),
    logs: [],
  });
  const res = evaluateUserBehavior(freshUser, DEFAULT_MODERATION_CONFIG, NOW);
  assert.equal(res.shouldFlag, true);
  assert.equal(res.shouldSuspend, true);
  assert.ok(res.signals.some((s) => s.code === "suspicious_username"));
  assert.ok(res.signals.some((s) => s.code === "new_account_velocity"));
});

test("alert-only mode (autoSuspend: false) flags without suspending", () => {
  const userId = "555555555555555555";
  const logs = Array.from({ length: 4 }, (_, i) =>
    makeLog({
      userId,
      path: "/api/admin/audit",
      statusCode: 403,
      createdAt: new Date(NOW - i * 15_000).toISOString(),
    }),
  );

  const res = evaluateUserBehavior(
    makeUser({ discordId: userId, logs }),
    { ...DEFAULT_MODERATION_CONFIG, autoSuspend: false },
    NOW,
  );
  assert.equal(res.shouldFlag, true);
  assert.equal(res.shouldSuspend, false);
  assert.ok(res.recommendedDurationMs !== null);
});

test("sensitivity presets change detection thresholds predictably", () => {
  const userId = "444444444444444444";
  const logs = Array.from({ length: 18 }, (_, i) =>
    makeLog({ userId, createdAt: new Date(NOW - i * 10_000).toISOString() }),
  );
  const user = makeUser({ discordId: userId, logs });

  const strictRes = evaluateUserBehavior(
    user,
    { ...DEFAULT_MODERATION_CONFIG, sensitivity: "strict" },
    NOW,
  );
  const lenientRes = evaluateUserBehavior(
    user,
    { ...DEFAULT_MODERATION_CONFIG, sensitivity: "lenient" },
    NOW,
  );
  assert.ok(strictRes.riskScore > lenientRes.riskScore);
  assert.equal(strictRes.shouldFlag, true);
  assert.equal(lenientRes.shouldFlag, false);
});

test("timed suspension formatting, parsing, expiration and remaining time helpers", () => {
  const expiresAt = new Date(NOW + 24 * HOUR_MS).toISOString();
  const formatted = formatTimedBanReason(
    "Rafale d'activité anormale · Abus de requêtes",
    24 * HOUR_MS,
    expiresAt,
  );

  const parsed = parseTimedSuspension(formatted);
  assert.equal(parsed.isBotSuspension, true);
  assert.equal(parsed.durationLabel, "24 heures");
  assert.equal(parsed.expiresAt, expiresAt);
  assert.equal(parsed.cleanReason, "Rafale d'activité anormale · Abus de requêtes");

  assert.equal(isTimedSuspensionExpired(formatted, NOW + 12 * HOUR_MS), false);
  assert.equal(isTimedSuspensionExpired(formatted, NOW + 24 * HOUR_MS + 1000), true);
  assert.equal(formatRemainingTime(expiresAt, NOW), "1j");
  assert.equal(formatRemainingTime(expiresAt, NOW + 23 * HOUR_MS + 30 * 60_000), "30 min");
  assert.equal(formatDurationLabel(0), "Permanente");
});

test("sanitizeModerationConfig filters invalid whitelist IDs and clamps maxAutoDurationHours", () => {
  const cleaned = sanitizeModerationConfig({
    enabled: true,
    autoSuspend: false,
    sensitivity: "strict",
    whitelistUserIds: ["123456789012345678", "not-a-discord-id", "<script>", "123456789012345678"],
    maxAutoDurationHours: 99999,
  });
  assert.deepEqual(cleaned.whitelistUserIds, ["123456789012345678"]);
  assert.equal(cleaned.maxAutoDurationHours, 720);
});

test("server moderation workflow scans logs, auto-suspends offender, creates unread alert, and supports lift/false-positive/config", async () => {
  const { handleAdminRoutes, resetAdminRuntimeStateForTests } = await import("./admin.routes");
  const { logSiteActivity } = await import("./site-logger.server");
  const {
    applyModerationAlertAction,
    getModerationBotState,
    markAllModerationAlertsRead,
    runModerationScan,
    updateModerationBotConfig,
  } = await import("./moderation-bot.server");

  resetAdminRuntimeStateForTests();

  // 1. Unauthenticated requests to all moderation endpoints MUST be rejected with 403
  const protectedEndpoints: Array<[string, string]> = [
    ["GET", "http://localhost:3000/api/admin/moderation"],
    ["POST", "http://localhost:3000/api/admin/moderation/scan"],
    ["PATCH", "http://localhost:3000/api/admin/moderation/config"],
    ["POST", "http://localhost:3000/api/admin/moderation/alerts/read-all"],
    ["POST", "http://localhost:3000/api/admin/moderation/alerts/action"],
    ["POST", "http://localhost:3000/api/admin/moderation/suspend"],
  ];
  for (const [method, url] of protectedEndpoints) {
    const res = await handleAdminRoutes(new Request(url, { method }));
    assert.equal(res?.status, 403, `Expected 403 for ${method} ${url}`);
  }

  // 2. Inject suspicious activity logs for a non-admin member
  const suspectId = "777777777777777778";
  for (let i = 0; i < 4; i += 1) {
    logSiteActivity({
      category: "admin",
      level: "warning",
      eventType: "admin:unauthorized_probe",
      userId: suspectId,
      username: "probe_attacker",
      path: "/api/admin/users",
      method: "GET",
      statusCode: 403,
      details: "Tentative non autorisée",
    });
  }

  // 3. Run full scan -> offender is flagged, auto-suspended, and an unread alert is created
  const scanRes = await runModerationScan({ trigger: "manual", actorName: "Founder" });
  assert.equal(scanRes.summary.flaggedCount, 1);
  assert.equal(scanRes.summary.suspendedCount, 1);
  assert.equal(scanRes.summary.newAlertsCount, 1);
  assert.equal(scanRes.state.stats.unreadAlerts, 1);
  assert.equal(scanRes.state.stats.activeSuspensions, 1);
  const createdAlert = scanRes.state.alerts[0];
  assert.ok(createdAlert);
  assert.equal(createdAlert.discordId, suspectId);
  assert.equal(createdAlert.actionTaken, "suspended");
  assert.equal(createdAlert.read, false);

  // 4. Mark all alerts read
  const readRes = await markAllModerationAlertsRead("Founder");
  assert.equal(readRes.updated, 1);
  assert.equal(readRes.state.stats.unreadAlerts, 0);

  // 5. Mark false positive + whitelist -> lifts suspension and adds to whitelist
  const fpRes = await applyModerationAlertAction({
    alertId: createdAlert.id,
    action: "false_positive",
    actorName: "Founder",
    actorId: OWNER_DISCORD_ID,
    addToWhitelist: true,
  });
  assert.equal(fpRes.ok, true);
  if (fpRes.ok) {
    assert.equal(fpRes.state.stats.activeSuspensions, 0);
    assert.equal(fpRes.state.stats.falsePositives, 1);
    assert.ok(fpRes.state.config.whitelistUserIds.includes(suspectId));
  }

  // 6. Update config to strict & verify persisted in state
  const updatedState = await updateModerationBotConfig(
    { sensitivity: "strict", autoSuspend: false },
    "Founder",
  );
  assert.equal(updatedState.config.sensitivity, "strict");
  assert.equal(updatedState.config.autoSuspend, false);

  const fetched = await getModerationBotState();
  assert.equal(fetched.config.sensitivity, "strict");
});

test("manual admin suspensions parse timed prefixes and unsuspendUserFromModeration clears active suspensions and shield", async () => {
  const { resetAdminRuntimeStateForTests } = await import("./admin.routes");
  const {
    clearModerationSuspensionsForUser,
    getModerationBotState,
    recordManualAdminSuspension,
    unsuspendUserFromModeration,
  } = await import("./moderation-bot.server");
  const { registerBanShield, listBanShieldRecords } = await import("./ip-ban.server");

  resetAdminRuntimeStateForTests();

  const targetId = "444444444444444449";
  const nowMs = Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + 24 * HOUR_MS).toISOString();
  const adminFormatted = formatTimedBanReason(
    "Non-respect du règlement",
    24 * HOUR_MS,
    expiresAt,
    "Administration",
  );
  const parsedAdmin = parseTimedSuspension(adminFormatted);
  assert.equal(parsedAdmin.isBotSuspension, true);
  assert.equal(parsedAdmin.durationLabel, "24 heures");
  assert.equal(parsedAdmin.expiresAt, expiresAt);
  assert.equal(parsedAdmin.cleanReason, "Non-respect du règlement");

  await registerBanShield({
    discordId: targetId,
    username: "manual_target",
    ips: ["203.0.113.55"],
    reason: "Non-respect du règlement",
    bannedBy: "Founder",
    startedAt,
    expiresAt,
    durationLabel: "24 heures",
  });
  await recordManualAdminSuspension({
    discordId: targetId,
    username: "manual_target",
    durationMs: 24 * HOUR_MS,
    startedAt,
    expiresAt,
    durationLabel: "24 heures",
    reason: "Non-respect du règlement",
    actorName: "Founder",
  });

  let modState = await getModerationBotState();
  assert.equal(modState.activeSuspensions.length, 1);
  assert.equal((await listBanShieldRecords()).records.length, 1);

  const unsuspendRes = await unsuspendUserFromModeration({
    discordId: targetId,
    actorName: "Founder",
  });
  assert.equal(unsuspendRes.ok, true);

  modState = await getModerationBotState();
  assert.equal(modState.activeSuspensions.length, 0);
  assert.equal((await listBanShieldRecords()).records.length, 0);

  // Calling clearModerationSuspensionsForUser directly when empty is a safe no-op
  const noop = await clearModerationSuspensionsForUser(targetId, "Founder");
  assert.equal(noop, false);
});

test("after lifting a bot suspension, rescanning does not re-suspend from pre-unban logs and updates evaluation status", async () => {
  const { resetAdminRuntimeStateForTests } = await import("./admin.routes");
  const { logSiteActivity } = await import("./site-logger.server");
  const { getModerationBotState, runModerationScan, unsuspendUserFromModeration } =
    await import("./moderation-bot.server");

  resetAdminRuntimeStateForTests();

  const targetId = "666666666666666661";
  for (let i = 0; i < 4; i += 1) {
    logSiteActivity({
      category: "admin",
      level: "warning",
      eventType: "admin:unauthorized_probe",
      userId: targetId,
      username: "retest_member",
      path: "/api/admin/users",
      method: "GET",
      statusCode: 403,
      details: "Tentative non autorisée",
    });
  }

  const firstScan = await runModerationScan({ trigger: "manual", actorName: "Founder" });
  assert.equal(firstScan.summary.suspendedCount, 1);
  assert.equal(firstScan.state.activeSuspensions.length, 1);
  assert.equal(
    firstScan.state.evaluations.find((e) => e.discordId === targetId)?.isCurrentlyBanned,
    true,
  );

  // Small delay so manualUnbanAt is strictly after the injected logs' timestamps
  await new Promise((r) => setTimeout(r, 10));

  const lifted = await unsuspendUserFromModeration({
    discordId: targetId,
    actorName: "Founder",
  });
  assert.equal(lifted.ok, true);

  // Rescan immediately after unban: pre-unban logs must NOT re-suspend or re-flag the user
  const secondScan = await runModerationScan({ trigger: "manual", actorName: "Founder" });
  assert.equal(secondScan.summary.suspendedCount, 0);
  assert.equal(secondScan.summary.newAlertsCount, 0);
  assert.equal(secondScan.state.activeSuspensions.length, 0);

  const stateAfter = await getModerationBotState();
  const evalEntry = stateAfter.evaluations.find((e) => e.discordId === targetId);
  assert.equal(evalEntry?.isCurrentlyBanned, false);
});

test("evaluateUserBehavior scores AI safety danger and warning signals in moderation analysis", () => {
  const userId = "987654321098765432";
  const logs: SiteActivityLogEntry[] = [
    makeLog({
      userId,
      category: "ai",
      level: "error",
      eventType: "ai:safety_danger",
      path: "/api/ai/chat",
      statusCode: 403,
      createdAt: new Date(NOW - 30_000).toISOString(),
    }),
    makeLog({
      userId,
      category: "ai",
      level: "warning",
      eventType: "ai:safety_warning",
      path: "/api/ai/chat",
      statusCode: 403,
      createdAt: new Date(NOW - 60_000).toISOString(),
    }),
  ];

  const evalRes = evaluateUserBehavior(
    makeUser({ discordId: userId, logs }),
    DEFAULT_MODERATION_CONFIG,
    NOW,
  );
  assert.equal(evalRes.shouldFlag, true);
  assert.ok(evalRes.signals.some((s) => s.code === "ai_safety_danger"));
  assert.ok(evalRes.signals.some((s) => s.code === "ai_safety_warning"));
  assert.ok(evalRes.riskScore >= 56);
  assert.equal(evalRes.shouldSuspend, true);
});
