import { describe, expect, it } from "vitest";
import {
  INTRO_MAX_WAIT_MS,
  INTRO_SESSION_KEY,
  INTRO_SPECTRUM_STRIPES,
  INTRO_TOTAL_DURATION_MS,
  shouldPlayCinemaIntro,
} from "./intro-motion";

describe("intro-motion", () => {
  it("exposes bounded positive timing constants and session key", () => {
    expect(INTRO_SESSION_KEY.length).toBeGreaterThan(0);
    expect(INTRO_TOTAL_DURATION_MS).toBeGreaterThanOrEqual(1500);
    expect(INTRO_TOTAL_DURATION_MS).toBeLessThanOrEqual(3500);
    expect(INTRO_MAX_WAIT_MS).toBeGreaterThanOrEqual(2000);
    expect(INTRO_MAX_WAIT_MS).toBeLessThanOrEqual(8000);
  });

  it("allows playback only when every eligibility guard passes", () => {
    expect(shouldPlayCinemaIntro({})).toBe(true);
    expect(
      shouldPlayCinemaIntro({
        reducedMedia: false,
        seen: false,
        enabledBySite: true,
        enabledByUser: true,
        cinemaMode: false,
        reducedMotion: false,
        effectiveHardwareAcceleration: "full",
      }),
    ).toBe(true);

    expect(shouldPlayCinemaIntro({ reducedMedia: true })).toBe(false);
    expect(shouldPlayCinemaIntro({ seen: true })).toBe(false);
    expect(shouldPlayCinemaIntro({ enabledBySite: false })).toBe(false);
    expect(shouldPlayCinemaIntro({ enabledByUser: false })).toBe(false);
    expect(shouldPlayCinemaIntro({ cinemaMode: true })).toBe(false);
    expect(shouldPlayCinemaIntro({ reducedMotion: true })).toBe(false);
    expect(shouldPlayCinemaIntro({ effectiveHardwareAcceleration: "off" })).toBe(false);
  });

  it("covers the full 0%-100% viewport width with valid violet and anime accent stripes", () => {
    expect(INTRO_SPECTRUM_STRIPES.length).toBeGreaterThanOrEqual(20);

    const first = INTRO_SPECTRUM_STRIPES[0]!;
    const last = INTRO_SPECTRUM_STRIPES[INTRO_SPECTRUM_STRIPES.length - 1]!;
    expect(first.leftPct).toBe(0);
    expect(last.leftPct + last.widthPct).toBeGreaterThanOrEqual(100);

    const ids = new Set<string>();
    const hexColor = /^#[0-9a-f]{6}$/i;
    for (const stripe of INTRO_SPECTRUM_STRIPES) {
      expect(ids.has(stripe.id)).toBe(false);
      ids.add(stripe.id);
      expect(stripe.color).toMatch(hexColor);
      expect(stripe.secondaryColor).toMatch(hexColor);
      expect(stripe.widthPct).toBeGreaterThan(0);
      expect(stripe.opacity).toBeGreaterThan(0);
      expect(stripe.opacity).toBeLessThanOrEqual(1);
      expect(stripe.delayMs).toBeGreaterThanOrEqual(0);
      expect(stripe.delayMs).toBeLessThanOrEqual(120);
    }

    const palette = INTRO_SPECTRUM_STRIPES.map((s) => s.color.toLowerCase());
    expect(palette.some((c) => c === "#7c3aed" || c === "#a855f7" || c === "#9333ea")).toBe(true);
    expect(
      palette.some((c) => c === "#38bdf8" || c === "#22d3ee" || c === "#f43f5e" || c === "#fbbf24"),
    ).toBe(true);
  });
});
