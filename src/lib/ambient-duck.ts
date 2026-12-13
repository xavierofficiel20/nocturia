export const AMBIENT_DUCK_EVENT = "nocturia:ambient-duck";

/**
 * Signals AmbientMusic to pause while an in-app audio tool (Jukebox, Blind Test, OP/ED preview)
 * is playing, and smoothly resume once released.
 */
export function setAmbientMusicDucked(ducked: boolean): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(AMBIENT_DUCK_EVENT, { detail: { ducked } }));
}
