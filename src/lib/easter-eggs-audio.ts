import type { UniverseThemeId } from "./easter-eggs";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Plays a short, refined, low-volume Web Audio signature chime when entering a secret universe.
 * Silently no-ops if muted, reduced motion, or AudioContext is unavailable/blocked.
 */
export function playUniverseChime(universe: UniverseThemeId, muted = false): void {
  if (muted || typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.06, now);
    master.connect(ctx.destination);

    const scheduleNote = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType,
      peak = 0.8,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peak, now + startOffset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (universe === "arcade") {
      // Crisp 16-bit console boot arpeggio (C5 - E5 - G5 - C6)
      scheduleNote(523.25, 0.0, 0.12, "square", 0.55);
      scheduleNote(659.25, 0.09, 0.12, "square", 0.55);
      scheduleNote(783.99, 0.18, 0.14, "square", 0.6);
      scheduleNote(1046.5, 0.28, 0.36, "triangle", 0.85);
    } else if (universe === "torii") {
      // Warm Japanese pentatonic bell chord (D4 - A4 - E5)
      scheduleNote(293.66, 0.0, 0.95, "sine", 0.75);
      scheduleNote(440.0, 0.12, 0.95, "sine", 0.6);
      scheduleNote(659.25, 0.26, 1.05, "triangle", 0.45);
    } else if (universe === "kaze") {
      // Airy sunlit harp shimmer (F4 - A4 - C5 - G5)
      scheduleNote(349.23, 0.0, 0.65, "sine", 0.6);
      scheduleNote(440.0, 0.1, 0.65, "sine", 0.55);
      scheduleNote(523.25, 0.2, 0.7, "sine", 0.55);
      scheduleNote(783.99, 0.32, 0.85, "sine", 0.4);
    } else if (universe === "neotokyo") {
      // Deep cyber neural-link synth swell
      scheduleNote(110.0, 0.0, 0.75, "sawtooth", 0.35);
      scheduleNote(220.0, 0.06, 0.6, "triangle", 0.5);
      scheduleNote(440.0, 0.2, 0.45, "sine", 0.45);
      scheduleNote(659.25, 0.32, 0.55, "sine", 0.38);
    } else {
      // Astral crystalline constellation chord
      scheduleNote(392.0, 0.0, 1.1, "sine", 0.55);
      scheduleNote(493.88, 0.12, 1.1, "sine", 0.5);
      scheduleNote(587.33, 0.24, 1.15, "sine", 0.48);
      scheduleNote(783.99, 0.38, 1.25, "triangle", 0.42);
      scheduleNote(1174.66, 0.52, 1.2, "sine", 0.28);
    }
  } catch {
    // ignore Web Audio errors on restricted devices
  }
}
