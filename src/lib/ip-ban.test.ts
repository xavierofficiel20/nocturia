import { test } from "vitest";
import assert from "node:assert/strict";
import { OWNER_DISCORD_ID } from "./admin-features";
import {
  createEmptyBanShieldState,
  evaluateBanShieldMatch,
  extractClientIpFromHeaders,
  hydrateBanShieldState,
  normalizeFingerprintHash,
  normalizeIpAddress,
  recordUserNetworkObservation,
  removeBanShieldRecords,
  upsertBanShieldRecord,
} from "./ip-ban";

test("normalizeIpAddress cleans IPv4-mapped IPv6, brackets, and ports", () => {
  assert.equal(normalizeIpAddress("::ffff:203.0.113.42"), "203.0.113.42");
  assert.equal(normalizeIpAddress("198.51.100.7:54321"), "198.51.100.7");
  assert.equal(normalizeIpAddress("[2001:DB8::1]:443"), "2001:db8::1");
  assert.equal(normalizeIpAddress("unknown"), null);
  assert.equal(normalizeIpAddress("999.0.0.1"), null);
});

test("extractClientIpFromHeaders prioritizes Cloudflare / proxy headers over x-forwarded-for", () => {
  const cfHeaders = new Headers({
    "cf-connecting-ip": "203.0.113.99",
    "x-forwarded-for": "198.51.100.1, 10.0.0.1",
  });
  assert.equal(extractClientIpFromHeaders(cfHeaders), "203.0.113.99");

  const xffHeaders = new Headers({
    "x-forwarded-for": " ::ffff:198.51.100.12 , 10.0.0.2 ",
  });
  assert.equal(extractClientIpFromHeaders(xffHeaders), "198.51.100.12");
});

test("VPN IP switch + local storage/cookie wipe are caught via hardware fingerprint and propagated", () => {
  const fp = normalizeFingerprintHash("a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4");
  assert.ok(fp);

  let state = createEmptyBanShieldState();
  state = recordUserNetworkObservation(state, {
    discordId: "98765432101234567",
    ip: "198.51.100.10",
    fingerprint: fp,
  });

  // Ban user -> inherits recorded IP and fingerprint
  const banned = upsertBanShieldRecord(state, {
    discordId: "98765432101234567",
    username: "baduser",
    reason: "Non-respect du règlement",
    bannedBy: "admin",
  });
  state = banned.state;
  assert.ok(banned.record);
  assert.deepEqual(banned.record.ips, ["198.51.100.10"]);
  assert.deepEqual(banned.record.fingerprints, [fp]);

  // User wipes localStorage + cookies, logs out, and activates a VPN (brand-new IP 203.0.113.77)
  const evasionAttempt = evaluateBanShieldMatch(state, {
    ip: "203.0.113.77",
    fingerprint: fp,
    discordId: null,
    banRecordId: null,
  });
  assert.equal(evasionAttempt.matched, true);
  assert.equal(evasionAttempt.evasionDetected, true);
  assert.ok(evasionAttempt.evasionReasons.includes("vpn_ip_change"));
  assert.ok(evasionAttempt.record?.ips.includes("203.0.113.77"));
  assert.equal(evasionAttempt.record?.evasionCount, 1);

  state = evasionAttempt.state;

  // Even from another browser on the same VPN IP (no fingerprint, no cookie), VPN IP is now blocked
  const vpnIpBlocked = evaluateBanShieldMatch(state, {
    ip: "203.0.113.77",
    fingerprint: null,
  });
  assert.equal(vpnIpBlocked.matched, true);
  assert.equal(vpnIpBlocked.record?.id, banned.record?.id);
});

test("ban cookie recovers ban across VPN + another browser/device before cookie wipe", () => {
  const fp1 = "11112222333344445555666677778888";
  const fp2 = "aaaabbbbccccddddeeeeffff00001111";

  let state = createEmptyBanShieldState();
  const created = upsertBanShieldRecord(state, {
    ips: ["192.0.2.5"],
    fingerprints: [fp1],
    reason: "Infraction contenu",
    bannedBy: "bot",
  });
  state = created.state;
  assert.ok(created.record);

  const matchViaCookie = evaluateBanShieldMatch(state, {
    ip: "203.0.113.88",
    fingerprint: fp2,
    banRecordId: created.record.id,
  });
  assert.equal(matchViaCookie.matched, true);
  assert.ok(matchViaCookie.record?.ips.includes("203.0.113.88"));
  assert.ok(matchViaCookie.record?.fingerprints.includes(fp2));
});

