import type { TrailerPlaybackState } from "./trailers";

/** Show the crisp 16:9 anime episode still for 5 seconds before launching the trailer. */
export const HERO_STILL_INTRO_MS = 5_000;

/** Fallback display duration when an anime has no trailer or its trailer fails to embed. */
export const HERO_NO_TRAILER_SLIDE_MS = 9_000;

/** Max time to wait after mounting a trailer before falling forward if the embed fails to start. */
export const HERO_TRAILER_BOOT_TIMEOUT_MS = 10_000;

export interface HeroTrailerEligibilityInput {
  hasTrailer: boolean;
  dataSaver: boolean;
  backgroundTrailers: boolean;
  userForced: boolean;
}

export function shouldScheduleAutoTrailer(input: HeroTrailerEligibilityInput): boolean {
  if (!input.hasTrailer) return false;
  if (input.userForced) return true;
  return input.backgroundTrailers && !input.dataSaver;
}

export function getAutoTrailerMountDelayMs(options: { userForced: boolean }): number {
  return options.userForced ? 0 : HERO_STILL_INTRO_MS;
}

export type HeroAdvanceDecision =
  | { mode: "hold" }
  | { mode: "wait-for-trailer-mount" }
  | { mode: "wait-for-trailer-end" }
  | { mode: "advance-now" }
  | { mode: "timer"; delayMs: number };

export interface HeroAdvanceInput {
  slideCount: number;
  hasTrailer: boolean;
  autoTrailerEnabled: boolean;
  mountTrailer: boolean;
  trailerState: TrailerPlaybackState | "idle";
  trailerErrored: boolean;
  paused: boolean;
  muted: boolean;
}

/**
 * Pure state machine deciding when the Home Hero carousel may advance to the next poster:
 * - While waiting the initial 5s episode-still window: never cut short.
 * - While a trailer is playing or buffering: wait strictly until the trailer finishes ("ended").
 * - When a trailer finishes ("ended"): advance immediately to the next slide.
 * - If no trailer exists, embed fails, or playback fails to start after boot timeout: rotate cleanly.
 */
export function resolveHeroAdvanceDecision(input: HeroAdvanceInput): HeroAdvanceDecision {
  if (input.slideCount <= 1) {
    return { mode: "hold" };
  }

  if (input.hasTrailer && input.autoTrailerEnabled && !input.trailerErrored) {
    if (!input.mountTrailer) {
      return { mode: "wait-for-trailer-mount" };
    }
    if (input.trailerState === "ended") {
      return { mode: "advance-now" };
    }
    if (input.trailerState === "playing" || input.trailerState === "buffering") {
      return { mode: "wait-for-trailer-end" };
    }
    if (input.trailerState === "paused" && (!input.muted || input.paused)) {
      return { mode: "wait-for-trailer-end" };
    }
    return { mode: "timer", delayMs: HERO_TRAILER_BOOT_TIMEOUT_MS };
  }

  if (input.paused) {
    return { mode: "hold" };
  }

  return { mode: "timer", delayMs: HERO_NO_TRAILER_SLIDE_MS };
}
