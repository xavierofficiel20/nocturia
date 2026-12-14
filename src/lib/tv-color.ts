export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface DynamicPanelPalette {
  dominantHex: string;
  accentHex: string;
  surfaceGradient: string;
  borderColor: string;
  glowShadow: string;
  badgeBg: string;
  textPrimary: string;
  textSecondary: string;
  isLightSurface: boolean;
}

const colorCache = new Map<string, DynamicPanelPalette>();
const MAX_CACHE_SIZE = 180;

export function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function rgbToHex({ r, g, b }: RGB): string {
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)].map((c) => c.toString(16).padStart(2, "0")).join("")
  );
}

export function hexToRgb(hex: string): RGB | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
}

export function rgbToHsl({ r, g, b }: RGB): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hn = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hn < 60) [rn, gn, bn] = [c, x, 0];
  else if (hn < 120) [rn, gn, bn] = [x, c, 0];
  else if (hn < 180) [rn, gn, bn] = [0, c, x];
  else if (hn < 240) [rn, gn, bn] = [0, x, c];
  else if (hn < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];
  return {
    r: clampByte((rn + m) * 255),
    g: clampByte((gn + m) * 255),
    b: clampByte((bn + m) * 255),
  };
}

export function relativeLuminance({ r, g, b }: RGB): number {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(a: RGB, b: RGB): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Generates a cinematic, WCAG-AA readable dark-obsidian tinted gradient palette
 * derived from the poster's dominant & secondary accent colors.
 */
export function buildDynamicPanelPalette(dominant: RGB, accent?: RGB | null): DynamicPanelPalette {
  const domHsl = rgbToHsl(dominant);
  const sat = Math.max(0.28, Math.min(0.75, domHsl.s || 0.42));

  // Deep atmospheric base (guarantees crisp >= 8:1 contrast with ivory text #f6f4fa)
  const deepStop = hslToRgb(domHsl.h, Math.min(0.55, sat * 0.85), 0.14);
  const midStop = hslToRgb(domHsl.h, Math.min(0.62, sat * 0.9), 0.19);
  const accentSrc = accent ?? hslToRgb((domHsl.h + 28) % 360, sat, 0.56);
  const accHsl = rgbToHsl(accentSrc);
  const vibrantAccent = hslToRgb(accHsl.h, Math.max(0.45, Math.min(0.85, accHsl.s || 0.6)), 0.62);
  const darkTail = hslToRgb(accHsl.h, Math.min(0.4, sat * 0.6), 0.08);

  const dominantHex = rgbToHex(hslToRgb(domHsl.h, sat, 0.54));
  const accentHex = rgbToHex(vibrantAccent);

  const surfaceGradient = `linear-gradient(128deg, rgba(${midStop.r}, ${midStop.g}, ${midStop.b}, 0.97) 0%, rgba(${deepStop.r}, ${deepStop.g}, ${deepStop.b}, 0.96) 54%, rgba(${darkTail.r}, ${darkTail.g}, ${darkTail.b}, 0.98) 100%)`;

  return {
    dominantHex,
    accentHex,
    surfaceGradient,
    borderColor: `rgba(${vibrantAccent.r}, ${vibrantAccent.g}, ${vibrantAccent.b}, 0.48)`,
    glowShadow: `0 28px 72px -18px rgba(${deepStop.r}, ${deepStop.g}, ${deepStop.b}, 0.9), 0 0 0 1px rgba(${vibrantAccent.r}, ${vibrantAccent.g}, ${vibrantAccent.b}, 0.32)`,
    badgeBg: `rgba(${vibrantAccent.r}, ${vibrantAccent.g}, ${vibrantAccent.b}, 0.2)`,
    textPrimary: "#f7f5fb",
    textSecondary: "rgba(238, 235, 246, 0.78)",
    isLightSurface: false,
  };
}

/**
 * Deterministic fallback palette using AniList's `coverImage.color` or a stable hash of the key.
 */
export function buildFallbackPalette(
  fallbackHex?: string | null,
  seedKey?: string | number,
): DynamicPanelPalette {
  if (fallbackHex) {
    const parsed = hexToRgb(fallbackHex);
    if (parsed) return buildDynamicPanelPalette(parsed);
  }
  const str = String(seedKey ?? "nocturia");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  const dom = hslToRgb(hue, 0.56, 0.48);
  const acc = hslToRgb((hue + 32) % 360, 0.64, 0.6);
  return buildDynamicPanelPalette(dom, acc);
}

/**
 * Quantizes pixel data from an ImageData buffer and returns dominant & accent RGB.
 */
export function extractPaletteFromPixels(
  data: Uint8ClampedArray,
): { dominant: RGB; accent: RGB } | null {
  const buckets = new Map<
    string,
    { r: number; g: number; b: number; count: number; score: number }
  >();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 255;
    if (a < 140) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = (max + min) / 2;
    // Skip pure black or pure white noise pixels
    if (lum < 22 || lum > 238) continue;

    const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
    const qr = Math.floor(r / 24);
    const qg = Math.floor(g / 24);
    const qb = Math.floor(b / 24);
    const key = `${qr}-${qg}-${qb}`;
    const weight = 1 + sat * 2.4;

    const bucket = buckets.get(key);
    if (bucket) {
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.count += 1;
      bucket.score += weight;
    } else {
      buckets.set(key, { r, g, b, count: 1, score: weight });
    }
  }

  if (buckets.size === 0) return null;

  const sorted = [...buckets.values()].sort((a, b) => b.score - a.score);
  const primary = sorted[0]!;
  const dominant: RGB = {
    r: clampByte(primary.r / primary.count),
    g: clampByte(primary.g / primary.count),
    b: clampByte(primary.b / primary.count),
  };

  const domHsl = rgbToHsl(dominant);
  let accentBucket = sorted[1] ?? primary;
  for (const candidate of sorted.slice(1, 10)) {
    const candRgb = {
      r: clampByte(candidate.r / candidate.count),
      g: clampByte(candidate.g / candidate.count),
      b: clampByte(candidate.b / candidate.count),
    };
    const candHsl = rgbToHsl(candRgb);
    const hueDiff = Math.min(Math.abs(candHsl.h - domHsl.h), 360 - Math.abs(candHsl.h - domHsl.h));
    if (hueDiff >= 25 && candHsl.s >= 0.25) {
      accentBucket = candidate;
      break;
    }
  }

  const accent: RGB = {
    r: clampByte(accentBucket.r / accentBucket.count),
    g: clampByte(accentBucket.g / accentBucket.count),
    b: clampByte(accentBucket.b / accentBucket.count),
  };

  return { dominant, accent };
}

