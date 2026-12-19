export const INTRO_SESSION_KEY = "nocturia.cinema_intro_seen";
export const INTRO_TOTAL_DURATION_MS = 2350;
export const INTRO_MAX_WAIT_MS = 4500;

export interface IntroSpectrumStripe {
  id: string;
  leftPct: number;
  widthPct: number;
  color: string;
  secondaryColor: string;
  opacity: number;
  delayMs: number;
  scaleOriginY: "top" | "bottom" | "center";
  driftPx: number;
}

/**
 * Deterministic vertical light-spectrum stripes blending Nocturia's signature
 * violet palette with anime accent hues (sakura, cyan, amber, emerald).
 */
export const INTRO_SPECTRUM_STRIPES: readonly IntroSpectrumStripe[] = [
  {
    id: "s01",
    leftPct: 0,
    widthPct: 4.5,
    color: "#1e1b4b",
    secondaryColor: "#4f46e5",
    opacity: 0.92,
    delayMs: 0,
    scaleOriginY: "bottom",
    driftPx: -18,
  },
  {
    id: "s02",
    leftPct: 4.0,
    widthPct: 3.2,
    color: "#38bdf8",
    secondaryColor: "#1d4ed8",
    opacity: 0.85,
    delayMs: 35,
    scaleOriginY: "top",
    driftPx: 22,
  },
  {
    id: "s03",
    leftPct: 6.8,
    widthPct: 2.2,
    color: "#60a5fa",
    secondaryColor: "#6366f1",
    opacity: 0.9,
    delayMs: 20,
    scaleOriginY: "center",
    driftPx: -14,
  },
  {
    id: "s04",
    leftPct: 8.8,
    widthPct: 4.8,
    color: "#7c3aed",
    secondaryColor: "#2e1065",
    opacity: 0.95,
    delayMs: 50,
    scaleOriginY: "bottom",
    driftPx: 12,
  },
  {
    id: "s05",
    leftPct: 13.2,
    widthPct: 1.8,
    color: "#c084fc",
    secondaryColor: "#f5f0e6",
    opacity: 0.82,
    delayMs: 10,
    scaleOriginY: "top",
    driftPx: -26,
  },
  {
    id: "s06",
    leftPct: 14.8,
    widthPct: 3.6,
    color: "#0c0a1a",
    secondaryColor: "#581c87",
    opacity: 0.96,
    delayMs: 65,
    scaleOriginY: "center",
    driftPx: 8,
  },
  {
    id: "s07",
    leftPct: 18.0,
    widthPct: 2.4,
    color: "#f43f5e",
    secondaryColor: "#9333ea",
    opacity: 0.88,
    delayMs: 30,
    scaleOriginY: "bottom",
    driftPx: -16,
  },
  {
    id: "s08",
    leftPct: 20.1,
    widthPct: 4.0,
    color: "#a855f7",
    secondaryColor: "#4c1d95",
    opacity: 0.94,
    delayMs: 45,
    scaleOriginY: "top",
    driftPx: 20,
  },
  {
    id: "s09",
    leftPct: 23.8,
    widthPct: 2.0,
    color: "#1e1033",
    secondaryColor: "#ec4899",
    opacity: 0.9,
    delayMs: 15,
    scaleOriginY: "center",
    driftPx: -10,
  },
  {
    id: "s10",
    leftPct: 25.5,
    widthPct: 3.2,
    color: "#ec4899",
    secondaryColor: "#7e22ce",
    opacity: 0.92,
    delayMs: 55,
    scaleOriginY: "bottom",
    driftPx: 14,
  },
  {
    id: "s11",
    leftPct: 28.4,
    widthPct: 1.6,
    color: "#fbbf24",
    secondaryColor: "#f43f5e",
    opacity: 0.78,
    delayMs: 25,
    scaleOriginY: "top",
    driftPx: -24,
  },
  {
    id: "s12",
    leftPct: 29.8,
    widthPct: 5.2,
    color: "#6d28d9",
    secondaryColor: "#140b29",
    opacity: 0.96,
    delayMs: 40,
    scaleOriginY: "center",
    driftPx: 10,
  },
  {
    id: "s13",
    leftPct: 34.6,
    widthPct: 2.8,
    color: "#e879f9",
    secondaryColor: "#8b5cf6",
    opacity: 0.94,
    delayMs: 5,
    scaleOriginY: "bottom",
    driftPx: -20,
  },
  {
    id: "s14",
    leftPct: 37.2,
    widthPct: 4.4,
    color: "#9333ea",
    secondaryColor: "#c084fc",
    opacity: 0.98,
    delayMs: 0,
    scaleOriginY: "center",
    driftPx: 16,
  },
  {
    id: "s15",
    leftPct: 41.3,
    widthPct: 2.6,
    color: "#f5f0e6",
    secondaryColor: "#a855f7",
    opacity: 0.86,
    delayMs: 12,
    scaleOriginY: "top",
    driftPx: -12,
  },
  {
    id: "s16",
    leftPct: 43.6,
    widthPct: 5.8,
    color: "#7c3aed",
    secondaryColor: "#d946ef",
    opacity: 0.98,
    delayMs: 18,
    scaleOriginY: "center",
    driftPx: 8,
  },
  {
    id: "s17",
    leftPct: 49.0,
    widthPct: 3.4,
    color: "#c084fc",
    secondaryColor: "#4f46e5",
    opacity: 0.96,
    delayMs: 8,
    scaleOriginY: "bottom",
    driftPx: -18,
  },
  {
    id: "s18",
    leftPct: 52.1,
    widthPct: 4.6,
    color: "#a855f7",
    secondaryColor: "#ec4899",
    opacity: 0.95,
    delayMs: 28,
    scaleOriginY: "top",
    driftPx: 22,
  },
  {
    id: "s19",
    leftPct: 56.4,
    widthPct: 2.2,
    color: "#f43f5e",
    secondaryColor: "#7c3aed",
    opacity: 0.9,
    delayMs: 42,
    scaleOriginY: "center",
    driftPx: -14,
  },
  {
    id: "s20",
    leftPct: 58.3,
    widthPct: 3.8,
    color: "#3b82f6",
    secondaryColor: "#8b5cf6",
    opacity: 0.92,
    delayMs: 22,
    scaleOriginY: "bottom",
    driftPx: 18,
  },
  {
    id: "s21",
    leftPct: 61.8,
    widthPct: 2.0,
    color: "#120c24",
    secondaryColor: "#6366f1",
    opacity: 0.95,
    delayMs: 58,
    scaleOriginY: "top",
    driftPx: -10,
  },
  {
    id: "s22",
    leftPct: 63.5,
    widthPct: 4.2,
    color: "#22d3ee",
    secondaryColor: "#6d28d9",
    opacity: 0.85,
    delayMs: 36,
    scaleOriginY: "center",
    driftPx: 20,
  },
  {
    id: "s23",
    leftPct: 67.4,
    widthPct: 3.0,
    color: "#8b5cf6",
    secondaryColor: "#312e81",
    opacity: 0.94,
    delayMs: 16,
    scaleOriginY: "bottom",
    driftPx: -16,
  },
  {
    id: "s24",
    leftPct: 70.1,
    widthPct: 2.2,
    color: "#34d399",
    secondaryColor: "#4f46e5",
    opacity: 0.72,
    delayMs: 48,
    scaleOriginY: "top",
    driftPx: 14,
  },
  {
    id: "s25",
    leftPct: 72.0,
    widthPct: 5.0,
    color: "#6d28d9",
    secondaryColor: "#1e1b4b",
    opacity: 0.95,
    delayMs: 32,
    scaleOriginY: "center",
    driftPx: -12,
  },
  {
    id: "s26",
    leftPct: 76.6,
    widthPct: 3.4,
    color: "#f59e0b",
    secondaryColor: "#db2777",
    opacity: 0.8,
    delayMs: 52,
    scaleOriginY: "bottom",
    driftPx: 22,
  },
  {
    id: "s27",
    leftPct: 79.7,
    widthPct: 4.6,
    color: "#9333ea",
    secondaryColor: "#3b0764",
    opacity: 0.95,
    delayMs: 24,
    scaleOriginY: "top",
    driftPx: -18,
  },
  {
    id: "s28",
    leftPct: 84.0,
    widthPct: 2.8,
    color: "#c084fc",
    secondaryColor: "#6366f1",
    opacity: 0.88,
    delayMs: 60,
    scaleOriginY: "center",
    driftPx: 12,
  },
  {
    id: "s29",
    leftPct: 86.5,
    widthPct: 4.8,
    color: "#4f46e5",
    secondaryColor: "#1e1b4b",
    opacity: 0.94,
    delayMs: 38,
    scaleOriginY: "bottom",
    driftPx: -14,
  },
  {
    id: "s30",
    leftPct: 91.0,
    widthPct: 4.0,
    color: "#db2777",
    secondaryColor: "#7c3aed",
    opacity: 0.88,
    delayMs: 44,
    scaleOriginY: "top",
    driftPx: 16,
  },
  {
    id: "s31",
    leftPct: 94.7,
    widthPct: 5.5,
    color: "#2e1065",
    secondaryColor: "#7c3aed",
    opacity: 0.96,
    delayMs: 20,
    scaleOriginY: "center",
    driftPx: -10,
  },
];

