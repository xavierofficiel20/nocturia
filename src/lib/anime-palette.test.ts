import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAnimeAtmosphericPalette,
  hexToRgb,
  normalizeHexColor,
  rgbToHsl,
} from "./anime-palette";

test("normalizeHexColor handles 6-digit, 3-digit, whitespace, and invalid colors", () => {
  assert.equal(normalizeHexColor(" #3F7D7D "), "#3f7d7d");
  assert.equal(normalizeHexColor("#abc"), "#aabbcc");
  assert.equal(normalizeHexColor("not-a-color"), null);
  assert.equal(normalizeHexColor(null), null);
});

test("buildAnimeAtmosphericPalette never returns flat #000000 black and keeps distinct stops", () => {
  const frieren = buildAnimeAtmosphericPalette("#50c9e4");
  assert.ok(frieren.pageGradient.includes("linear-gradient(180deg,"));
  assert.ok(!frieren.pageGradient.includes("#000000"));
  assert.ok(frieren.heroScrimColor.startsWith("#"));
  assert.notEqual(frieren.heroScrimColor, "#000000");

  // Even when source color is pure black or missing, gradient stays atmospheric
  const darkInput = buildAnimeAtmosphericPalette("#000000");
  const missingInput = buildAnimeAtmosphericPalette(undefined);
  for (const palette of [darkInput, missingInput]) {
    assert.ok(!palette.pageGradient.includes("#000000"));
    const scrimLuminance = rgbToHsl(hexToRgb(palette.heroScrimColor)).l;
    assert.ok(scrimLuminance >= 5 && scrimLuminance <= 30);
  }
});

test("buildAnimeAtmosphericPalette preserves distinct hue families across anime", () => {
  const teal = buildAnimeAtmosphericPalette("#38bdf8");
  const rose = buildAnimeAtmosphericPalette("#f472b6");
  assert.notEqual(teal.accentHex, rose.accentHex);
  assert.notEqual(teal.pageGradient, rose.pageGradient);
});
