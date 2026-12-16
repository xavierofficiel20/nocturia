import { test } from "vitest";
import assert from "node:assert/strict";
import {
  BLOCKED_ADULT_ANIME_IDS,
  BLOCKED_CONTENT_COPY,
  CONTENT_SUSPENSION_DELAY_SECONDS,
  CONTENT_SUSPENSION_DURATION_MS,
  buildContentSuspensionRecord,
  buildServerContentViolationReason,
  computePendingCountdownSeconds,
  filterSafeAnimeList,
  formatSuspensionCountdown,
  isBlockedAdultAnime,
  isBlockedAdultSearchQuery,
  isContentSuspensionActive,
  splitSuspensionReasonDetails,
} from "./content-safety";
import { formatTimedBanReason, parseTimedSuspension } from "./moderation-bot";
import { scheduleContentViolationSuspension } from "./content-suspension";

test("isBlockedAdultAnime blocks Overflow by ID, isAdult, genre, or title", () => {
  assert.equal(BLOCKED_ADULT_ANIME_IDS.has(113417), true);
  assert.equal(
    isBlockedAdultAnime({
      id: 113417,
      title: { romaji: "Overflow", english: "Overflow", native: "おーばーふろぉ" },
      isAdult: true,
      genres: ["Comedy", "Hentai", "Romance"],
    }),
    true,
  );
  assert.equal(
    isBlockedAdultAnime({
      id: 999999,
      title: { romaji: "Overflow", english: "Overflow", native: null },
      isAdult: false,
      genres: ["Comedy"],
    }),
    true,
  );
  assert.equal(
    isBlockedAdultAnime({
      id: 888888,
      title: { romaji: "Random Title", english: null, native: null },
      isAdult: false,
      genres: ["Romance", "Hentai"],
    }),
    true,
  );
  assert.equal(
    isBlockedAdultAnime({
      id: 777777,
      title: { romaji: "Explicit OVA", english: null, native: null },
      isAdult: false,
      genres: ["Comedy"],
      tags: [{ name: "Nakadashi", isAdult: true, rank: 70 }],
    }),
    true,
  );
});

test("isBlockedAdultAnime allows mainstream anime without false positives", () => {
  assert.equal(
    isBlockedAdultAnime({
      id: 154587,
      title: {
        romaji: "Sousou no Frieren",
        english: "Frieren: Beyond Journey's End",
        native: null,
      },
      isAdult: false,
      genres: ["Adventure", "Drama", "Fantasy"],
      tags: [{ name: "Magic", isAdult: false, rank: 90 }],
    }),
    false,
  );
  assert.equal(
    isBlockedAdultAnime({
      id: 20832,
      title: { romaji: "Overlord", english: "Overlord", native: "オーバーロード" },
      isAdult: false,
      genres: ["Action", "Adventure", "Fantasy"],
    }),
    false,
  );
});

test("isBlockedAdultSearchQuery catches hentai & Overflow queries without false positives", () => {
  assert.equal(isBlockedAdultSearchQuery("overflow"), true);
  assert.equal(isBlockedAdultSearchQuery("Overflow VOSTFR"), true);
  assert.equal(isBlockedAdultSearchQuery("hentai"), true);
  assert.equal(isBlockedAdultSearchQuery("hentail"), true);
  assert.equal(isBlockedAdultSearchQuery("Boku no Pico"), true);
  assert.equal(isBlockedAdultSearchQuery("Redo of Healer"), true);
  assert.equal(isBlockedAdultSearchQuery("overlord"), false);
  assert.equal(isBlockedAdultSearchQuery("frieren"), false);
  assert.equal(isBlockedAdultSearchQuery("one piece"), false);
});

test("filterSafeAnimeList strips adult items while preserving safe anime order", () => {
  const safe = filterSafeAnimeList([
    { id: 154587, title: { romaji: "Sousou no Frieren" }, isAdult: false, genres: ["Fantasy"] },
    { id: 113417, title: { romaji: "Overflow" }, isAdult: true, genres: ["Hentai"] },
    { id: 20832, title: { romaji: "Overlord" }, isAdult: false, genres: ["Action"] },
  ]);
  assert.deepEqual(
    safe.map((m) => m.id),
    [154587, 20832],
  );
});

test("content suspension helper utilities remain consistent while auto-ban on search is disabled", () => {
  assert.equal(CONTENT_SUSPENSION_DELAY_SECONDS, 10);
  assert.equal(CONTENT_SUSPENSION_DURATION_MS, 60 * 60 * 1000);

  const now = Date.parse("2026-12-14T12:00:00.000Z");
  const record = buildContentSuspensionRecord(now, "overflow");
  assert.equal(record.officialReason, BLOCKED_CONTENT_COPY.suspensionOfficialReason);
  assert.equal(record.durationLabel, "1 heure");
  assert.equal(record.expiresAt, "2026-12-14T13:00:00.000Z");

  assert.equal(isContentSuspensionActive(record, now + 30 * 60 * 1000), true);
  assert.equal(isContentSuspensionActive(record, now + 60 * 60 * 1000), false);
  assert.equal(computePendingCountdownSeconds(now + 10_000, now), 10);
  assert.equal(computePendingCountdownSeconds(now + 10_000, now + 4_200), 6);
  assert.equal(computePendingCountdownSeconds(now + 10_000, now + 10_500), 0);
  assert.equal(formatSuspensionCountdown(record.expiresAt, now + 1000), "59m 59s");
  assert.equal(formatSuspensionCountdown(record.expiresAt, now + 60 * 60 * 1000), "00m 00s");

  // Auto-ban on hentai/adult searches must always be a no-op
  assert.equal(scheduleContentViolationSuspension({ query: "hentai" }), 0);
  assert.equal(scheduleContentViolationSuspension({ query: "overflow" }), 0);
});

test("server timed ban reason round-trips through parseTimedSuspension and strips any legacy prevention quote", () => {
  const expiresAt = "2026-12-14T13:00:00.000Z";
  const formatted = formatTimedBanReason(
    buildServerContentViolationReason(),
    CONTENT_SUSPENSION_DURATION_MS,
    expiresAt,
  );
  const parsed = parseTimedSuspension(formatted);
  assert.equal(parsed.isBotSuspension, true);
  assert.equal(parsed.durationLabel, "1 heure");
  assert.equal(parsed.expiresAt, expiresAt);

  const split = splitSuspensionReasonDetails(parsed.cleanReason);
  assert.equal(split.officialReason, BLOCKED_CONTENT_COPY.suspensionOfficialReason);

  const legacy = splitSuspensionReasonDetails(
    "Non-respect de l'utilisation du site — Le site n'est pas un endroit pour se vider :)",
  );
  assert.equal(legacy.officialReason, "Non-respect de l'utilisation du site");
});
