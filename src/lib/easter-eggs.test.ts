import { test } from "vitest";
import assert from "node:assert/strict";
import {
  AKIRA_SEQUENCE,
  ARCADE_SEQUENCE,
  FOOTER_KAZE_TARGET_CLICKS,
  FOOTER_KAZE_WINDOW_MS,
  KONAMI_SEQUENCE,
  MANGA_SEQUENCE,
  PIXEL_SEQUENCE,
  advanceKeySequence,
  advanceLogoClickWindow,
  hasEnoughSecretsForAstral,
  isNightOwlWindow,
  isUniverseTheme,
  matchSecretSlashCommands,
} from "./easter-eggs";

test("Konami code matches exact sequence regardless of letter casing", () => {
  let buffer: string[] = [];
  const input = [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "B",
    "A",
  ];
  let matched = false;
  for (const key of input) {
    const res = advanceKeySequence(buffer, key, KONAMI_SEQUENCE);
    buffer = res.nextBuffer;
    matched = res.matched;
  }
  assert.equal(matched, true);
  assert.deepEqual(buffer, []);
});

test("Konami code tolerates leading noise keys and rejects wrong tail", () => {
  let buffer: string[] = [];
  for (const key of ["x", "y", "ArrowUp", "ArrowUp", "ArrowDown"]) {
    buffer = advanceKeySequence(buffer, key, KONAMI_SEQUENCE).nextBuffer;
  }
  assert.equal(buffer.length, 5);
  const wrongTail = ["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "c"];
  let matched = false;
  for (const key of wrongTail) {
    const res = advanceKeySequence(buffer, key, KONAMI_SEQUENCE);
    buffer = res.nextBuffer;
    matched = res.matched;
  }
  assert.equal(matched, false);
});

test("Manga, Akira, Arcade, and Pixel word sequences trigger cleanly", () => {
  for (const [word, target] of [
    ["manga", MANGA_SEQUENCE],
    ["akira", AKIRA_SEQUENCE],
    ["arcade", ARCADE_SEQUENCE],
    ["pixel", PIXEL_SEQUENCE],
  ] as const) {
    let buffer: string[] = [];
    let matched = false;
    for (const ch of `zz${word}`) {
      const res = advanceKeySequence(buffer, ch, target);
      buffer = res.nextBuffer;
      if (res.matched) matched = true;
    }
    assert.equal(matched, true, `Expected ${word} sequence to match`);
  }
});

test("Logo Eclipse rapid click window triggers on 7th click within window", () => {
  let stamps: number[] = [];
  let triggered = false;
  for (let i = 0; i < 7; i += 1) {
    const res = advanceLogoClickWindow(stamps, 1000 + i * 250);
    stamps = res.nextTimestamps;
    triggered = res.triggered;
  }
  assert.equal(triggered, true);
  assert.deepEqual(stamps, []);
});

test("Logo Eclipse drops stale clicks outside rolling window", () => {
  let stamps: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    stamps = advanceLogoClickWindow(stamps, 1000 + i * 200).nextTimestamps;
  }
  const res = advanceLogoClickWindow(stamps, 9000);
  assert.equal(res.triggered, false);
  assert.equal(res.count, 1);
});

test("Footer Quote Kaze click window triggers on 5th rapid click", () => {
  let stamps: number[] = [];
  let triggered = false;
  for (let i = 0; i < FOOTER_KAZE_TARGET_CLICKS; i += 1) {
    const res = advanceLogoClickWindow(
      stamps,
      2000 + i * 350,
      FOOTER_KAZE_WINDOW_MS,
      FOOTER_KAZE_TARGET_CLICKS,
    );
    stamps = res.nextTimestamps;
    triggered = res.triggered;
  }
  assert.equal(triggered, true);
});

test("Secret slash commands stay hidden on bare '/' or short prefixes", () => {
  assert.equal(matchSecretSlashCommands("/").length, 0);
  assert.equal(matchSecretSlashCommands("/sa").length, 0);
  assert.equal(matchSecretSlashCommands("/ka").length, 0);
  assert.equal(matchSecretSlashCommands("sakura").length, 0);
});

test("Secret slash commands match all classic and Ultra Mythique universe commands", () => {
  assert.equal(matchSecretSlashCommands("/sakura")[0]?.effect, "sakura");
  assert.equal(matchSecretSlashCommands("/domain")[0]?.effect, "domain");
  assert.equal(matchSecretSlashCommands("/bankai")[0]?.effect, "bankai");
  assert.equal(matchSecretSlashCommands("/over9000")[0]?.effect, "over9000");
  assert.equal(matchSecretSlashCommands("/scouter")[0]?.effect, "over9000");
  assert.equal(matchSecretSlashCommands("/neotokyo")[0]?.effect, "neotokyo");
  assert.equal(matchSecretSlashCommands("/akira")[0]?.effect, "neotokyo");
  assert.equal(matchSecretSlashCommands("/kaze")[0]?.effect, "kaze");
  assert.equal(matchSecretSlashCommands("/ghibli")[0]?.effect, "kaze");
  assert.equal(matchSecretSlashCommands("/torii")[0]?.effect, "torii");
  assert.equal(matchSecretSlashCommands("/arcade")[0]?.effect, "arcade");
  assert.equal(matchSecretSlashCommands("/pixel")[0]?.effect, "arcade");
  assert.equal(matchSecretSlashCommands("/astral")[0]?.effect, "astral");
});

test("Astral meta-secret threshold requires 5 distinct non-Astral secrets", () => {
  assert.equal(
    hasEnoughSecretsForAstral([
      "blood_moon_eclipse",
      "konami_vhs",
      "cmd_sakura",
      "word_manga",
      "gemini_theme",
    ]),
    false,
  );
  assert.equal(
    hasEnoughSecretsForAstral([
      "blood_moon_eclipse",
      "konami_vhs",
      "cmd_sakura",
      "word_manga",
      "universe_neotokyo",
    ]),
    true,
  );
  assert.equal(
    hasEnoughSecretsForAstral([
      "blood_moon_eclipse",
      "konami_vhs",
      "cmd_sakura",
      "word_manga",
      "universe_astral",
    ]),
    false,
  );
});

test("isUniverseTheme identifies the 5 transformation universes only", () => {
  assert.equal(isUniverseTheme("neotokyo"), true);
  assert.equal(isUniverseTheme("kaze"), true);
  assert.equal(isUniverseTheme("torii"), true);
  assert.equal(isUniverseTheme("arcade"), true);
  assert.equal(isUniverseTheme("astral"), true);
  assert.equal(isUniverseTheme("violet"), false);
  assert.equal(isUniverseTheme("eclipse"), false);
});

test("Night Owl window is true between 02:00 and 03:59 and false otherwise", () => {
  assert.equal(isNightOwlWindow(new Date(2026, 0, 1, 2, 0, 0)), true);
  assert.equal(isNightOwlWindow(new Date(2026, 0, 1, 3, 59, 59)), true);
  assert.equal(isNightOwlWindow(new Date(2026, 0, 1, 1, 59, 59)), false);
  assert.equal(isNightOwlWindow(new Date(2026, 0, 1, 4, 0, 0)), false);
});
