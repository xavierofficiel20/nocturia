import { test } from "vitest";
import assert from "node:assert/strict";
import {
  THEME_AURORA_PALETTES,
  deriveCustomAuroraPalette,
  getAuroraPaletteForTheme,
  resolveSiteAuroraConfig,
} from "./aurora-theme";

const HEX_RE = /^#[0-9a-f]{6}$/i;

test("every built-in Nocturia theme provides a valid 6-color aurora palette", () => {
  const entries = Object.entries(THEME_AURORA_PALETTES);
  assert.ok(entries.length >= 15);
  for (const [themeId, colors] of entries) {
    assert.equal(colors.length, 6, `Theme ${themeId} should have 6 aurora colors`);
    for (const hex of colors) {
      assert.match(hex, HEX_RE, `Theme ${themeId} has invalid hex color: ${hex}`);
    }
  }
});

test("deriveCustomAuroraPalette produces 6 distinct valid hex colors for arbitrary accents", () => {
  const palette = deriveCustomAuroraPalette("#14b8a6");
  assert.equal(palette.length, 6);
  for (const hex of palette) {
    assert.match(hex, HEX_RE);
  }
  assert.ok(new Set(palette).size >= 5, "Custom palette should contain varied analogous hues");

  // Falls back safely on malformed input
  const fallback = getAuroraPaletteForTheme("custom", "not-a-hex");
  assert.equal(fallback.length, 6);
  assert.match(fallback[0]!, HEX_RE);
});

test("resolveSiteAuroraConfig adapts opacity, motion, and base canvas to user preferences", () => {
  const normal = resolveSiteAuroraConfig({
    theme: "violet",
    customAccent: "#8b5cf6",
    surfaceMood: "obsidienne",
    auroraBackground: true,
    auroraIntensity: "equilibre",
    auroraSpeed: "normal",
    auroraInteractive: true,
    cinemaMode: false,
    reducedMotion: false,
    dataSaver: false,
  });

  assert.equal(normal.enabled, true);
  assert.equal(normal.paused, false);
  assert.equal(normal.interactive, true);
  assert.equal(normal.baseColor, "#08080b");
  assert.equal(normal.speed, 1);

  const cinemaOled = resolveSiteAuroraConfig({
    theme: "sakura",
    customAccent: "#e08ea4",
    surfaceMood: "oled",
    auroraBackground: true,
    auroraIntensity: "subtil",
    auroraSpeed: "lent",
    auroraInteractive: true,
    cinemaMode: true,
    reducedMotion: false,
    dataSaver: false,
  });

  assert.equal(cinemaOled.enabled, true);
  assert.equal(cinemaOled.paused, true);
  assert.equal(cinemaOled.interactive, false);
  assert.equal(cinemaOled.baseColor, "#000000");
  assert.ok(cinemaOled.layerOpacity < normal.layerOpacity);

  const dataSaver = resolveSiteAuroraConfig({
    theme: "ocean",
    customAccent: "#5aa5d6",
    surfaceMood: "ardoise",
    auroraBackground: true,
    auroraIntensity: "intense",
    auroraSpeed: "rapide",
    auroraInteractive: true,
    cinemaMode: false,
    reducedMotion: false,
    dataSaver: true,
  });

  assert.equal(dataSaver.enabled, false);
  assert.equal(dataSaver.interactive, false);

  const kaze = resolveSiteAuroraConfig({
    theme: "kaze",
    customAccent: "#256c4f",
    surfaceMood: "obsidienne",
    auroraBackground: true,
    auroraIntensity: "equilibre",
    auroraSpeed: "normal",
    auroraInteractive: true,
    cinemaMode: false,
    reducedMotion: false,
    dataSaver: false,
  });
  assert.equal(kaze.isLightCanvas, true);
  assert.equal(kaze.baseColor, "#f6f1e7");
});
