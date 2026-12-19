/**
 * Pure color-math helpers that turn an anime's signature color into a cohesive,
 * low-glare cinema atmospheric gradient spanning Hero -> Tabs -> Player.
 */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  /** Hue in [0, 360) */
  h: number;
  /** Saturation in [0, 100] */
  s: number;
  /** Lightness in [0, 100] */
  l: number;
}

export interface AnimeAtmosphericPalette {
  accentHex: string;
  secondaryHex: string;
  /** Left hero gradient anchor (rich tinted dark backdrop for high text contrast) */
  heroScrimColor: string;
  /** Smooth multi-stop gradient replacing flat black backgrounds */
  pageGradient: string;
  /** Soft radial aura color for upper hero -> tabs transition */
  topGlowRgba: string;
  /** Complementary secondary radial wash behind the tabs/player seam */
  midGlowRgba: string;
  /** Subtle ambient shadow tint behind the player */
  bottomGlowRgba: string;
}

const FALLBACK_ACCENT_HEX = "#6d5dfc";

export function normalizeHexColor(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const shortMatch = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed);
  if (shortMatch) {
    return `#${shortMatch[1]}${shortMatch[1]}${shortMatch[2]}${shortMatch[2]}${shortMatch[3]}${shortMatch[3]}`.toLowerCase();
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = normalizeHexColor(hex) ?? FALLBACK_ACCENT_HEX;
  const int = Number.parseInt(clean.slice(1), 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h /= 6;

  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;

  if (sat === 0) {
    const val = Math.round(lig * 255);
    return { r: val, g: val, b: val };
  }

  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  return {
    r: Math.round(hue2rgb(hue + 1 / 3) * 255),
    g: Math.round(hue2rgb(hue) * 255),
    b: Math.round(hue2rgb(hue - 1 / 3) * 255),
  };
}

function rgba({ r, g, b }: RgbColor, alpha: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(alpha.toFixed(3))})`;
}

/**
 * Mixes two RGB colors linearly (ratio 0 = `a`, ratio 1 = `b`).
 */
export function mixRgb(a: RgbColor, b: RgbColor, ratio: number): RgbColor {
  const t = Math.max(0, Math.min(1, ratio));
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

/**
 * Builds a rich, dark-cinema atmospheric gradient palette from an anime's cover color.
 * Never produces flat `#000000` black — always gives smooth multi-stop depth across
 * the hero, navigation seam, tabs, and video player stage.
 */
export function buildAnimeAtmosphericPalette(
  rawCoverColor: string | null | undefined,
): AnimeAtmosphericPalette {
  const validHex = normalizeHexColor(rawCoverColor);
  const rawHsl = validHex ? rgbToHsl(hexToRgb(validHex)) : { h: 248, s: 68, l: 58 };

  // If AniList returns a near-grayscale color (saturation < 14%), gently infuse deep indigo-slate
  const effectiveHue = rawHsl.s < 14 ? 236 : rawHsl.h;
  const balancedSat = Math.max(38, Math.min(76, rawHsl.s < 14 ? 52 : rawHsl.s));

  const primaryRgb = hslToRgb({ h: effectiveHue, s: balancedSat, l: 56 });
  // Analogous harmonic hue (+38 deg) for multi-tone velvet transitions
  const secondaryHue = (effectiveHue + 38) % 360;
  const secondaryRgb = hslToRgb({
    h: secondaryHue,
    s: Math.max(34, balancedSat - 10),
    l: 50,
  });

  // Deep slate/midnight anchors so the palette stays moody & legible (never washed out or dead black)
  const slateAnchor: RgbColor = { r: 12, g: 16, b: 28 }; // #0c101c
  const deepVelvetAnchor: RgbColor = { r: 9, g: 11, b: 20 }; // #090b14

  const heroScrimRgb = mixRgb(slateAnchor, primaryRgb, 0.24);
  const topStop = mixRgb(slateAnchor, primaryRgb, 0.22);
  const upperMidStop = mixRgb({ r: 13, g: 16, b: 28 }, primaryRgb, 0.16);
  const lowerMidStop = mixRgb({ r: 11, g: 13, b: 24 }, secondaryRgb, 0.13);
  const bottomStop = mixRgb(deepVelvetAnchor, secondaryRgb, 0.08);

  const pageGradient = `linear-gradient(180deg, ${rgbToHex(topStop)} 0%, ${rgbToHex(upperMidStop)} 28%, ${rgbToHex(lowerMidStop)} 64%, ${rgbToHex(bottomStop)} 100%)`;

  return {
    accentHex: rgbToHex(primaryRgb),
    secondaryHex: rgbToHex(secondaryRgb),
    heroScrimColor: rgbToHex(heroScrimRgb),
    pageGradient,
    topGlowRgba: rgba(primaryRgb, 0.26),
    midGlowRgba: rgba(secondaryRgb, 0.18),
    bottomGlowRgba: rgba(primaryRgb, 0.11),
  };
}
