import test from "node:test";
import assert from "node:assert/strict";
import { computePosterStaggerDelayMs, isPosterMotionDisabled } from "./poster-motion";

test("computePosterStaggerDelayMs staggers grid rows one after another and wraps per row", () => {
  assert.equal(computePosterStaggerDelayMs(0), 0);
  assert.equal(computePosterStaggerDelayMs(1), 55);
  assert.equal(computePosterStaggerDelayMs(2), 110);
  assert.equal(computePosterStaggerDelayMs(5), 275);
  // Row 2 restarts cleanly so scrolled rows never lag behind
  assert.equal(computePosterStaggerDelayMs(6), 0);
  assert.equal(computePosterStaggerDelayMs(7), 55);
});

test("computePosterStaggerDelayMs caps horizontal rail stagger cleanly", () => {
  assert.equal(computePosterStaggerDelayMs(0, { mode: "rail" }), 0);
  assert.equal(computePosterStaggerDelayMs(3, { mode: "rail" }), 195);
  assert.equal(computePosterStaggerDelayMs(7, { mode: "rail" }), 455);
  assert.equal(computePosterStaggerDelayMs(14, { mode: "rail" }), 455);
});

test("computePosterStaggerDelayMs guards invalid indices", () => {
  assert.equal(computePosterStaggerDelayMs(-4), 0);
  assert.equal(computePosterStaggerDelayMs(Number.NaN), 0);
});

test("isPosterMotionDisabled respects reduced motion, cinema mode, and hw off", () => {
  assert.equal(
    isPosterMotionDisabled({
      reducedMotion: false,
      cinemaMode: false,
      effectiveHardwareAcceleration: "gpu",
    }),
    false,
  );
  assert.equal(isPosterMotionDisabled({ reducedMotion: true }), true);
  assert.equal(isPosterMotionDisabled({ cinemaMode: true }), true);
  assert.equal(isPosterMotionDisabled({ effectiveHardwareAcceleration: "off" }), true);
});