test("lifting a ban removes the user and all propagated VPN IPs and fingerprints", () => {
  let state = createEmptyBanShieldState();
  const created = upsertBanShieldRecord(state, {
    discordId: "55555555555555555",
    ips: ["198.51.100.1", "203.0.113.2"],
    fingerprints: ["abcdef0123456789abcdef0123456789"],
    reason: "Test",
    bannedBy: "admin",
  });
  state = created.state;

  const lifted = removeBanShieldRecords(state, { discordId: "55555555555555555" });
  assert.equal(lifted.removedCount, 1);

  const checkOldIp = evaluateBanShieldMatch(lifted.state, {
    ip: "203.0.113.2",
    fingerprint: "abcdef0123456789abcdef0123456789",
  });
  assert.equal(checkOldIp.matched, false);
});

test("expired temporary suspensions stop blocking and prune on hydrate", () => {
  const now = Date.now();
  let state = createEmptyBanShieldState();
  const created = upsertBanShieldRecord(state, {
    ips: ["198.51.100.55"],
    fingerprints: ["1234567890abcdef1234567890abcdef"],
    reason: "1h ban",
    bannedBy: "bot",
    startedAt: new Date(now - 7_200_000).toISOString(),
    expiresAt: new Date(now - 60_000).toISOString(),
  });
  state = created.state;

  const check = evaluateBanShieldMatch(state, { ip: "198.51.100.55" }, now);
  assert.equal(check.matched, false);

  const hydrated = hydrateBanShieldState({ records: state.records, userNetworks: {} });
  assert.equal(hydrated.records.length, 0);
});

test("OWNER_DISCORD_ID is always protected from IP/device ban creation and matching", () => {
  let state = createEmptyBanShieldState();
  state = recordUserNetworkObservation(state, {
    discordId: OWNER_DISCORD_ID,
    ip: "198.51.100.1",
    fingerprint: "1234567890abcdef1234567890abcdef",
  });
  assert.equal(Object.keys(state.userNetworks).length, 0);

  const attempt = upsertBanShieldRecord(state, {
    discordId: OWNER_DISCORD_ID,
    ips: ["198.51.100.1"],
    reason: "Should never apply",
    bannedBy: "bot",
  });
  assert.equal(attempt.record, null);

  const checkOwner = evaluateBanShieldMatch(state, {
    discordId: OWNER_DISCORD_ID,
    isOwnerOrFounder: true,
    ip: "198.51.100.1",
  });
  assert.equal(checkOwner.matched, false);
});

test("lifting a user ban removes orphan discordId:null shield records matching their network without removing other users", () => {
  const fpUser = "aaaa1111bbbb2222cccc3333dddd4444";
  const fpOther = "ffff9999eeee8888dddd7777cccc6666";

  let state = createEmptyBanShieldState();
  state = recordUserNetworkObservation(state, {
    discordId: "123456789012345678",
    ip: "198.51.100.44",
    fingerprint: fpUser,
  });

  // Anonymous content-violation rule created while logged out
  const anonBan = upsertBanShieldRecord(state, {
    discordId: null,
    ips: ["198.51.100.44"],
    fingerprints: [fpUser],
    reason: "Non-respect de l'utilisation du site",
    bannedBy: "content-safety-bot",
  });
  state = anonBan.state;

  // Separate banned user rule that must remain untouched
  const otherBan = upsertBanShieldRecord(state, {
    discordId: "876543210987654321",
    ips: ["203.0.113.99"],
    fingerprints: [fpOther],
    reason: "Autre compte",
    bannedBy: "admin",
  });
  state = otherBan.state;

  const lifted = removeBanShieldRecords(state, { discordId: "123456789012345678" });
  assert.equal(lifted.removedCount, 1);
  assert.equal(lifted.removedRecords.length, 1);
  assert.equal(lifted.removedRecords[0]?.id, anonBan.record?.id);
  assert.equal(
    evaluateBanShieldMatch(lifted.state, { ip: "198.51.100.44", fingerprint: fpUser }).matched,
    false,
  );
  assert.equal(
    evaluateBanShieldMatch(lifted.state, { ip: "203.0.113.99", fingerprint: fpOther }).matched,
    true,
  );
});