export function getCachedPalette(url: string): DynamicPanelPalette | null {
  return colorCache.get(url) ?? null;
}

function setCachedPalette(url: string, palette: DynamicPanelPalette): void {
  if (colorCache.size >= MAX_CACHE_SIZE) {
    const firstKey = colorCache.keys().next().value;
    if (firstKey) colorCache.delete(firstKey);
  }
  colorCache.set(url, palette);
}

/**
 * Extracts dominant & accent colors from an image URL using an offscreen Canvas.
 * Caches results by URL and falls back cleanly if CORS blocks canvas readback.
 */
export async function extractDominantPaletteFromUrl(
  imageUrl: string | null | undefined,
  fallbackHex?: string | null,
  seedKey?: string | number,
): Promise<DynamicPanelPalette> {
  const fallback = buildFallbackPalette(fallbackHex, seedKey ?? imageUrl ?? "nocturia");
  if (!imageUrl || typeof window === "undefined" || typeof document === "undefined") {
    return fallback;
  }

  const cached = getCachedPalette(imageUrl);
  if (cached) return cached;

  // AniList CDN omits Access-Control-Allow-Origin; use AniList's extracted coverImage.color
  // (or deterministic palette) directly to avoid noisy CORS errors while keeping Canvas extraction
  // active for same-origin and CORS-enabled image hosts.
  try {
    const parsedUrl = new URL(imageUrl, window.location.origin);
    if (parsedUrl.hostname === "s4.anilist.co") {
      setCachedPalette(imageUrl, fallback);
      return fallback;
    }
  } catch {
    // proceed with standard extraction
  }

  return new Promise<DynamicPanelPalette>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";

    let settled = false;
    const finish = (palette: DynamicPanelPalette) => {
      if (settled) return;
      settled = true;
      setCachedPalette(imageUrl, palette);
      resolve(palette);
    };

    const timer = window.setTimeout(() => finish(fallback), 2500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        const w = 24;
        const h = 36;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          finish(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const extracted = extractPaletteFromPixels(imageData.data);
        if (!extracted) {
          finish(fallback);
          return;
        }
        finish(buildDynamicPanelPalette(extracted.dominant, extracted.accent));
      } catch {
        // SecurityError when remote host lacks CORS headers — use AniList color / deterministic fallback
        finish(fallback);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(fallback);
    };

    img.src = imageUrl;
  });
}
