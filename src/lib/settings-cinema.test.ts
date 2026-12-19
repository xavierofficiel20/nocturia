import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PREFERENCES } from "./theme";
import {
  buildSettingsMetaSegments,
  countCustomizedSettings,
  matchSettingsBlocks,
  resolveSettingsAccentHex,
  resolveThemeLabel,
} from "./settings-cinema";

test("resolveSettingsAccentHex resolves standard, special, universe, and custom themes", () => {
  assert.equal(resolveSettingsAccentHex("violet"), "#8b5cf6");
  assert.equal(resolveSettingsAccentHex("ocean"), "#5aa5d6");
  assert.equal(resolveSettingsAccentHex("gemini"), "#8ab4f8");
  assert.equal(resolveSettingsAccentHex("eclipse"), "#dc2626");
  assert.equal(resolveSettingsAccentHex("neotokyo"), "#22d3ee");
  assert.equal(resolveSettingsAccentHex("custom", "#ff5500"), "#ff5500");
  assert.equal(resolveSettingsAccentHex("custom", "invalid"), "#8b5cf6");
});

test("resolveThemeLabel returns human French labels", () => {
  assert.equal(resolveThemeLabel("violet"), "Violet");
  assert.equal(resolveThemeLabel("crepuscule"), "Crépuscule");
  assert.equal(resolveThemeLabel("custom"), "Personnalisée");
  assert.equal(resolveThemeLabel("gemini"), "Gemini");
});

test("countCustomizedSettings counts only active modified preferences", () => {
  assert.equal(countCustomizedSettings(DEFAULT_PREFERENCES), 0);
  const customized = {
    ...DEFAULT_PREFERENCES,
    theme: "ocean" as const,
    spoilerFree: true,
    defaultLanguage: "VF" as const,
  };
  assert.equal(countCustomizedSettings(customized), 3);
});

test("buildSettingsMetaSegments formats unboxed hero metadata cleanly", () => {
  const defaultMeta = buildSettingsMetaSegments({
    theme: "violet",
    surfaceMood: "obsidienne",
    defaultLanguage: "VOSTFR",
    effectiveHardwareAcceleration: "gpu",
    customizedCount: 0,
  });
  assert.deepEqual(defaultMeta, ["Violet", "Obsidienne", "VOSTFR", "GPU actif"]);

  const customMeta = buildSettingsMetaSegments({
    theme: "sakura",
    surfaceMood: "minuit",
    defaultLanguage: "VF",
    effectiveHardwareAcceleration: "off",
    customizedCount: 2,
  });
  assert.deepEqual(customMeta, [
    "Sakura",
    "Minuit",
    "VF",
    "Mode Éco CPU",
    "2 réglages personnalisés",
  ]);
});

test("matchSettingsBlocks supports accent-insensitive cross-section search", () => {
  assert.equal(matchSettingsBlocks("   "), null);

  const spoilerMatches = matchSettingsBlocks("spoiler");
  assert.ok(spoilerMatches?.has("visual-comfort"));
  assert.equal(spoilerMatches?.size, 1);

  const playerMatches = matchSettingsBlocks("vidéo halo");
  assert.ok(playerMatches?.has("video-player"));

  const discordMatches = matchSettingsBlocks("discord rich presence");
  assert.ok(discordMatches?.has("discord-presence"));
  assert.equal(countCustomizedSettings({ ...DEFAULT_PREFERENCES, discordRichPresence: false }), 1);

  const none = matchSettingsBlocks("zzzz-inexistant");
  assert.equal(none?.size, 0);
});
