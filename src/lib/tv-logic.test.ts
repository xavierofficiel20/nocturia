import { test } from "vitest";
import assert from "node:assert/strict";
import { detectDeviceCapabilities, normalizeTVSettings, DEFAULT_TV_SETTINGS } from "./tv-utils";
import {
  buildDynamicPanelPalette,
  buildFallbackPalette,
  contrastRatio,
  extractPaletteFromPixels,
  hexToRgb,
} from "./tv-color";
import { findNextFocusable, type SpatialCandidate } from "./tv-spatial";
import { buildStableTrailerEmbedUrl, parseTrailerMessage } from "./trailers";

test("detectDeviceCapabilities strictly blocks TV mode on mobile phones & touch tablets", () => {
  const iphone = detectDeviceCapabilities({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    viewportWidth: 390,
    viewportHeight: 844,
    coarsePointer: true,
    maxTouchPoints: 5,
  });
  assert.equal(iphone.isMobileDevice, true);
  assert.equal(iphone.canUseTvMode, false);
  assert.equal(iphone.isSmartTV, false);

  const narrowDesktop = detectDeviceCapabilities({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0",
    viewportWidth: 720,
    viewportHeight: 900,
    coarsePointer: false,
    maxTouchPoints: 0,
  });
  assert.equal(narrowDesktop.isMobileDevice, true);
  assert.equal(narrowDesktop.canUseTvMode, false);
});

test("detectDeviceCapabilities detects Smart TVs and allows desktop PC testing", () => {
  const tizen = detectDeviceCapabilities({
    userAgent: "Mozilla/5.0 (SMART-TV; LINUX; Tizen 7.0) AppleWebKit/537.36",
    viewportWidth: 1920,
    viewportHeight: 1080,
    coarsePointer: false,
    maxTouchPoints: 0,
  });
  assert.equal(tizen.isSmartTV, true);
  assert.equal(tizen.canUseTvMode, true);
  assert.equal(tizen.isMobileDevice, false);
  assert.equal(tizen.detectedTvPlatform, "Samsung Tizen TV");

  const ps5 = detectDeviceCapabilities({
    userAgent: "Mozilla/5.0 (PlayStation; PlayStation 5/5.00)",
    viewportWidth: 1920,
    viewportHeight: 1080,
    coarsePointer: false,
    maxTouchPoints: 0,
  });
  assert.equal(ps5.isSmartTV, true);
  assert.equal(ps5.canUseTvMode, true);

  const desktop = detectDeviceCapabilities({
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0",
    viewportWidth: 1440,
    viewportHeight: 900,
    coarsePointer: false,
    maxTouchPoints: 0,
  });
  assert.equal(desktop.isSmartTV, false);
  assert.equal(desktop.isMobileDevice, false);
  assert.equal(desktop.canUseTvMode, true);
});

test("normalizeTVSettings sanitizes malformed inputs", () => {
  const normalized = normalizeTVSettings({
    tvMode: true,
    overscanPadding: 999,
    uiScale: "huge",
    nightDimmer: 30,
    panelExpandMode: "manual",
  });
  assert.equal(normalized.tvMode, true);
  assert.equal(normalized.overscanPadding, DEFAULT_TV_SETTINGS.overscanPadding);
  assert.equal(normalized.uiScale, DEFAULT_TV_SETTINGS.uiScale);
  assert.equal(normalized.nightDimmer, 30);
  assert.equal(normalized.panelExpandMode, "manual");
});

test("dynamic poster color extraction and contrast guarantees", () => {
  // Bright yellow poster pixel buffer -> palette must still guarantee dark readable surface
  const pixels = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < 16; i += 1) {
    pixels[i * 4] = 245;
    pixels[i * 4 + 1] = 210;
    pixels[i * 4 + 2] = 40;
    pixels[i * 4 + 3] = 255;
  }
  const extracted = extractPaletteFromPixels(pixels);
  assert.ok(extracted);
  const palette = buildDynamicPanelPalette(extracted.dominant, extracted.accent);
  assert.ok(palette.surfaceGradient.includes("linear-gradient"));
  const textRgb = hexToRgb(palette.textPrimary)!;
  // Verify contrast of text against dark stop is high (>= 7:1)
  const darkCheck = contrastRatio(textRgb, { r: 36, g: 30, b: 14 });
  assert.ok(darkCheck >= 7, `Expected contrast >= 7, got ${darkCheck}`);

  // Fallback palette handles invalid hex gracefully
  const fb = buildFallbackPalette("invalid", "frieren");
  assert.ok(fb.dominantHex.startsWith("#"));
  assert.ok(fb.surfaceGradient.includes("linear-gradient"));
});

test("spatial navigation picks expected neighbors in 2D grid", () => {
  const grid: SpatialCandidate<string>[] = [
    {
      id: "r0c0",
      sectionId: "row0",
      rect: { left: 0, top: 0, right: 100, bottom: 150, width: 100, height: 150 },
    },
    {
      id: "r0c1",
      sectionId: "row0",
      rect: { left: 120, top: 0, right: 220, bottom: 150, width: 100, height: 150 },
    },
    {
      id: "r0c2",
      sectionId: "row0",
      rect: { left: 240, top: 0, right: 340, bottom: 150, width: 100, height: 150 },
    },
    {
      id: "r1c0",
      sectionId: "row1",
      rect: { left: 0, top: 180, right: 100, bottom: 330, width: 100, height: 150 },
    },
    {
      id: "r1c1",
      sectionId: "row1",
      rect: { left: 120, top: 180, right: 220, bottom: 330, width: 100, height: 150 },
    },
  ];

  assert.equal(findNextFocusable(grid[0]!.rect, grid.slice(1), "right", "row0"), "r0c1");
  assert.equal(findNextFocusable(grid[0]!.rect, grid.slice(1), "down", "row0"), "r1c0");
  assert.equal(
    findNextFocusable(
      grid[4]!.rect,
      grid.filter((c) => c.id !== "r1c1"),
      "up",
      "row1",
    ),
    "r0c1",
  );
  assert.equal(
    findNextFocusable(
      grid[4]!.rect,
      grid.filter((c) => c.id !== "r1c1"),
      "left",
      "row1",
    ),
    "r1c0",
  );
  assert.equal(findNextFocusable(grid[0]!.rect, grid.slice(1), "up", "row0"), null);
});

test("stable trailer URL builder & playback state parser prevent UI bleed", () => {
  const ytUrl = buildStableTrailerEmbedUrl(
    { id: "abc123XYZ", site: "youtube" },
    { muted: true, controls: false, origin: "http://localhost:3000" },
  );
  assert.ok(ytUrl);
  assert.ok(ytUrl.includes("youtube.com/embed/abc123XYZ"));
  assert.ok(ytUrl.includes("enablejsapi=1"));
  assert.ok(ytUrl.includes("widgetid=1"));
  assert.ok(ytUrl.includes("controls=0"));
  assert.ok(ytUrl.includes("mute=1"));

  assert.equal(parseTrailerMessage(JSON.stringify({ event: "onStateChange", info: 1 })), "playing");
  assert.equal(
    parseTrailerMessage(JSON.stringify({ event: "infoDelivery", info: { playerState: 2 } })),
    "paused",
  );
  assert.equal(
    parseTrailerMessage(JSON.stringify({ event: "infoDelivery", info: { playerState: 3 } })),
    "buffering",
  );
  assert.equal(parseTrailerMessage({ event: "playing" }), "playing");
  assert.equal(parseTrailerMessage("not-json"), null);
});
