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

export type OrbEmotionId =
  | "neutral"
  | "happy"
  | "wink"
  | "surprised"
  | "curious"
  | "shy"
  | "excited"
  | "sleepy"
  | "mischievous"
  | "love"
  | "focused"
  | "like"
  | "dislike";

export type OrbAnimeSentiment = "like" | "dislike";
export type OrbHeadGesture = "none" | "nod" | "shake";
export type OrbMouthVariant = "none" | "smile" | "grin" | "open_happy" | "frown" | "wavy" | "pout";

export interface OrbAnimeReaction {
  sentiment: OrbAnimeSentiment;
  mouth: Exclude<OrbMouthVariant, "none">;
  emotion: OrbAnimeSentiment;
  headGesture: Exclude<OrbHeadGesture, "none">;
  label: string;
  animeId?: number | null;
  animeTitle?: string | null;
  durationMs: number;
  key: number;
}

export interface OrbEmotionMeta {
  id: OrbEmotionId;
  label: string;
  headTiltDeg: number;
  bounceScale: number;
}

export const ORB_CLICK_EMOTIONS: readonly OrbEmotionMeta[] = [
  { id: "happy", label: "Content", headTiltDeg: 0, bounceScale: 1.1 },
  { id: "wink", label: "Clin d'œil", headTiltDeg: -6, bounceScale: 1.08 },
  { id: "surprised", label: "Surpris", headTiltDeg: 0, bounceScale: 1.14 },
  { id: "curious", label: "Curieux", headTiltDeg: 9, bounceScale: 1.06 },
  { id: "shy", label: "Timide", headTiltDeg: -5, bounceScale: 1.02 },
  { id: "excited", label: "Enthousiaste", headTiltDeg: 3, bounceScale: 1.13 },
  { id: "sleepy", label: "Paisible", headTiltDeg: 4, bounceScale: 0.98 },
  { id: "mischievous", label: "Espiègle", headTiltDeg: -7, bounceScale: 1.07 },
  { id: "love", label: "Adore", headTiltDeg: 0, bounceScale: 1.12 },
  { id: "focused", label: "Concentré", headTiltDeg: 0, bounceScale: 1.05 },
] as const;

export const ORB_LIKE_MOUTHS: readonly Exclude<OrbMouthVariant, "none">[] = [
  "smile",
  "grin",
  "open_happy",
] as const;

export const ORB_DISLIKE_MOUTHS: readonly Exclude<OrbMouthVariant, "none">[] = [
  "frown",
  "wavy",
  "pout",
] as const;

export const YUME_ANIME_REACTION_EVENT = "nocturia:yume-anime-reaction";
export const YUME_HOVER_REACTION_COOLDOWN_MS = 22_000;
export const YUME_HOVER_REACTION_PROBABILITY = 0.2;
export const YUME_REACTION_DURATION_MS = 3_400;

export interface YumeAnimeReactionEventDetail {
  source: "anime_page" | "card_hover";
  animeId?: number | null;
  title?: string | null;
  averageScore?: number | null;
  force?: boolean;
  sentiment?: OrbAnimeSentiment;
}

export function getOrbEmotionMeta(id: OrbEmotionId): OrbEmotionMeta {
  if (id === "neutral") {
    return { id: "neutral", label: "Calme", headTiltDeg: 0, bounceScale: 1 };
  }
  if (id === "like") {
    return { id: "like", label: "J'aime bien !", headTiltDeg: 3, bounceScale: 1.1 };
  }
  if (id === "dislike") {
    return { id: "dislike", label: "Pas fan…", headTiltDeg: -4, bounceScale: 0.98 };
  }
  return ORB_CLICK_EMOTIONS.find((emotion) => emotion.id === id) ?? ORB_CLICK_EMOTIONS[0]!;
}

/**
 * Picks a hover emotion guaranteed to differ from `current` (and avoiding `recent`
 * when possible so consecutive hovers cycle cleanly through distinct expressions).
 */
export function pickNextOrbEmotion(
  current: OrbEmotionId,
  recent: readonly OrbEmotionId[] = [],
  randomValue = Math.random(),
): OrbEmotionId {
  const safeRand = Number.isFinite(randomValue) ? Math.max(0, Math.min(0.999999, randomValue)) : 0;
  const freshPool = ORB_CLICK_EMOTIONS.filter((e) => e.id !== current && !recent.includes(e.id));
  const candidates =
    freshPool.length > 0 ? freshPool : ORB_CLICK_EMOTIONS.filter((e) => e.id !== current);
  const idx = Math.floor(safeRand * candidates.length) % candidates.length;
  return candidates[idx]?.id ?? "happy";
}

/**
 * Decides playfully whether Yume likes or dislikes an anime.
 * Weighted by AniList score (out of 100) so classics are usually appreciated
 * while still allowing fun hot-takes and clear dislikes.
 */