export interface ShouldPlayIntroParams {
  reducedMedia?: boolean | undefined;
  seen?: boolean | undefined;
  enabledBySite?: boolean | undefined;
  enabledByUser?: boolean | undefined;
  cinemaMode?: boolean | undefined;
  reducedMotion?: boolean | undefined;
  effectiveHardwareAcceleration?: string | undefined;
}

export function shouldPlayCinemaIntro(params: ShouldPlayIntroParams): boolean {
  if (params.reducedMedia) return false;
  if (params.seen) return false;
  if (params.enabledBySite === false) return false;
  if (params.enabledByUser === false) return false;
  if (params.cinemaMode) return false;
  if (params.reducedMotion) return false;
  if (params.effectiveHardwareAcceleration === "off") return false;
  return true;
}

/**
 * Waits until the document, web fonts, and visible images have settled
 * (bounded by maxWaitMs so slow external images can never trap the screen).
 * Returns a cancel function.
 */
export function waitForSiteReady(onReady: () => void, maxWaitMs = INTRO_MAX_WAIT_MS): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    onReady();
    return () => undefined;
  }

  let settled = false;
  let raf1: number | undefined;
  let raf2: number | undefined;
  const imgCleanups: Array<() => void> = [];
  const fallbackTimer = window.setTimeout(() => finish(), Math.max(800, maxWaitMs));

  const finish = () => {
    if (settled) return;
    settled = true;
    if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    if (raf1 !== undefined) window.cancelAnimationFrame(raf1);
    if (raf2 !== undefined) window.cancelAnimationFrame(raf2);
    for (const cleanup of imgCleanups) cleanup();
    onReady();
  };

  const finishAfterPaint = () => {
    if (settled) return;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(finish);
    });
  };

  const waitForImagesAndFonts = () => {
    if (settled) return;
    const pending: Array<Promise<unknown>> = [];

    if (document.fonts?.ready) {
      pending.push(document.fonts.ready.catch(() => undefined));
    }

    const viewportBottom = window.innerHeight * 1.15;
    const imgs = Array.from(document.querySelectorAll("img"));
    for (const img of imgs) {
      if (img.complete) continue;
      const rect = img.getBoundingClientRect();
      if (rect.top > viewportBottom || rect.width === 0 || rect.height === 0) continue;
      pending.push(
        new Promise<void>((resolve) => {
          const done = () => {
            img.removeEventListener("load", done);
            img.removeEventListener("error", done);
            resolve();
          };
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          imgCleanups.push(done);
        }),
      );
    }

    if (pending.length === 0) {
      finishAfterPaint();
      return;
    }

    void Promise.allSettled(pending).then(() => {
      finishAfterPaint();
    });
  };

  const onWindowLoad = () => {
    waitForImagesAndFonts();
  };

  if (document.readyState === "complete") {
    waitForImagesAndFonts();
  } else {
    window.addEventListener("load", onWindowLoad, { once: true });
    imgCleanups.push(() => window.removeEventListener("load", onWindowLoad));
  }

  return () => {
    settled = true;
    if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    if (raf1 !== undefined) window.cancelAnimationFrame(raf1);
    if (raf2 !== undefined) window.cancelAnimationFrame(raf2);
    for (const cleanup of imgCleanups) cleanup();
  };
}
