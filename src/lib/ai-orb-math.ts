/**
 * Nocturia IA — Fonctions pures de calcul pour l'orbe 3D (suivi du regard),
 * la dictée vocale à montagne ASCII + particules et les modes NVIDIA NIM.
 */
import type { ReasoningLevel } from "./ai.catalog";

export type OrbChatPresetId = "Swift" | "Balanced" | "Deep";

export interface OrbModelPreset {
  id: OrbChatPresetId;
  label: string;
  description: string;
  level: 1 | 2 | 3;
  provider: "nvidia";
  model: string;
  reasoning: ReasoningLevel;
}

export const ORB_MODEL_PRESETS: readonly OrbModelPreset[] = [
  {
    id: "Swift",
    label: "Rapide",
    description: "Réponses courtes et directes",
    level: 1,
    provider: "nvidia",
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    reasoning: "off",
  },
  {
    id: "Balanced",
    label: "Équilibré",
    description: "Idéal pour discuter au quotidien",
    level: 2,
    provider: "nvidia",
    model: "meta/llama-3.3-70b-instruct",
    reasoning: "low",
  },
  {
    id: "Deep",
    label: "Approfondi",
    description: "Prend le temps de bien détailler",
    level: 3,
    provider: "nvidia",
    model: "nvidia/nemotron-3-ultra-550b-a55b",
    reasoning: "high",
  },
] as const;

export function getOrbModelPreset(id: OrbChatPresetId): OrbModelPreset {
  return ORB_MODEL_PRESETS.find((p) => p.id === id) ?? ORB_MODEL_PRESETS[1]!;
}

export interface OrbGazeInput {
  pointerX: number;
  pointerY: number;
  orbCenterX: number;
  orbCenterY: number;
  maxEyeOffsetPx?: number;
  maxTiltDeg?: number;
  influenceRadiusPx?: number;
}

export interface OrbGazeVector {
  eyeX: number;
  eyeY: number;
  tiltX: number;
  tiltY: number;
  intensity: number;
  highlightX: number;
  highlightY: number;
}

export function computeOrbGaze(input: OrbGazeInput): OrbGazeVector {
  const maxEye = Math.max(2, input.maxEyeOffsetPx ?? 8.5);
  const maxTilt = Math.max(1, input.maxTiltDeg ?? 14);
  const radius = Math.max(80, input.influenceRadiusPx ?? 340);

  const dx = input.pointerX - input.orbCenterX;
  const dy = input.pointerY - input.orbCenterY;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist < 0.001) {
    return {
      eyeX: 0,
      eyeY: 0,
      tiltX: 0,
      tiltY: 0,
      intensity: 0,
      highlightX: 52,
      highlightY: 42,
    };
  }

  const norm = Math.tanh(dist / radius);
  const ux = dx / dist;
  const uy = dy / dist;

  const eyeX = Math.round(ux * maxEye * norm * 100) / 100;
  const eyeY = Math.round(uy * maxEye * norm * 100) / 100;
  const tiltY = Math.round(ux * maxTilt * norm * 100) / 100;
  const tiltX = Math.round(-uy * maxTilt * norm * 100) / 100;
  const highlightX = Math.round((50 + ux * 24 * norm) * 10) / 10;
  const highlightY = Math.round((46 + uy * 22 * norm) * 10) / 10;

  return {
    eyeX,
    eyeY,
    tiltX,
    tiltY,
    intensity: Math.round(norm * 1000) / 1000,
    highlightX: Math.max(22, Math.min(78, highlightX)),
    highlightY: Math.max(22, Math.min(78, highlightY)),
  };
}

export const VOICE_ASCII_CHARS = " .,:;+*?%#@W8&$0M";

export function buildAsciiSoundMountain(options: {
  columns: number;
  rows: number;
  level: number;
  phase: number;
  spectrum?: readonly number[];
}): string[] {
  const cols = Math.max(16, Math.min(96, Math.floor(options.columns)));
  const rows = Math.max(3, Math.min(10, Math.floor(options.rows)));
  const clampedLevel = Math.max(0.06, Math.min(1, options.level));
  const center = (cols - 1) / 2;

  const grid: string[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => " "),
  );

  for (let col = 0; col < cols; col += 1) {
    const distNorm = Math.abs(col - center) / Math.max(1, center);
    const pyramidEnvelope = Math.max(0, 1 - distNorm * 1.08) ** 1.45;
    const specIdx = options.spectrum?.length
      ? Math.min(options.spectrum.length - 1, Math.floor(distNorm * options.spectrum.length))
      : -1;
    const specBoost =
      specIdx >= 0 && options.spectrum
        ? Math.max(0, Math.min(1, options.spectrum[specIdx] ?? 0))
        : 0;

    const wave =
      0.5 +
      0.32 * Math.sin(col * 0.42 + options.phase * 3.1) +
      0.18 * Math.cos(col * 0.85 - options.phase * 4.7);
    const amplitude = Math.min(
      1,
      pyramidEnvelope * (0.28 + clampedLevel * 0.88) * (0.65 + wave * 0.45) +
        specBoost * pyramidEnvelope * 0.45,
    );
    const colHeight = Math.round(amplitude * rows);

    for (let h = 0; h < colHeight; h += 1) {
      const row = rows - 1 - h;
      const density =
        (1 - h / Math.max(1, colHeight)) * 0.62 +
        (1 - distNorm) * 0.25 +
        (Math.sin(col * 1.7 + row * 2.3 + options.phase * 6) * 0.5 + 0.5) * 0.22;
      const charIndex = Math.max(
        1,
        Math.min(
          VOICE_ASCII_CHARS.length - 1,
          Math.floor(density * (VOICE_ASCII_CHARS.length - 1)),
        ),
      );
      grid[row]![col] = VOICE_ASCII_CHARS[charIndex] ?? "#";
    }
  }

  return grid.map((line) => line.join(""));
}

export function formatVoiceElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function scrambleRevealingWord(word: string, progress: number, seed = 0): string {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 0.99) return word;
  const glyphs = ".:;*+#%@$";
  let out = "";
  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i]!;
    if (ch === " ") {
      out += " ";
      continue;
    }
    const threshold = (i + 0.5) / Math.max(1, word.length);
    if (p >= threshold) {
      out += ch;
    } else {
      const idx = Math.abs(Math.floor(seed * 7 + i * 13)) % glyphs.length;
      out += glyphs[idx] ?? "*";
    }
  }
  return out;
}

export function resolveFrenchTimeOfDay(hour: number): "matin" | "après-midi" | "soir" | "nuit" {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 12) return "matin";
  if (h >= 12 && h < 18) return "après-midi";
  if (h >= 18 && h < 23) return "soir";
  return "nuit";
}
