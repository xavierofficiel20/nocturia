import type { SurfaceMood, ThemeSelection } from "@/lib/theme";

export type AuroraIntensity = "subtil" | "equilibre" | "intense";
export type AuroraSpeed = "lent" | "normal" | "rapide";

export interface AuroraPreferenceSlice {
  theme: ThemeSelection;
  customAccent: string;
  surfaceMood: SurfaceMood;
  auroraBackground: boolean;
  auroraIntensity: AuroraIntensity;
  auroraSpeed: AuroraSpeed;
  auroraInteractive: boolean;
  cinemaMode: boolean;
  reducedMotion: boolean;
  dataSaver: boolean;
}

export interface ResolvedAuroraConfig {
  enabled: boolean;
  paused: boolean;
  interactive: boolean;
  colors: string[];
  baseColor: string;
  speed: number;
  blur: number;
  layerOpacity: number;
  dotOpacity: number;
  isLightCanvas: boolean;
}

export const THEME_AURORA_PALETTES: Record<Exclude<ThemeSelection, "custom">, readonly string[]> = {
  violet: ["#8b5cf6", "#6366f1", "#a855f7", "#38bdf8", "#c084fc", "#ec4899"],
  sakura: ["#e08ea4", "#f472b6", "#c084fc", "#fda4af", "#fb7185", "#a855f7"],
  ocean: ["#5aa5d6", "#22d3ee", "#3b82f6", "#0ea5e9", "#6366f1", "#34d399"],
  braise: ["#e07a3d", "#f97316", "#f59e0b", "#ef4444", "#fb923c", "#d946ef"],
  jade: ["#4fb38a", "#34d399", "#10b981", "#22d3ee", "#14b8a6", "#6366f1"],
  crepuscule: ["#d94c64", "#f43f5e", "#a855f7", "#fb7185", "#f59e0b", "#6366f1"],
  glace: ["#c4d8e6", "#93c5fd", "#67e8f9", "#818cf8", "#cbd5e1", "#38bdf8"],
  cyber: ["#a6cf52", "#84cc16", "#22d3ee", "#34d399", "#eab308", "#10b981"],
  gemini: ["#4285f4", "#9b72cb", "#d96570", "#f2a774", "#8ab4f8", "#6366f1"],
  eclipse: ["#dc2626", "#991b1b", "#f97316", "#fb7185", "#b91c1c", "#f59e0b"],
  neotokyo: ["#22d3ee", "#06b6d4", "#f43f5e", "#0ea5e9", "#a855f7", "#ec4899"],
  kaze: ["#256c4f", "#34d399", "#38bdf8", "#f59e0b", "#10b981", "#6ee7b7"],
  torii: ["#eab308", "#dc2626", "#f97316", "#991b1b", "#facc15", "#ef4444"],
  arcade: ["#facc15", "#c026d3", "#6366f1", "#22d3ee", "#f472b6", "#8b5cf6"],
  astral: ["#c4b5fd", "#6366f1", "#a855f7", "#fde68a", "#818cf8", "#38bdf8"],
};

const SURFACE_BASE_HEX: Record<SurfaceMood, string> = {
  obsidienne: "#08080b",
  minuit: "#0b0915",
  oled: "#000000",
  ardoise: "#111218",
};

const INTENSITY_OPACITY: Record<AuroraIntensity, number> = {
  subtil: 0.24,
  equilibre: 0.42,
  intense: 0.64,
};

const INTENSITY_BLUR: Record<AuroraIntensity, number> = {
  subtil: 76,
  equilibre: 64,
  intense: 54,
};

const SPEED_MULTIPLIER: Record<AuroraSpeed, number> = {
  lent: 0.55,
  normal: 1,
  rapide: 1.65,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const safe = /^[0-9a-f]{6}$/i.test(clean) ? clean : "8b5cf6";
  const r = Number.parseInt(safe.slice(0, 2), 16) / 255;
  const g = Number.parseInt(safe.slice(2, 4), 16) / 255;
  const b = Number.parseInt(safe.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case r:
        h = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
        break;
    }
    h *= 60;
  }

  return [h, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (channel: number) =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Generates a harmonious 6-color aurora palette from any arbitrary custom hex color.
 */
export function deriveCustomAuroraPalette(accentHex: string): string[] {
  const [h, s, l] = hexToHsl(accentHex);
  const vividSat = clamp(Math.max(s, 58), 52, 92);
  const midLight = clamp(l, 46, 68);
  return [
    hslToHex(h, vividSat, midLight),
    hslToHex(h + 28, clamp(vividSat + 4, 52, 94), clamp(midLight + 4, 48, 72)),
    hslToHex(h - 32, clamp(vividSat, 50, 90), clamp(midLight - 2, 44, 66)),
    hslToHex(h + 62, clamp(vividSat - 6, 48, 88), clamp(midLight + 2, 46, 70)),
    hslToHex(h - 58, clamp(vividSat - 4, 48, 88), clamp(midLight + 6, 48, 74)),
    hslToHex(h + 150, clamp(vividSat - 10, 46, 84), clamp(midLight - 4, 44, 66)),
  ];
}

export function getAuroraPaletteForTheme(theme: ThemeSelection, customAccent: string): string[] {
  if (theme === "custom") {
    return deriveCustomAuroraPalette(customAccent);
  }
  const preset = THEME_AURORA_PALETTES[theme] ?? THEME_AURORA_PALETTES.violet;
  return [...preset];
}

export function resolveSiteAuroraConfig(prefs: AuroraPreferenceSlice): ResolvedAuroraConfig {
  const isLightCanvas = prefs.theme === "kaze";
  const baseColor =
    prefs.theme === "eclipse"
      ? "#090507"
      : isLightCanvas
        ? "#f6f1e7"
        : (SURFACE_BASE_HEX[prefs.surfaceMood] ?? "#08080b");

  const enabled = prefs.auroraBackground && !prefs.dataSaver;
  const paused = prefs.reducedMotion || prefs.cinemaMode;
  const interactive = enabled && prefs.auroraInteractive && !paused;

  let layerOpacity = INTENSITY_OPACITY[prefs.auroraIntensity] ?? 0.42;
  if (prefs.surfaceMood === "oled") {
    layerOpacity *= 0.65;
  }
  if (prefs.cinemaMode) {
    layerOpacity *= 0.45;
  }
  if (isLightCanvas) {
    layerOpacity *= 0.52;
  }

  return {
    enabled,
    paused,
    interactive,
    colors: getAuroraPaletteForTheme(prefs.theme, prefs.customAccent),
    baseColor,
    speed: SPEED_MULTIPLIER[prefs.auroraSpeed] ?? 1,
    blur: INTENSITY_BLUR[prefs.auroraIntensity] ?? 64,
    layerOpacity: Number(clamp(layerOpacity, 0.12, 0.78).toFixed(2)),
    dotOpacity: isLightCanvas ? 0.05 : prefs.surfaceMood === "oled" ? 0.06 : 0.12,
    isLightCanvas,
  };
}
