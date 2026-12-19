export type PosterStaggerMode = "grid" | "rail";

export interface PosterStaggerOptions {
  mode?: PosterStaggerMode | undefined;
  stepMs?: number | undefined;
  wrapSize?: number | undefined;
  maxIndex?: number | undefined;
}

/**
 * Computes a smooth, bounded entrance delay (in milliseconds) so anime posters
 * appear one after another in a cinema wave without slowing down deep rows or
 * horizontal rails.
 */
export function computePosterStaggerDelayMs(
  index: number,
  options: PosterStaggerOptions = {},
): number {
  const safeIndex = Number.isFinite(index) && index > 0 ? Math.floor(index) : 0;
  const mode = options.mode ?? "grid";
  const stepMs = options.stepMs ?? (mode === "rail" ? 100 : 90);

  if (mode === "rail") {
    const maxIndex = options.maxIndex ?? 7;
    return Math.min(safeIndex, Math.max(0, maxIndex)) * stepMs;
  }

  const wrapSize = Math.max(1, options.wrapSize ?? 6);
  return (safeIndex % wrapSize) * stepMs;
}

/**
 * Determines whether poster entrance animations should be skipped for
 * accessibility, cinema mode, or disabled hardware acceleration.
 */
export function isPosterMotionDisabled(params: {
  reducedMotion?: boolean | undefined;
  cinemaMode?: boolean | undefined;
  effectiveHardwareAcceleration?: string | undefined;
}): boolean {
  return Boolean(
    params.reducedMotion || params.cinemaMode || params.effectiveHardwareAcceleration === "off",
  );
}
