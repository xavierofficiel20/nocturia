import { test } from "vitest";
import assert from "node:assert/strict";
import {
  isSoftwareGpuRenderer,
  normalizeHardwareAccelerationMode,
  resolveHardwareAcceleration,
  shouldMountHeroTrailer,
  type HardwareProfile,
} from "./performance";

const HIGH_END_PROFILE: HardwareProfile = {
  hardwareConcurrency: 8,
  deviceMemory: 16,
  saveData: false,
  prefersReducedMotion: false,
  softwareRenderer: false,
};

const LOW_END_PROFILE: HardwareProfile = {
  hardwareConcurrency: 2,
  deviceMemory: 2,
  saveData: false,
  prefersReducedMotion: false,
  softwareRenderer: false,
};

test("normalizeHardwareAccelerationMode safely defaults invalid inputs to auto", () => {
  assert.equal(normalizeHardwareAccelerationMode("auto"), "auto");
  assert.equal(normalizeHardwareAccelerationMode("enabled"), "enabled");
  assert.equal(normalizeHardwareAccelerationMode("disabled"), "disabled");
  assert.equal(normalizeHardwareAccelerationMode("turbo"), "auto");
  assert.equal(normalizeHardwareAccelerationMode(null), "auto");
});

test("isSoftwareGpuRenderer flags SwiftShader and llvmpipe software renderers", () => {
  assert.equal(isSoftwareGpuRenderer("Google SwiftShader"), true);
  assert.equal(isSoftwareGpuRenderer("llvmpipe (LLVM 15.0.7, 256 bits)"), true);
  assert.equal(isSoftwareGpuRenderer("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)"), false);
  assert.equal(isSoftwareGpuRenderer(null), false);
});

test("resolveHardwareAcceleration enables GPU compositing on capable desktop in auto mode", () => {
  const resolved = resolveHardwareAcceleration("auto", HIGH_END_PROFILE);
  assert.equal(resolved.effectiveMode, "gpu");
  assert.equal(resolved.gpuCompositing, true);
  assert.equal(resolved.heavyBlur, true);
  assert.equal(resolved.animatedAurora, true);
  assert.equal(resolved.autoTrailers, true);
});

test("resolveHardwareAcceleration switches to CPU eco mode automatically on low-spec or Save-Data devices", () => {
  const lowSpec = resolveHardwareAcceleration("auto", LOW_END_PROFILE);
  assert.equal(lowSpec.effectiveMode, "off");
  assert.equal(lowSpec.gpuCompositing, false);
  assert.equal(lowSpec.heavyBlur, false);
  assert.equal(lowSpec.animatedAurora, false);
  assert.equal(lowSpec.autoTrailers, false);

  const saveData = resolveHardwareAcceleration("auto", HIGH_END_PROFILE, { dataSaver: true });
  assert.equal(saveData.effectiveMode, "off");
  assert.equal(saveData.heavyBlur, false);
});

test("resolveHardwareAcceleration respects manual enabled and disabled overrides", () => {
  const forcedOn = resolveHardwareAcceleration("enabled", LOW_END_PROFILE);
  assert.equal(forcedOn.effectiveMode, "gpu");
  assert.equal(forcedOn.gpuCompositing, true);

  const forcedOff = resolveHardwareAcceleration("disabled", HIGH_END_PROFILE);
  assert.equal(forcedOff.effectiveMode, "off");
  assert.equal(forcedOff.gpuCompositing, false);
  assert.equal(forcedOff.heavyBlur, false);
  assert.equal(forcedOff.filmGrain, false);
});

test("shouldMountHeroTrailer blocks YouTube iframe before user interaction or when offscreen/eco", () => {
  const base = {
    trailerAvailable: true,
    backgroundTrailers: true,
    dataSaver: false,
    reducedMotion: false,
    hardwareAcceleration: "gpu" as const,
    hasUserInteracted: true,
    isHeroVisible: true,
    isDocumentVisible: true,
  };

  assert.equal(shouldMountHeroTrailer(base), true);
  assert.equal(shouldMountHeroTrailer({ ...base, hasUserInteracted: false }), false);
  assert.equal(shouldMountHeroTrailer({ ...base, isHeroVisible: false }), false);
  assert.equal(shouldMountHeroTrailer({ ...base, isDocumentVisible: false }), false);
  assert.equal(shouldMountHeroTrailer({ ...base, hardwareAcceleration: "off" }), false);
  assert.equal(shouldMountHeroTrailer({ ...base, dataSaver: true }), false);
  assert.equal(shouldMountHeroTrailer({ ...base, reducedMotion: true }), false);
});
