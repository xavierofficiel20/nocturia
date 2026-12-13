import test from "node:test";
import assert from "node:assert/strict";
import {
  KONAMI_SEQUENCE,
  LOGO_ECLIPSE_TARGET_CLICKS,
  MANGA_SEQUENCE,
  advanceKeySequence,
  advanceLogoClickWindow,
  getNightOwlQuote,
  isNightOwlWindow,
  matchSecretSlashCommands,
} from "./easter-eggs";

test("Konami code matches exact sequence regardless of letter casing", () => {
  const keys = [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "B",
    "a",
  ];
  let buffer: string[] = [];
  let matchedCount = 0;

  for (const k of keys) {
    const res = advanceKeySequence(buffer, k, KONAMI_SEQUENCE);
    buffer = res.nextBuffer;
    if (res.matched) matchedCount += 1;
  }

  assert.equal(matchedCount, 1);
  assert.deepEqual(buffer, []);
});

test("Konami code tolerates leading noise keys and rejects wrong tail", () => {
  const keys = ["x", "y", ...KONAMI_SEQUENCE];
  let buffer: string[] = [];
  let matched = false;
  for (const k of keys) {
    const res = advanceKeySequence(buffer, k, KONAMI_SEQUENCE);
    buffer = res.nextBuffer;
    if (res.matched) matched = true;
  }
  assert.equal(matched, true);

  let badBuf: string[] = [];
  let badMatched = false;
  for (const k of [...KONAMI_SEQUENCE.slice(0, -1), "x"]) {
    const res = advanceKeySequence(badBuf, k, KONAMI_SEQUENCE);
    badBuf = res.nextBuffer;
    if (res.matched) badMatched = true;
  }
  assert.equal(badMatched, false);
});

test("Manga word sequence triggers on typing 'manga'", () => {
  let buf: string[] = [];
  let triggered = false;
  for (const ch of ["a", "M", "a", "N", "g", "A"]) {
    const res = advanceKeySequence(buf, ch, MANGA_SEQUENCE);
    buf = res.nextBuffer;
    if (res.matched) triggered = true;
  }
  assert.equal(triggered, true);
});

test("Logo Eclipse rapid click window triggers on 7th click within window", () => {
  let timestamps: number[] = [];
  let triggered = false;

  for (let i = 0; i < LOGO_ECLIPSE_TARGET_CLICKS; i += 1) {
    const res = advanceLogoClickWindow(timestamps, 1000 + i * 220);
    timestamps = res.nextTimestamps;
    if (i < LOGO_ECLIPSE_TARGET_CLICKS - 1) {
      assert.equal(res.triggered, false);
      assert.equal(res.count, i + 1);
    } else {
      triggered = res.triggered;
    }
  }
  assert.equal(triggered, true);
  assert.deepEqual(timestamps, []);
});

test("Logo Eclipse drops stale clicks outside rolling window", () => {
  const timestamps: number[] = [0, 200, 400, 600, 800, 1000];
  const res = advanceLogoClickWindow(timestamps, 5000, 2800, 7);
  assert.equal(res.triggered, false);
  assert.equal(res.count, 1);
});

test("Secret slash commands stay hidden on bare '/' or short prefixes", () => {
  assert.equal(matchSecretSlashCommands("/").length, 0);
  assert.equal(matchSecretSlashCommands("/sa").length, 0);
  assert.equal(matchSecretSlashCommands("sakura").length, 0);
});

test("Secret slash commands match /sakura, /domain, /bankai, and /over9000", () => {
  assert.equal(matchSecretSlashCommands("/sakura")[0]?.effect, "sakura");
  assert.equal(matchSecretSlashCommands("/domain")[0]?.effect, "domain");
  assert.equal(matchSecretSlashCommands("/bankai")[0]?.effect, "bankai");
  assert.equal(matchSecretSlashCommands("/over9000")[0]?.effect, "over9000");
  assert.equal(matchSecretSlashCommands("/scouter")[0]?.effect, "over9000");
});

test("Night Owl window is true between 02:00 and 03:59 and false otherwise", () => {
  assert.equal(isNightOwlWindow(new Date(2026, 11, 13, 1, 59)), false);
  assert.equal(isNightOwlWindow(new Date(2026, 11, 13, 2, 0)), true);
  assert.equal(isNightOwlWindow(new Date(2026, 11, 13, 3, 33)), true);
  assert.equal(isNightOwlWindow(new Date(2026, 11, 13, 4, 0)), false);
  assert.equal(isNightOwlWindow(new Date(2026, 11, 13, 14, 0)), false);

  const quote = getNightOwlQuote(new Date(2026, 11, 13, 3, 33));
  assert.ok(quote.text.length > 10);
});