export function pickAnimeReactionSentiment(input: {
  averageScore?: number | null;
  randomValue?: number;
}): OrbAnimeSentiment {
  const rand =
    typeof input.randomValue === "number" && Number.isFinite(input.randomValue)
      ? Math.max(0, Math.min(0.999999, input.randomValue))
      : Math.random();
  const score =
    typeof input.averageScore === "number" && Number.isFinite(input.averageScore)
      ? input.averageScore
      : null;

  let likeThreshold = 0.56;
  if (score !== null && score > 0) {
    if (score >= 85) likeThreshold = 0.84;
    else if (score >= 76) likeThreshold = 0.68;
    else if (score >= 65) likeThreshold = 0.48;
    else likeThreshold = 0.22;
  }

  return rand < likeThreshold ? "like" : "dislike";
}

export function pickOrbMouthForSentiment(
  sentiment: OrbAnimeSentiment,
  randomValue = Math.random(),
): Exclude<OrbMouthVariant, "none"> {
  const safeRand = Number.isFinite(randomValue) ? Math.max(0, Math.min(0.999999, randomValue)) : 0;
  const pool = sentiment === "like" ? ORB_LIKE_MOUTHS : ORB_DISLIKE_MOUTHS;
  const idx = Math.floor(safeRand * pool.length) % pool.length;
  return pool[idx] ?? (sentiment === "like" ? "smile" : "frown");
}

export function createOrbAnimeReaction(input: {
  sentiment: OrbAnimeSentiment;
  animeId?: number | null;
  animeTitle?: string | null;
  randomValue?: number;
  durationMs?: number;
  key?: number;
}): OrbAnimeReaction {
  const mouth = pickOrbMouthForSentiment(input.sentiment, input.randomValue);
  const titleSuffix = input.animeTitle?.trim() ? ` · ${input.animeTitle.trim()}` : "";
  return {
    sentiment: input.sentiment,
    mouth,
    emotion: input.sentiment,
    headGesture: input.sentiment === "like" ? "nod" : "shake",
    label: input.sentiment === "like" ? `J'aime bien${titleSuffix}` : `Pas convaincu${titleSuffix}`,
    animeId: input.animeId ?? null,
    animeTitle: input.animeTitle ?? null,
    durationMs: input.durationMs ?? YUME_REACTION_DURATION_MS,
    key: input.key ?? Date.now(),
  };
}

export function shouldTriggerHoverAnimeReaction(input: {
  lastReactionAtMs: number;
  nowMs: number;
  cooldownMs?: number;
  probability?: number;
  randomValue?: number;
}): boolean {
  const cooldown = Math.max(0, input.cooldownMs ?? YUME_HOVER_REACTION_COOLDOWN_MS);
  if (input.lastReactionAtMs > 0 && input.nowMs - input.lastReactionAtMs < cooldown) {
    return false;
  }
  const probability = Math.max(
    0,
    Math.min(1, input.probability ?? YUME_HOVER_REACTION_PROBABILITY),
  );
  const safeRand =
    typeof input.randomValue === "number" && Number.isFinite(input.randomValue)
      ? Math.max(0, Math.min(0.999999, input.randomValue))
      : Math.random();
  return safeRand < probability;
}

export function emitYumeAnimeCardHover(detail: {
  animeId: number;
  title?: string | null;
  averageScore?: number | null;
}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<YumeAnimeReactionEventDetail>(YUME_ANIME_REACTION_EVENT, {
      detail: {
        source: "card_hover",
        animeId: detail.animeId,
        title: detail.title ?? null,
        averageScore: detail.averageScore ?? null,
      },
    }),
  );
}

export function emitYumeAnimePageView(detail: {
  animeId: number;
  title?: string | null;
  averageScore?: number | null;
}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<YumeAnimeReactionEventDetail>(YUME_ANIME_REACTION_EVENT, {
      detail: {
        source: "anime_page",
        animeId: detail.animeId,
        title: detail.title ?? null,
        averageScore: detail.averageScore ?? null,
      },
    }),
  );
}

