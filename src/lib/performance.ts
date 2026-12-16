import { useEffect, useState } from "react";

export type HardwareAccelerationMode = "auto" | "enabled" | "disabled";
export type EffectiveHardwareAcceleration = "gpu" | "off";

export interface HardwareProfile {
  hardwareConcurrency: number | null;
  deviceMemory: number | null;
  saveData: boolean;
  prefersReducedMotion: boolean;
  softwareRenderer: boolean;
}

export interface ResolvedHardwareAcceleration {
  mode: HardwareAccelerationMode;
  effectiveMode: EffectiveHardwareAcceleration;
  reason: string;
  gpuCompositing: boolean;
  heavyBlur: boolean;
  animatedAurora: boolean;
  interactiveAurora: boolean;
  filmGrain: boolean;
  autoTrailers: boolean;
}

export interface HeroTrailerDecisionInput {
  trailerAvailable: boolean;
  backgroundTrailers: boolean;
  dataSaver: boolean;
  reducedMotion: boolean;
  hardwareAcceleration: EffectiveHardwareAcceleration;
  hasUserInteracted: boolean;
  isHeroVisible: boolean;
  isDocumentVisible: boolean;
}

const SOFTWARE_RENDERER_PATTERN =
  /(swiftshader|llvmpipe|software|microsoft basic render|mesa offscreen|angle.*warp)/i;

export function normalizeHardwareAccelerationMode(value: unknown): HardwareAccelerationMode {
  if (value === "enabled" || value === "disabled" || value === "auto") {
    return value;
  }
  return "auto";
}

export function isSoftwareGpuRenderer(renderer: string | null | undefined): boolean {
  if (!renderer) return false;
  return SOFTWARE_RENDERER_PATTERN.test(renderer);
}

let cachedProfile: HardwareProfile | null = null;

/**
 * Inspecte légèrement les capacités matérielles sans bloquer le thread principal
 * ni conserver de contexte WebGL ouvert.
 */
export function detectHardwareProfile(): HardwareProfile {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      hardwareConcurrency: null,
      deviceMemory: null,
      saveData: false,
      prefersReducedMotion: false,
      softwareRenderer: false,
    };
  }
  if (cachedProfile) return cachedProfile;

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };

  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === "number" && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : null;
  const deviceMemory =
    typeof nav.deviceMemory === "number" && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  const saveData = Boolean(nav.connection?.saveData);
  const prefersReducedMotion = Boolean(
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );

  const profile: HardwareProfile = {
    hardwareConcurrency,
    deviceMemory,
    saveData,
    prefersReducedMotion,
    softwareRenderer: false,
  };
  cachedProfile = profile;
  return profile;
}

export function resolveHardwareAcceleration(
  mode: HardwareAccelerationMode,
  profile: HardwareProfile,
  options?: { dataSaver?: boolean; reducedMotion?: boolean },
): ResolvedHardwareAcceleration {
  const dataSaver = Boolean(options?.dataSaver || profile.saveData);
  const reducedMotion = Boolean(options?.reducedMotion || profile.prefersReducedMotion);

  if (mode === "disabled") {
    return {
      mode,
      effectiveMode: "off",
      reason: "Désactivée manuellement (mode Éco CPU)",
      gpuCompositing: false,
      heavyBlur: false,
      animatedAurora: false,
      interactiveAurora: false,
      filmGrain: false,
      autoTrailers: false,
    };
  }

  if (mode === "enabled") {
    return {
      mode,
      effectiveMode: "gpu",
      reason: "Activée manuellement (accélération GPU forcée)",
      gpuCompositing: true,
      heavyBlur: !dataSaver,
      animatedAurora: !reducedMotion && !dataSaver,
      interactiveAurora: !reducedMotion && !dataSaver,
      filmGrain: !dataSaver,
      autoTrailers: !dataSaver && !reducedMotion,
    };
  }

  const lowCpu = profile.hardwareConcurrency !== null && profile.hardwareConcurrency <= 2;
  const lowRam = profile.deviceMemory !== null && profile.deviceMemory <= 2;

  if (dataSaver || profile.softwareRenderer || lowCpu || lowRam) {
    const reason = dataSaver
      ? "Mode Éco activé automatiquement (économie de données)"
      : profile.softwareRenderer
        ? "Mode Éco activé automatiquement (rendu logiciel détecté)"
        : "Mode Éco activé automatiquement (configuration légère détectée)";
    return {
      mode,
      effectiveMode: "off",
      reason,
      gpuCompositing: false,
      heavyBlur: false,
      animatedAurora: false,
      interactiveAurora: false,
      filmGrain: false,
      autoTrailers: false,
    };
  }

  return {
    mode,
    effectiveMode: "gpu",
    reason: "Activée automatiquement (GPU disponible)",
    gpuCompositing: true,
    heavyBlur: true,
    animatedAurora: !reducedMotion,
    interactiveAurora: !reducedMotion,
    filmGrain: true,
    autoTrailers: !reducedMotion,
  };
}

export function shouldMountHeroTrailer(input: HeroTrailerDecisionInput): boolean {
  if (!input.trailerAvailable) return false;
  if (!input.backgroundTrailers) return false;
  if (input.dataSaver || input.reducedMotion) return false;
  if (input.hardwareAcceleration === "off") return false;
  if (!input.hasUserInteracted) return false;
  if (!input.isHeroVisible || !input.isDocumentVisible) return false;
  return true;
}

export function useIsDesktopViewport(): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

export function useDeferredMount(delayMs = 250): boolean {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const activate = () => {
      if (!cancelled) setMounted(true);
    };

    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(activate, { timeout: Math.max(400, delayMs + 600) });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timer = window.setTimeout(activate, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [delayMs]);

  return mounted;
}