export interface OrbThemePalette {
  accentHex: string;
  haloBg: string;
  coreBg: string;
  sphereGradient: (highlightX: number, highlightY: number) => string;
  rimBg: string;
  specularBg: string;
  borderColor: string;
  boxShadow: string;
  floorShadowBg: string;
  busyBorderColor: string;
  busyGlow: string;
  eyeGlow: string;
  focusRingColor: string;
  blushBg: string;
  swirlConicBg: string;
  blobABg: string;
  blobBBg: string;
}

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHexToRgb(hex: string): RgbTuple {
  const cleaned = hex.trim().replace(/^#/, "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 139, g: 92, b: 246 };
  }
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHsl(rgb: RgbTuple): [number, number, number] {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(hDeg: number, sRaw: number, lRaw: number): RgbTuple {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(1, sRaw));
  const l = Math.max(0, Math.min(1, lRaw));
  if (s === 0) {
    const v = clampByte(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return {
    r: clampByte(hue2rgb(h + 1 / 3) * 255),
    g: clampByte(hue2rgb(h) * 255),
    b: clampByte(hue2rgb(h - 1 / 3) * 255),
  };
}

function rgba(rgb: RgbTuple, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${Number(a.toFixed(2))})`;
}

/**
 * Derives the complete multi-layer 3D orb lighting palette from the user's
 * selected settings accent color (and optional theme aurora palette colors).
 */
export function buildOrbPalette(
  accentHex: string,
  auroraColors: readonly string[] = [],
): OrbThemePalette {
  const primaryRgb = parseHexToRgb(accentHex);
  const [h, s, l] = rgbToHsl(primaryRgb);

  // Pick complementary iridescent rim/highlight tints either from the theme aurora palette
  // or by rotating hue gently around the chosen accent so the 3D sphere always feels luminous.
  const alt1Raw = auroraColors[1] ? parseHexToRgb(auroraColors[1]) : null;
  const alt2Raw = auroraColors[2] ? parseHexToRgb(auroraColors[2]) : null;

  const vividSat = Math.max(0.55, Math.min(0.95, s < 0.2 ? 0.65 : s + 0.08));
  const highlightRgb =
    alt2Raw ?? hslToRgb(h - 46, Math.min(0.96, vividSat), Math.max(0.56, Math.min(0.76, l + 0.14)));
  const midRgb = hslToRgb(h, vividSat, Math.max(0.46, Math.min(0.64, l)));
  const deepRgb = hslToRgb(h + 6, Math.min(0.9, vividSat * 0.9), 0.28);
  const rimRgb =
    alt1Raw ?? hslToRgb(h + 38, Math.min(0.96, vividSat), Math.max(0.54, Math.min(0.72, l + 0.08)));
  const softLightRgb = hslToRgb(h, Math.min(0.85, vividSat * 0.85), 0.86);
  const obsidianCore = hslToRgb(h + 4, Math.min(0.55, s * 0.65), 0.07);
  const darkestCore = hslToRgb(h + 4, Math.min(0.5, s * 0.6), 0.035);
  const blushRgb = hslToRgb(346, 0.85, 0.72);

  const alt3Raw = auroraColors[3] ? parseHexToRgb(auroraColors[3]) : null;
  const swirlColor3 =
    alt3Raw ?? hslToRgb(h - 92, Math.min(0.95, vividSat), Math.max(0.54, Math.min(0.72, l + 0.06)));

  return {
    accentHex: accentHex.trim() || "#8b5cf6",
    haloBg: `radial-gradient(circle at 50% 55%, ${rgba(midRgb, 0.56)} 0%, ${rgba(rimRgb, 0.28)} 48%, ${rgba(highlightRgb, 0)} 76%)`,
    coreBg: `rgb(${obsidianCore.r},${obsidianCore.g},${obsidianCore.b})`,
    sphereGradient: (highlightX: number, highlightY: number) =>
      `radial-gradient(circle at ${highlightX}% ${highlightY}%, ${rgba(highlightRgb, 0.44)} 0%, ${rgba(midRgb, 0.42)} 34%, ${rgba(deepRgb, 0.68)} 66%, ${rgba(obsidianCore, 0.92)} 92%, ${rgba(darkestCore, 0.98)} 100%)`,
    rimBg: `radial-gradient(circle, ${rgba(rimRgb, 0.78)} 0%, ${rgba(midRgb, 0.22)} 70%, transparent 100%)`,
    specularBg: `linear-gradient(180deg, rgba(255,255,255,0.75) 0%, ${rgba(softLightRgb, 0.14)} 100%)`,
    borderColor: rgba(softLightRgb, 0.36),
    boxShadow: `inset 0 2px 6px rgba(255,255,255,0.44), inset -7px -10px 18px ${rgba(rimRgb, 0.52)}, inset 7px 6px 18px ${rgba(highlightRgb, 0.38)}, 0 14px 32px -4px ${rgba(deepRgb, 0.78)}, 0 4px 16px rgba(0,0,0,0.82)`,
    floorShadowBg: `radial-gradient(ellipse at center, ${rgba(midRgb, 0.7)} 0%, ${rgba(deepRgb, 0.28)} 60%, transparent 100%)`,
    busyBorderColor: rgba(softLightRgb, 0.72),
    busyGlow: `inset 0 0 14px ${rgba(softLightRgb, 0.58)}`,
    eyeGlow: `0 0 10px rgba(255,255,255,0.95), 0 0 18px ${rgba(softLightRgb, 0.85)}`,
    focusRingColor: rgba(midRgb, 0.9),
    blushBg: `radial-gradient(ellipse, ${rgba(blushRgb, 0.75)} 0%, ${rgba(blushRgb, 0)} 72%)`,
    swirlConicBg: `conic-gradient(from 0deg, ${rgba(midRgb, 0.95)}, ${rgba(highlightRgb, 0.92)}, ${rgba(rimRgb, 0.92)}, ${rgba(swirlColor3, 0.88)}, ${rgba(midRgb, 0.95)})`,
    blobABg: `radial-gradient(circle, ${rgba(highlightRgb, 0.9)} 0%, ${rgba(midRgb, 0.42)} 55%, transparent 78%)`,
    blobBBg: `radial-gradient(circle, ${rgba(rimRgb, 0.92)} 0%, ${rgba(swirlColor3, 0.42)} 55%, transparent 78%)`,
  };
}
