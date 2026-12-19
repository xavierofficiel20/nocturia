import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AuthContext } from "@/lib/auth";
import { setPreferredTitleFormat, type TitleFormat } from "@/lib/anilist";
import {
  DEFAULT_NAVBAR_ITEMS,
  moveNavbarItem,
  normalizeNavbarItems,
  toggleNavbarItem,
  type NavbarItemId,
} from "@/lib/navbar-preferences";
import type { AuroraIntensity, AuroraSpeed } from "@/lib/aurora-theme";
import {
  detectHardwareProfile,
  normalizeHardwareAccelerationMode,
  resolveHardwareAcceleration,
  type EffectiveHardwareAcceleration,
  type HardwareAccelerationMode,
} from "@/lib/performance";
export type {
  AuroraIntensity,
  AuroraSpeed,
  EffectiveHardwareAcceleration,
  HardwareAccelerationMode,
};

export const THEMES = [
  { id: "violet", label: "Violet", hex: "#8b5cf6" },
  { id: "sakura", label: "Sakura", hex: "#e08ea4" },
  { id: "ocean", label: "Océan", hex: "#5aa5d6" },
  { id: "braise", label: "Braise", hex: "#e07a3d" },
  { id: "jade", label: "Jade", hex: "#4fb38a" },
  { id: "crepuscule", label: "Crépuscule", hex: "#d94c64" },
  { id: "glace", label: "Glace", hex: "#c4d8e6" },
  { id: "cyber", label: "Lime", hex: "#a6cf52" },
] as const;

export const GEMINI_THEME_META = {
  id: "gemini",
  label: "Gemini",
  hex: "#8ab4f8",
} as const;

export const ECLIPSE_THEME_META = {
  id: "eclipse",
  label: "Lune de Sang",
  hex: "#dc2626",
} as const;

export const UNIVERSE_THEMES_META = [
  {
    id: "neotokyo",
    label: "Neo-Tokyo 2088",
    shortLabel: "NEO-TOKYO 2088",
    tagline: "Palette cyan électrique & accents cramoisis",
    hex: "#22d3ee",
    swatchGradient: "linear-gradient(135deg, #06b6d4 0%, #0ea5e9 52%, #f43f5e 100%)",
    badgeTitle: "Fantôme de Neo-Tokyo",
  },
  {
    id: "kaze",
    label: "Carnet Aquarelle",
    shortLabel: "CARNET AQUARELLE",
    tagline: "Palette claire papier crème & vert forêt",
    hex: "#256c4f",
    swatchGradient: "linear-gradient(135deg, #fde68a 0%, #86efac 52%, #38bdf8 100%)",
    badgeTitle: "Voyageur du Vent",
  },
  {
    id: "torii",
    label: "Sanctuaire du Torii",
    shortLabel: "SANCTUAIRE TORII",
    tagline: "Palette encre obsidienne, or & vermillon",
    hex: "#eab308",
    swatchGradient: "linear-gradient(135deg, #991b1b 0%, #dc2626 48%, #facc15 100%)",
    badgeTitle: "Gardien du Torii",
  },
  {
    id: "arcade",
    label: "Arcade 16-Bit",
    shortLabel: "ARCADE 16-BIT",
    tagline: "Palette indigo nuit, or & magenta rétro",
    hex: "#facc15",
    swatchGradient: "linear-gradient(135deg, #312e81 0%, #c026d3 52%, #facc15 100%)",
    badgeTitle: "Légende 16-Bit",
  },
  {
    id: "astral",
    label: "L'Éveil Astral",
    shortLabel: "ÉVEIL ASTRAL",
    tagline: "Palette nuit stellaire, lavande & or",
    hex: "#c4b5fd",
    swatchGradient: "linear-gradient(135deg, #6366f1 0%, #c084fc 50%, #fde68a 100%)",
    badgeTitle: "Architecte de la Nuit",
  },
] as const;

export type UniverseThemeSelection = (typeof UNIVERSE_THEMES_META)[number]["id"];
const UNIVERSE_THEME_SET = new Set<string>(UNIVERSE_THEMES_META.map((u) => u.id));

export type ThemeId = (typeof THEMES)[number]["id"];
export type ThemeSelection = ThemeId | "gemini" | "eclipse" | UniverseThemeSelection | "custom";
export type SurfaceMood = "obsidienne" | "minuit" | "oled" | "ardoise";
export type FontStyle = "editorial" | "moderne" | "douce";
export type TextScale = "compact" | "normal" | "large";
export type GlassBlur = "light" | "normal" | "intense";
export type CornerRadius = "square" | "rounded" | "very-rounded";
export type GridDensity = "compact" | "normal" | "large";
export type DefaultLanguage = "VOSTFR" | "VF";
export type SessionReminderMinutes = 0 | 45 | 90 | 120;
export type NavbarStyle = "pleine" | "flottante";
export type PlayerWidth = "normal" | "cinema";
export type AmbientIntensity = "doux" | "normal" | "intense";
export type HomeInterfaceMode = "classique" | "vitrine";
export type { TitleFormat };
export type HomeBlockId =
  "featured" | "resume" | "forYou" | "trending" | "season" | "popular" | "top";

export interface HomeBlockPreference {
  id: HomeBlockId;
  visible: boolean;
}

export interface ThemePreferences {
  theme: ThemeSelection;
  geminiGlow: boolean;
  customAccent: string;
  surfaceMood: SurfaceMood;
  auroraBackground: boolean;
  auroraIntensity: AuroraIntensity;
  auroraSpeed: AuroraSpeed;
  auroraInteractive: boolean;
  fontStyle: FontStyle;
  textScale: TextScale;
  glassBlur: GlassBlur;
  cornerRadius: CornerRadius;
  gridDensity: GridDensity;
  cinemaMode: boolean;
  filmGrain: boolean;
  winterSnow: boolean;
  vhsMode: boolean;
  sakuraPetals: boolean;
  mangaMode: boolean;
  showCardScores: boolean;
  hoverPreview: boolean;
  spoilerFree: boolean;
  keyboardShortcuts: boolean;
  sessionReminderMinutes: SessionReminderMinutes;
  defaultLanguage: DefaultLanguage;
  backgroundTrailers: boolean;
  mutedByDefault: boolean;
  /* Nouvelles personnalisations avancées */
  titleFormat: TitleFormat;
  navbarStyle: NavbarStyle;
  warmFilter: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  dataSaver: boolean;
  quickListButton: boolean;
  heroAutoRotate: boolean;
  privacyMode: boolean;
  playerLightsOff: boolean;
  playerWidth: PlayerWidth;
  scrollProgressBar: boolean;
  showBackToTop: boolean;
  playerAmbientGlow: boolean;
  ambientIntensity: AmbientIntensity;
  playerFocusMode: boolean;
  showRecentlyViewed: boolean;
  confettiEnabled: boolean;
  playerToolbarVisible: boolean;
  showPlayerSessionTimer: boolean;
  showAmbientMusic: boolean;
  showAiCompanion: boolean;
  showFooterQuotes: boolean;
  showAnimeIntel: boolean;
  showAtelierShortcuts: boolean;
  showInfoBanner: boolean;
  enableComparator: boolean;
  enableSessionGoal: boolean;
  homeInterface: HomeInterfaceMode;
  hardwareAcceleration: HardwareAccelerationMode;
  discordRichPresence: boolean;
  discordRichPresenceShowSynopsis: boolean;
  navbarItems: NavbarItemId[];
  homeBlocks: HomeBlockPreference[];
}

export interface StylePreset {
  id: string;
  name: string;
  description: string;
  accentHex: string;
  surfaceHex: string;
  patch: Partial<ThemePreferences>;
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "nocturia",
    name: "Nocturia Classique",
    description: "Violet signature, fond sombre équilibré et effets cinéma.",
    accentHex: "#8b5cf6",
    surfaceHex: "#08080b",
    patch: {
      theme: "violet",
      surfaceMood: "obsidienne",
      auroraBackground: true,
      auroraIntensity: "equilibre",
      auroraSpeed: "normal",
      fontStyle: "editorial",
      glassBlur: "normal",
      cornerRadius: "rounded",
      cinemaMode: false,
      warmFilter: false,
      highContrast: false,
      dataSaver: false,
      filmGrain: true,
    },
  },
  {
    id: "oled-nuit",
    name: "Nuit OLED",
    description: "Noir pur ultra reposant, filtre chaud doux et mode soirée.",
    accentHex: "#8b5cf6",
    surfaceHex: "#000000",
    patch: {
      theme: "violet",
      surfaceMood: "oled",
      fontStyle: "moderne",
      glassBlur: "light",
      cornerRadius: "rounded",
      cinemaMode: true,
      warmFilter: true,
      filmGrain: false,
    },
  },
  {
    id: "sakura-doux",
    name: "Sakura Velours",
    description: "Teinte rosée chaleureuse, formes très arrondies et fond minuit.",
    accentHex: "#e08ea4",
    surfaceHex: "#0b0915",
    patch: {
      theme: "sakura",
      surfaceMood: "minuit",
      fontStyle: "douce",
      glassBlur: "intense",
      cornerRadius: "very-rounded",
      cinemaMode: false,
      warmFilter: false,
      filmGrain: true,
    },
  },
  {
    id: "manga-romaji",
    name: "Puriste Romaji",
    description: "Titres originaux en Romaji, anti-spoiler actif et fond ardoise.",
    accentHex: "#d94c64",
    surfaceHex: "#111218",
    patch: {
      theme: "crepuscule",
      surfaceMood: "ardoise",
      titleFormat: "romaji",
      spoilerFree: true,
      fontStyle: "editorial",
      cinemaMode: false,
    },
  },
  {
    id: "eco-batterie",
    name: "Éco & Rapide",
    description: "Noir pur, sans trailers ni animations lourdes — parfait sur 4G.",
    accentHex: "#4fb38a",
    surfaceHex: "#000000",
    patch: {
      theme: "jade",
      surfaceMood: "oled",
      auroraBackground: false,
      dataSaver: true,
      backgroundTrailers: false,
      winterSnow: false,
      filmGrain: false,
      glassBlur: "light",
      reducedMotion: true,
      hardwareAcceleration: "disabled",
    },
  },
  {
    id: "studio-clair",
    name: "Haute Lisibilité",
    description: "Contraste renforcé, texte plus grand et barre flottante épurée.",
    accentHex: "#5aa5d6",
    surfaceHex: "#111218",
    patch: {
      theme: "ocean",
      surfaceMood: "ardoise",
      fontStyle: "moderne",
      textScale: "large",
      highContrast: true,
      navbarStyle: "flottante",
      filmGrain: false,
    },
  },
];

export const SURFACE_MOODS: { id: SurfaceMood; label: string; hint: string; bg: string }[] = [
  { id: "obsidienne", label: "Obsidienne", hint: "Noir profond classique", bg: "#08080b" },
  { id: "minuit", label: "Minuit", hint: "Nuit légèrement violacée", bg: "#0b0915" },
  { id: "oled", label: "Noir pur", hint: "Contraste maximal OLED", bg: "#000000" },
  { id: "ardoise", label: "Ardoise", hint: "Gris sombre plus doux", bg: "#111218" },
];

export const HOME_BLOCK_LABELS: Record<HomeBlockId, string> = {
  featured: "Grand bandeau vedette",
  resume: "Reprendre la lecture",
  forYou: "Pour vous (recommandations)",
  trending: "Tendances de la semaine",
  season: "Saison en cours",
  popular: "Les plus suivis",
  top: "Notes de référence",
};

export const DEFAULT_HOME_BLOCKS: HomeBlockPreference[] = [
  { id: "featured", visible: true },
  { id: "resume", visible: true },
  { id: "forYou", visible: true },
  { id: "trending", visible: true },
  { id: "season", visible: true },
  { id: "popular", visible: true },
  { id: "top", visible: true },
];

export const DEFAULT_PREFERENCES: ThemePreferences = {
  theme: "violet",
  geminiGlow: false,
  customAccent: "#8b5cf6",
  surfaceMood: "obsidienne",
  auroraBackground: true,
  auroraIntensity: "equilibre",
  auroraSpeed: "normal",
  auroraInteractive: true,
  fontStyle: "editorial",
  textScale: "normal",
  glassBlur: "normal",
  cornerRadius: "rounded",
  gridDensity: "normal",
  cinemaMode: false,
  filmGrain: true,
  winterSnow: false,
  vhsMode: false,
  sakuraPetals: false,
  mangaMode: false,
  showCardScores: true,
  hoverPreview: true,
  spoilerFree: false,
  keyboardShortcuts: true,
  sessionReminderMinutes: 0,
  defaultLanguage: "VOSTFR",
  backgroundTrailers: true,
  mutedByDefault: true,
  titleFormat: "english",
  navbarStyle: "pleine",
  warmFilter: false,
  highContrast: false,
  reducedMotion: false,
  dataSaver: false,
  quickListButton: true,
  heroAutoRotate: true,
  privacyMode: false,
  playerLightsOff: false,
  playerWidth: "normal",
  scrollProgressBar: false,
  showBackToTop: true,
  playerAmbientGlow: true,
  ambientIntensity: "normal",
  playerFocusMode: false,
  showRecentlyViewed: true,
  confettiEnabled: true,
  playerToolbarVisible: true,
  showPlayerSessionTimer: true,
  showAmbientMusic: true,
  showAiCompanion: true,
  showFooterQuotes: true,
  showAnimeIntel: true,
  showAtelierShortcuts: true,
  showInfoBanner: true,
  enableComparator: true,
  enableSessionGoal: true,
  homeInterface: "classique",
  hardwareAcceleration: "auto",
  discordRichPresence: true,
  discordRichPresenceShowSynopsis: true,
  navbarItems: [...DEFAULT_NAVBAR_ITEMS],
  homeBlocks: DEFAULT_HOME_BLOCKS.map((block) => ({ ...block })),
};

const LOCAL_STORAGE_KEY = "nocturia.preferences.v2";
const THEME_IDS = new Set<string>(THEMES.map((theme) => theme.id));

function isOneOf<T extends string | number>(value: unknown, values: readonly T[]): value is T {
  return values.includes(value as T);
}

function isHomeBlockId(value: unknown): value is HomeBlockId {
  return typeof value === "string" && value in HOME_BLOCK_LABELS;
}

function normalizeHomeBlocks(value: unknown): HomeBlockPreference[] {
  const saved = Array.isArray(value) ? value : [];
  const normalized = new Map<HomeBlockId, HomeBlockPreference>();

  for (const item of saved) {
    if (!item || typeof item !== "object" || !("id" in item) || !isHomeBlockId(item.id)) continue;
    if (normalized.has(item.id)) continue;
    normalized.set(item.id, {
      id: item.id,
      visible: "visible" in item && typeof item.visible === "boolean" ? item.visible : true,
    });
  }

  for (const block of DEFAULT_HOME_BLOCKS) {
    if (!normalized.has(block.id)) normalized.set(block.id, { ...block });
  }

  return Array.from(normalized.values());
}

export function normalizePreferences(value: unknown): ThemePreferences {
  if (!value || typeof value !== "object") {
    return {
      ...DEFAULT_PREFERENCES,
      navbarItems: [...DEFAULT_NAVBAR_ITEMS],
      homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })),
    };
  }

  const candidate = value as Partial<Record<keyof ThemePreferences, unknown>>;
  const theme: ThemeSelection =
    candidate.theme === "custom"
      ? "custom"
      : candidate.theme === "gemini"
        ? "gemini"
        : candidate.theme === "eclipse"
          ? "eclipse"
          : typeof candidate.theme === "string" && UNIVERSE_THEME_SET.has(candidate.theme)
            ? (candidate.theme as UniverseThemeSelection)
            : typeof candidate.theme === "string" && THEME_IDS.has(candidate.theme)
              ? (candidate.theme as ThemeId)
              : DEFAULT_PREFERENCES.theme;
  const customAccent =
    typeof candidate.customAccent === "string" && /^#[0-9a-f]{6}$/i.test(candidate.customAccent)
      ? candidate.customAccent
      : DEFAULT_PREFERENCES.customAccent;

  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

  return {
    theme,
    geminiGlow: bool(candidate.geminiGlow, DEFAULT_PREFERENCES.geminiGlow),
    customAccent,
    surfaceMood: isOneOf(candidate.surfaceMood, [
      "obsidienne",
      "minuit",
      "oled",
      "ardoise",
    ] as const)
      ? candidate.surfaceMood
      : DEFAULT_PREFERENCES.surfaceMood,
    auroraBackground: bool(candidate.auroraBackground, DEFAULT_PREFERENCES.auroraBackground),
    auroraIntensity: isOneOf(candidate.auroraIntensity, ["subtil", "equilibre", "intense"] as const)
      ? candidate.auroraIntensity
      : DEFAULT_PREFERENCES.auroraIntensity,
    auroraSpeed: isOneOf(candidate.auroraSpeed, ["lent", "normal", "rapide"] as const)
      ? candidate.auroraSpeed
      : DEFAULT_PREFERENCES.auroraSpeed,
    auroraInteractive: bool(candidate.auroraInteractive, DEFAULT_PREFERENCES.auroraInteractive),
    fontStyle: isOneOf(candidate.fontStyle, ["editorial", "moderne", "douce"] as const)
      ? candidate.fontStyle
      : DEFAULT_PREFERENCES.fontStyle,
    textScale: isOneOf(candidate.textScale, ["compact", "normal", "large"] as const)
      ? candidate.textScale
      : DEFAULT_PREFERENCES.textScale,
    glassBlur: isOneOf(candidate.glassBlur, ["light", "normal", "intense"] as const)
      ? candidate.glassBlur
      : DEFAULT_PREFERENCES.glassBlur,
    cornerRadius: isOneOf(candidate.cornerRadius, ["square", "rounded", "very-rounded"] as const)
      ? candidate.cornerRadius
      : DEFAULT_PREFERENCES.cornerRadius,
    gridDensity: isOneOf(candidate.gridDensity, ["compact", "normal", "large"] as const)
      ? candidate.gridDensity
      : DEFAULT_PREFERENCES.gridDensity,
    cinemaMode: bool(candidate.cinemaMode, DEFAULT_PREFERENCES.cinemaMode),
    filmGrain: bool(candidate.filmGrain, DEFAULT_PREFERENCES.filmGrain),
    winterSnow: bool(candidate.winterSnow, DEFAULT_PREFERENCES.winterSnow),
    vhsMode: bool(candidate.vhsMode, DEFAULT_PREFERENCES.vhsMode),
    sakuraPetals: bool(candidate.sakuraPetals, DEFAULT_PREFERENCES.sakuraPetals),
    mangaMode: bool(candidate.mangaMode, DEFAULT_PREFERENCES.mangaMode),
    showCardScores: bool(candidate.showCardScores, DEFAULT_PREFERENCES.showCardScores),
    hoverPreview: bool(candidate.hoverPreview, DEFAULT_PREFERENCES.hoverPreview),
    spoilerFree: bool(candidate.spoilerFree, DEFAULT_PREFERENCES.spoilerFree),
    keyboardShortcuts: bool(candidate.keyboardShortcuts, DEFAULT_PREFERENCES.keyboardShortcuts),
    sessionReminderMinutes: isOneOf(candidate.sessionReminderMinutes, [0, 45, 90, 120] as const)
      ? candidate.sessionReminderMinutes
      : DEFAULT_PREFERENCES.sessionReminderMinutes,
    defaultLanguage: isOneOf(candidate.defaultLanguage, ["VOSTFR", "VF"] as const)
      ? candidate.defaultLanguage
      : DEFAULT_PREFERENCES.defaultLanguage,
    backgroundTrailers: bool(candidate.backgroundTrailers, DEFAULT_PREFERENCES.backgroundTrailers),
    mutedByDefault: bool(candidate.mutedByDefault, DEFAULT_PREFERENCES.mutedByDefault),
    titleFormat: isOneOf(candidate.titleFormat, ["english", "romaji", "native"] as const)
      ? candidate.titleFormat
      : DEFAULT_PREFERENCES.titleFormat,
    navbarStyle: isOneOf(candidate.navbarStyle, ["pleine", "flottante"] as const)
      ? candidate.navbarStyle
      : DEFAULT_PREFERENCES.navbarStyle,
    warmFilter: bool(candidate.warmFilter, DEFAULT_PREFERENCES.warmFilter),
    highContrast: bool(candidate.highContrast, DEFAULT_PREFERENCES.highContrast),
    reducedMotion: bool(candidate.reducedMotion, DEFAULT_PREFERENCES.reducedMotion),
    dataSaver: bool(candidate.dataSaver, DEFAULT_PREFERENCES.dataSaver),
    quickListButton: bool(candidate.quickListButton, DEFAULT_PREFERENCES.quickListButton),
    heroAutoRotate: bool(candidate.heroAutoRotate, DEFAULT_PREFERENCES.heroAutoRotate),
    privacyMode: bool(candidate.privacyMode, DEFAULT_PREFERENCES.privacyMode),
    playerLightsOff: bool(candidate.playerLightsOff, DEFAULT_PREFERENCES.playerLightsOff),
    playerWidth: isOneOf(candidate.playerWidth, ["normal", "cinema"] as const)
      ? candidate.playerWidth
      : DEFAULT_PREFERENCES.playerWidth,
    scrollProgressBar: bool(candidate.scrollProgressBar, DEFAULT_PREFERENCES.scrollProgressBar),
    showBackToTop: bool(candidate.showBackToTop, DEFAULT_PREFERENCES.showBackToTop),
    playerAmbientGlow: bool(candidate.playerAmbientGlow, DEFAULT_PREFERENCES.playerAmbientGlow),
    ambientIntensity: isOneOf(candidate.ambientIntensity, ["doux", "normal", "intense"] as const)
      ? candidate.ambientIntensity
      : DEFAULT_PREFERENCES.ambientIntensity,
    playerFocusMode: bool(candidate.playerFocusMode, DEFAULT_PREFERENCES.playerFocusMode),
    showRecentlyViewed: bool(candidate.showRecentlyViewed, DEFAULT_PREFERENCES.showRecentlyViewed),
    confettiEnabled: bool(candidate.confettiEnabled, DEFAULT_PREFERENCES.confettiEnabled),
    playerToolbarVisible: bool(
      candidate.playerToolbarVisible,
      DEFAULT_PREFERENCES.playerToolbarVisible,
    ),
    showPlayerSessionTimer: bool(
      candidate.showPlayerSessionTimer,
      DEFAULT_PREFERENCES.showPlayerSessionTimer,
    ),
    showAmbientMusic: bool(candidate.showAmbientMusic, DEFAULT_PREFERENCES.showAmbientMusic),
    showAiCompanion: bool(candidate.showAiCompanion, DEFAULT_PREFERENCES.showAiCompanion),
    showFooterQuotes: bool(candidate.showFooterQuotes, DEFAULT_PREFERENCES.showFooterQuotes),
    showAnimeIntel: bool(candidate.showAnimeIntel, DEFAULT_PREFERENCES.showAnimeIntel),
    showAtelierShortcuts: bool(
      candidate.showAtelierShortcuts,
      DEFAULT_PREFERENCES.showAtelierShortcuts,
    ),
    showInfoBanner: bool(candidate.showInfoBanner, DEFAULT_PREFERENCES.showInfoBanner),
    enableComparator: bool(candidate.enableComparator, DEFAULT_PREFERENCES.enableComparator),
    enableSessionGoal: bool(candidate.enableSessionGoal, DEFAULT_PREFERENCES.enableSessionGoal),
    homeInterface: isOneOf(candidate.homeInterface, ["classique", "vitrine"] as const)
      ? candidate.homeInterface
      : DEFAULT_PREFERENCES.homeInterface,
    hardwareAcceleration: normalizeHardwareAccelerationMode(candidate.hardwareAcceleration),
    discordRichPresence: bool(
      candidate.discordRichPresence,
      DEFAULT_PREFERENCES.discordRichPresence,
    ),
    discordRichPresenceShowSynopsis: bool(
      candidate.discordRichPresenceShowSynopsis,
      DEFAULT_PREFERENCES.discordRichPresenceShowSynopsis,
    ),
    navbarItems: normalizeNavbarItems(candidate.navbarItems),
    homeBlocks: normalizeHomeBlocks(candidate.homeBlocks),
  };
}

function readableForeground(hex: string): "#09090b" | "#ffffff" {
  const value = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return "#ffffff";
  const red = Number.parseInt(value.slice(0, 2), 16) / 255;
  const green = Number.parseInt(value.slice(2, 4), 16) / 255;
  const blue = Number.parseInt(value.slice(4, 6), 16) / 255;
  const channels = [red, green, blue].map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  const luminance =
    0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
  return luminance > 0.46 ? "#09090b" : "#ffffff";
}

const GLASS_BLUR_VALUES: Record<GlassBlur, string> = {
  light: "10px",
  normal: "24px",
  intense: "42px",
};

const RADIUS_VALUES: Record<CornerRadius, string> = {
  square: "0.3rem",
  rounded: "0.55rem",
  "very-rounded": "0.875rem",
};

const TEXT_SCALE_VALUES: Record<TextScale, string> = {
  compact: "94%",
  normal: "100%",
  large: "107%",
};

const GRID_DENSITY_VALUES: Record<GridDensity, { columns: string; gap: string; rowWidth: string }> =
  {
    compact: { columns: "3 4 5 6 8", gap: "1.25rem 0.75rem", rowWidth: "13%" },
    normal: { columns: "3 4 5 6 6", gap: "1.75rem 1rem", rowWidth: "15.5%" },
    large: { columns: "2 3 4 5 5", gap: "2rem 1.25rem", rowWidth: "19%" },
  };

function applyPreferences(preferences: ThemePreferences) {
  setPreferredTitleFormat(preferences.titleFormat);
  const root = document.documentElement;
  const hw = resolveHardwareAcceleration(
    preferences.hardwareAcceleration,
    detectHardwareProfile(),
    { dataSaver: preferences.dataSaver, reducedMotion: preferences.reducedMotion },
  );
  const hwOff = hw.effectiveMode === "off";
  root.setAttribute("data-theme", preferences.theme);
  root.setAttribute("data-gemini-glow", String(preferences.geminiGlow));
  root.setAttribute("data-surface", preferences.surfaceMood);
  root.setAttribute("data-aurora", String(preferences.auroraBackground && !preferences.dataSaver));
  root.setAttribute("data-font", preferences.fontStyle);
  root.setAttribute("data-text-scale", preferences.textScale);
  root.setAttribute(
    "data-glass-blur",
    preferences.dataSaver || hwOff ? "light" : preferences.glassBlur,
  );
  root.setAttribute("data-radius", preferences.cornerRadius);
  root.setAttribute("data-density", preferences.gridDensity);
  root.setAttribute("data-language", preferences.defaultLanguage);
  root.setAttribute("data-cinema-mode", String(preferences.cinemaMode));
  root.setAttribute(
    "data-film-grain",
    String(preferences.filmGrain && !preferences.dataSaver && !hwOff),
  );
  root.setAttribute("data-high-contrast", String(preferences.highContrast));
  root.setAttribute("data-reduced-motion", String(preferences.reducedMotion));
  root.setAttribute("data-privacy-mode", String(preferences.privacyMode));
  root.setAttribute("data-vhs-mode", String(preferences.vhsMode));
  root.setAttribute("data-manga-mode", String(preferences.mangaMode));
  root.setAttribute("data-home-interface", preferences.homeInterface);
  root.setAttribute("data-hw-accel", hw.effectiveMode);
  root.classList.toggle("cinema-mode", preferences.cinemaMode);
  root.style.setProperty(
    "--glass-blur",
    hwOff ? "0px" : preferences.dataSaver ? "8px" : GLASS_BLUR_VALUES[preferences.glassBlur],
  );
  root.style.setProperty("--radius", RADIUS_VALUES[preferences.cornerRadius]);
  root.style.setProperty("--custom-accent", preferences.customAccent);
  root.style.fontSize = TEXT_SCALE_VALUES[preferences.textScale];

  const density = GRID_DENSITY_VALUES[preferences.gridDensity];
  root.style.setProperty("--anime-grid-columns-sm", density.columns.split(" ")[0] ?? "3");
  root.style.setProperty("--anime-grid-columns-md", density.columns.split(" ")[1] ?? "4");
  root.style.setProperty("--anime-grid-columns-lg", density.columns.split(" ")[2] ?? "5");
  root.style.setProperty("--anime-grid-columns-xl", density.columns.split(" ")[3] ?? "6");
  root.style.setProperty("--anime-grid-columns-2xl", density.columns.split(" ")[4] ?? "6");
  root.style.setProperty("--anime-grid-gap", density.gap);
  root.style.setProperty("--anime-row-card-width", density.rowWidth);

  if (preferences.theme === "custom") {
    root.style.setProperty("--primary", preferences.customAccent);
    root.style.setProperty("--primary-foreground", readableForeground(preferences.customAccent));
  } else {
    root.style.removeProperty("--primary");
    root.style.removeProperty("--primary-foreground");
  }
}

interface ThemePreferencesContextValue {
  preferences: ThemePreferences;
  setTheme: (theme: ThemeSelection) => void;
  setGeminiGlow: (enabled: boolean) => void;
  setCustomAccent: (accent: string) => void;
  setSurfaceMood: (mood: SurfaceMood) => void;
  setAuroraBackground: (enabled: boolean) => void;
  setAuroraIntensity: (intensity: AuroraIntensity) => void;
  setAuroraSpeed: (speed: AuroraSpeed) => void;
  setAuroraInteractive: (enabled: boolean) => void;
  setFontStyle: (style: FontStyle) => void;
  setTextScale: (scale: TextScale) => void;
  setGlassBlur: (blur: GlassBlur) => void;
  setCornerRadius: (radius: CornerRadius) => void;
  setGridDensity: (density: GridDensity) => void;
  setCinemaMode: (enabled: boolean) => void;
  setFilmGrain: (enabled: boolean) => void;
  setWinterSnow: (enabled: boolean) => void;
  setVhsMode: (enabled: boolean) => void;
  setSakuraPetals: (enabled: boolean) => void;
  setMangaMode: (enabled: boolean) => void;
  setShowCardScores: (enabled: boolean) => void;
  setHoverPreview: (enabled: boolean) => void;
  setSpoilerFree: (enabled: boolean) => void;
  setKeyboardShortcuts: (enabled: boolean) => void;
  setSessionReminderMinutes: (minutes: SessionReminderMinutes) => void;
  setDefaultLanguage: (language: DefaultLanguage) => void;
  setBackgroundTrailers: (enabled: boolean) => void;
  setMutedByDefault: (muted: boolean) => void;
  setTitleFormat: (format: TitleFormat) => void;
  setNavbarStyle: (style: NavbarStyle) => void;
  setWarmFilter: (enabled: boolean) => void;
  setHighContrast: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setDataSaver: (enabled: boolean) => void;
  setQuickListButton: (enabled: boolean) => void;
  setHeroAutoRotate: (enabled: boolean) => void;
  setPrivacyMode: (enabled: boolean) => void;
  setPlayerLightsOff: (enabled: boolean) => void;
  setPlayerWidth: (width: PlayerWidth) => void;
  setScrollProgressBar: (enabled: boolean) => void;
  setShowBackToTop: (enabled: boolean) => void;
  setPlayerAmbientGlow: (enabled: boolean) => void;
  setAmbientIntensity: (intensity: AmbientIntensity) => void;
  setPlayerFocusMode: (enabled: boolean) => void;
  setShowRecentlyViewed: (enabled: boolean) => void;
  setConfettiEnabled: (enabled: boolean) => void;
  setPlayerToolbarVisible: (enabled: boolean) => void;
  setShowPlayerSessionTimer: (enabled: boolean) => void;
  setShowAmbientMusic: (enabled: boolean) => void;
  setShowAiCompanion: (enabled: boolean) => void;
  setShowFooterQuotes: (enabled: boolean) => void;
  setShowAnimeIntel: (enabled: boolean) => void;
  setShowAtelierShortcuts: (enabled: boolean) => void;
  setShowInfoBanner: (enabled: boolean) => void;
  setEnableComparator: (enabled: boolean) => void;
  setEnableSessionGoal: (enabled: boolean) => void;
  setHomeInterface: (mode: HomeInterfaceMode) => void;
  setHardwareAcceleration: (mode: HardwareAccelerationMode) => void;
  setDiscordRichPresence: (enabled: boolean) => void;
  setDiscordRichPresenceShowSynopsis: (enabled: boolean) => void;
  effectiveHardwareAcceleration: EffectiveHardwareAcceleration;
  hardwareAccelerationReason: string;
  toggleNavbarShortcut: (id: NavbarItemId) => void;
  moveNavbarShortcut: (id: NavbarItemId, direction: "left" | "right") => void;
  resetNavbarShortcuts: () => void;
  toggleHomeBlock: (id: HomeBlockId) => void;
  moveHomeBlock: (id: HomeBlockId, direction: "up" | "down") => void;
  reorderHomeBlock: (sourceId: HomeBlockId, targetId: HomeBlockId) => void;
  applyPreset: (presetId: string) => void;
  importPreferencesJson: (raw: string) => boolean;
  resetAll: () => void;
}

export const ThemePreferencesContext = createContext<ThemePreferencesContextValue>({
  preferences: DEFAULT_PREFERENCES,
  setTheme: () => {},
  setGeminiGlow: () => {},
  setCustomAccent: () => {},
  setSurfaceMood: () => {},
  setAuroraBackground: () => {},
  setAuroraIntensity: () => {},
  setAuroraSpeed: () => {},
  setAuroraInteractive: () => {},
  setFontStyle: () => {},
  setTextScale: () => {},
  setGlassBlur: () => {},
  setCornerRadius: () => {},
  setGridDensity: () => {},
  setCinemaMode: () => {},
  setFilmGrain: () => {},
  setWinterSnow: () => {},
  setVhsMode: () => {},
  setSakuraPetals: () => {},
  setMangaMode: () => {},
  setShowCardScores: () => {},
  setHoverPreview: () => {},
  setSpoilerFree: () => {},
  setKeyboardShortcuts: () => {},
  setSessionReminderMinutes: () => {},
  setDefaultLanguage: () => {},
  setBackgroundTrailers: () => {},
  setMutedByDefault: () => {},
  setTitleFormat: () => {},
  setNavbarStyle: () => {},
  setWarmFilter: () => {},
  setHighContrast: () => {},
  setReducedMotion: () => {},
  setDataSaver: () => {},
  setQuickListButton: () => {},
  setHeroAutoRotate: () => {},
  setPrivacyMode: () => {},
  setPlayerLightsOff: () => {},
  setPlayerWidth: () => {},
  setScrollProgressBar: () => {},
  setShowBackToTop: () => {},
  setPlayerAmbientGlow: () => {},
  setAmbientIntensity: () => {},
  setPlayerFocusMode: () => {},
  setShowRecentlyViewed: () => {},
  setConfettiEnabled: () => {},
  setPlayerToolbarVisible: () => {},
  setShowPlayerSessionTimer: () => {},
  setShowAmbientMusic: () => {},
  setShowAiCompanion: () => {},
  setShowFooterQuotes: () => {},
  setShowAnimeIntel: () => {},
  setShowAtelierShortcuts: () => {},
  setShowInfoBanner: () => {},
  setEnableComparator: () => {},
  setEnableSessionGoal: () => {},
  setHomeInterface: () => {},
  setHardwareAcceleration: () => {},
  setDiscordRichPresence: () => {},
  setDiscordRichPresenceShowSynopsis: () => {},
  effectiveHardwareAcceleration: "gpu",
  hardwareAccelerationReason: "Activée automatiquement (GPU disponible)",
  toggleNavbarShortcut: () => {},
  moveNavbarShortcut: () => {},
  resetNavbarShortcuts: () => {},
  toggleHomeBlock: () => {},
  moveHomeBlock: () => {},
  reorderHomeBlock: () => {},
  applyPreset: () => {},
  importPreferencesJson: () => false,
  resetAll: () => {},
});

function readLocalPreferences(): ThemePreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const [preferences, setPreferences] = useState<ThemePreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    navbarItems: [...DEFAULT_NAVBAR_ITEMS],
    homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })),
  }));
  const [ready, setReady] = useState(false);
  const saveSettingsRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedPayloadRef = useRef<string | null>(null);

  const buildSettingsPayload = useCallback(
    (prefs: ThemePreferences) =>
      JSON.stringify({
        preferredLanguage: prefs.defaultLanguage,
        muted_by_default: prefs.mutedByDefault,
        background_trailers: prefs.backgroundTrailers,
        theme: prefs.theme,
        preferences: prefs,
      }),
    [],
  );

  useEffect(() => {
    const local = readLocalPreferences();
    if (local) {
      setPreferences(local);
      applyPreferences(local);
    } else {
      applyPreferences(DEFAULT_PREFERENCES);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!user) {
      lastSyncedPayloadRef.current = null;
      return;
    }
    const loadSettings = async () => {
      try {
        const res = await fetch("/api/settings", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && data.settings) {
          const cloudPrefs = normalizePreferences(data.settings.preferences ?? {});
          const merged: ThemePreferences = {
            ...cloudPrefs,
            defaultLanguage:
              ((data.settings.preferredLanguage ??
                data.settings.default_language) as ThemePreferences["defaultLanguage"]) ??
              cloudPrefs.defaultLanguage,
            theme: (data.settings.theme as ThemePreferences["theme"]) ?? cloudPrefs.theme,
          };
          lastSyncedPayloadRef.current = buildSettingsPayload(merged);
          setPreferences(merged);
        }
      } catch (err) {
        console.error("[Theme] Erreur chargement paramètres API:", err);
      }
    };
    void loadSettings();
  }, [user, buildSettingsPayload]);

  useEffect(() => {
    if (!ready) return;
    applyPreferences(preferences);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage quota errors
    }
  }, [preferences, ready]);

  useEffect(() => {
    if (!ready || !user) return;
    const serialized = buildSettingsPayload(preferences);
    if (serialized === lastSyncedPayloadRef.current) return;
    if (saveSettingsRef.current) clearTimeout(saveSettingsRef.current);
    saveSettingsRef.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/settings", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: serialized,
        });
        if (res.ok) {
          lastSyncedPayloadRef.current = serialized;
        } else if (res.status !== 429) {
          console.error("[Theme] Erreur sauvegarde paramètres API:", res.status);
        }
      } catch (err) {
        console.error("[Theme] Erreur sauvegarde paramètres API:", err);
      }
    }, 650);
    return () => {
      if (saveSettingsRef.current) clearTimeout(saveSettingsRef.current);
    };
  }, [preferences, ready, user, buildSettingsPayload]);

  const setTheme = useCallback((theme: ThemeSelection) => {
    setPreferences((current) => ({ ...current, theme }));
  }, []);

  const setGeminiGlow = useCallback((geminiGlow: boolean) => {
    setPreferences((current) => ({ ...current, geminiGlow }));
  }, []);

  const setCustomAccent = useCallback((accent: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(accent)) return;
    setPreferences((current) => ({
      ...current,
      theme: "custom",
      customAccent: accent.toLowerCase(),
    }));
  }, []);

  const setSurfaceMood = useCallback((surfaceMood: SurfaceMood) => {
    setPreferences((current) => ({ ...current, surfaceMood }));
  }, []);

  const setAuroraBackground = useCallback((auroraBackground: boolean) => {
    setPreferences((current) => ({ ...current, auroraBackground }));
  }, []);

  const setAuroraIntensity = useCallback((auroraIntensity: AuroraIntensity) => {
    setPreferences((current) => ({ ...current, auroraIntensity }));
  }, []);

  const setAuroraSpeed = useCallback((auroraSpeed: AuroraSpeed) => {
    setPreferences((current) => ({ ...current, auroraSpeed }));
  }, []);

  const setAuroraInteractive = useCallback((auroraInteractive: boolean) => {
    setPreferences((current) => ({ ...current, auroraInteractive }));
  }, []);

  const setFontStyle = useCallback((fontStyle: FontStyle) => {
    setPreferences((current) => ({ ...current, fontStyle }));
  }, []);

  const setTextScale = useCallback((textScale: TextScale) => {
    setPreferences((current) => ({ ...current, textScale }));
  }, []);

  const setGlassBlur = useCallback((glassBlur: GlassBlur) => {
    setPreferences((current) => ({ ...current, glassBlur }));
  }, []);

  const setCornerRadius = useCallback((cornerRadius: CornerRadius) => {
    setPreferences((current) => ({ ...current, cornerRadius }));
  }, []);

  const setGridDensity = useCallback((gridDensity: GridDensity) => {
    setPreferences((current) => ({ ...current, gridDensity }));
  }, []);

  const setCinemaMode = useCallback((cinemaMode: boolean) => {
    setPreferences((current) => ({ ...current, cinemaMode }));
  }, []);

  const setFilmGrain = useCallback((filmGrain: boolean) => {
    setPreferences((current) => ({ ...current, filmGrain }));
  }, []);

  const setWinterSnow = useCallback((winterSnow: boolean) => {
    setPreferences((current) => ({ ...current, winterSnow }));
  }, []);

  const setVhsMode = useCallback((vhsMode: boolean) => {
    setPreferences((current) => ({ ...current, vhsMode }));
  }, []);

  const setSakuraPetals = useCallback((sakuraPetals: boolean) => {
    setPreferences((current) => ({ ...current, sakuraPetals }));
  }, []);

  const setMangaMode = useCallback((mangaMode: boolean) => {
    setPreferences((current) => ({ ...current, mangaMode }));
  }, []);

  const setShowCardScores = useCallback((showCardScores: boolean) => {
    setPreferences((current) => ({ ...current, showCardScores }));
  }, []);

  const setHoverPreview = useCallback((hoverPreview: boolean) => {
    setPreferences((current) => ({ ...current, hoverPreview }));
  }, []);

  const setSpoilerFree = useCallback((spoilerFree: boolean) => {
    setPreferences((current) => ({ ...current, spoilerFree }));
  }, []);

  const setKeyboardShortcuts = useCallback((keyboardShortcuts: boolean) => {
    setPreferences((current) => ({ ...current, keyboardShortcuts }));
  }, []);

  const setSessionReminderMinutes = useCallback(
    (sessionReminderMinutes: SessionReminderMinutes) => {
      setPreferences((current) => ({ ...current, sessionReminderMinutes }));
    },
    [],
  );

  const setDefaultLanguage = useCallback((defaultLanguage: DefaultLanguage) => {
    setPreferences((current) => ({ ...current, defaultLanguage }));
  }, []);

  const setBackgroundTrailers = useCallback((backgroundTrailers: boolean) => {
    setPreferences((current) => ({ ...current, backgroundTrailers }));
  }, []);

  const setMutedByDefault = useCallback((mutedByDefault: boolean) => {
    setPreferences((current) => ({ ...current, mutedByDefault }));
  }, []);

  const setTitleFormat = useCallback((titleFormat: TitleFormat) => {
    setPreferredTitleFormat(titleFormat);
    setPreferences((current) => ({ ...current, titleFormat }));
  }, []);

  const setNavbarStyle = useCallback((navbarStyle: NavbarStyle) => {
    setPreferences((current) => ({ ...current, navbarStyle }));
  }, []);

  const setWarmFilter = useCallback((warmFilter: boolean) => {
    setPreferences((current) => ({ ...current, warmFilter }));
  }, []);

  const setHighContrast = useCallback((highContrast: boolean) => {
    setPreferences((current) => ({ ...current, highContrast }));
  }, []);

  const setReducedMotion = useCallback((reducedMotion: boolean) => {
    setPreferences((current) => ({ ...current, reducedMotion }));
  }, []);

  const setDataSaver = useCallback((dataSaver: boolean) => {
    setPreferences((current) => ({ ...current, dataSaver }));
  }, []);

  const setQuickListButton = useCallback((quickListButton: boolean) => {
    setPreferences((current) => ({ ...current, quickListButton }));
  }, []);

  const setHeroAutoRotate = useCallback((heroAutoRotate: boolean) => {
    setPreferences((current) => ({ ...current, heroAutoRotate }));
  }, []);

  const setPrivacyMode = useCallback((privacyMode: boolean) => {
    setPreferences((current) => ({ ...current, privacyMode }));
  }, []);

  const setPlayerLightsOff = useCallback((playerLightsOff: boolean) => {
    setPreferences((current) => ({ ...current, playerLightsOff }));
  }, []);

  const setPlayerWidth = useCallback((playerWidth: PlayerWidth) => {
    setPreferences((current) => ({ ...current, playerWidth }));
  }, []);

  const setScrollProgressBar = useCallback((scrollProgressBar: boolean) => {
    setPreferences((current) => ({ ...current, scrollProgressBar }));
  }, []);

  const setShowBackToTop = useCallback((showBackToTop: boolean) => {
    setPreferences((current) => ({ ...current, showBackToTop }));
  }, []);

  const setPlayerAmbientGlow = useCallback((playerAmbientGlow: boolean) => {
    setPreferences((current) => ({ ...current, playerAmbientGlow }));
  }, []);

  const setAmbientIntensity = useCallback((ambientIntensity: AmbientIntensity) => {
    setPreferences((current) => ({ ...current, ambientIntensity }));
  }, []);

  const setPlayerFocusMode = useCallback((playerFocusMode: boolean) => {
    setPreferences((current) => ({ ...current, playerFocusMode }));
  }, []);

  const setShowRecentlyViewed = useCallback((showRecentlyViewed: boolean) => {
    setPreferences((current) => ({ ...current, showRecentlyViewed }));
  }, []);

  const setConfettiEnabled = useCallback((confettiEnabled: boolean) => {
    setPreferences((current) => ({ ...current, confettiEnabled }));
  }, []);

  const setPlayerToolbarVisible = useCallback((playerToolbarVisible: boolean) => {
    setPreferences((current) => ({ ...current, playerToolbarVisible }));
  }, []);

  const setShowPlayerSessionTimer = useCallback((showPlayerSessionTimer: boolean) => {
    setPreferences((current) => ({ ...current, showPlayerSessionTimer }));
  }, []);

  const setShowAmbientMusic = useCallback((showAmbientMusic: boolean) => {
    setPreferences((current) => ({ ...current, showAmbientMusic }));
  }, []);

  const setShowAiCompanion = useCallback((showAiCompanion: boolean) => {
    setPreferences((current) => ({ ...current, showAiCompanion }));
  }, []);

  const setShowFooterQuotes = useCallback((showFooterQuotes: boolean) => {
    setPreferences((current) => ({ ...current, showFooterQuotes }));
  }, []);

  const setShowAnimeIntel = useCallback((showAnimeIntel: boolean) => {
    setPreferences((current) => ({ ...current, showAnimeIntel }));
  }, []);

  const setShowAtelierShortcuts = useCallback((showAtelierShortcuts: boolean) => {
    setPreferences((current) => ({ ...current, showAtelierShortcuts }));
  }, []);

  const setShowInfoBanner = useCallback((showInfoBanner: boolean) => {
    setPreferences((current) => ({ ...current, showInfoBanner }));
  }, []);

  const setEnableComparator = useCallback((enableComparator: boolean) => {
    setPreferences((current) => ({ ...current, enableComparator }));
  }, []);

  const setEnableSessionGoal = useCallback((enableSessionGoal: boolean) => {
    setPreferences((current) => ({ ...current, enableSessionGoal }));
  }, []);

  const setHomeInterface = useCallback((homeInterface: HomeInterfaceMode) => {
    setPreferences((current) => ({ ...current, homeInterface }));
  }, []);

  const setHardwareAcceleration = useCallback((hardwareAcceleration: HardwareAccelerationMode) => {
    setPreferences((current) => ({ ...current, hardwareAcceleration }));
  }, []);

  const setDiscordRichPresence = useCallback((discordRichPresence: boolean) => {
    setPreferences((current) => ({ ...current, discordRichPresence }));
  }, []);

  const setDiscordRichPresenceShowSynopsis = useCallback(
    (discordRichPresenceShowSynopsis: boolean) => {
      setPreferences((current) => ({ ...current, discordRichPresenceShowSynopsis }));
    },
    [],
  );

  const resolvedHardwareAcceleration = useMemo(
    () =>
      resolveHardwareAcceleration(
        preferences.hardwareAcceleration,
        ready
          ? detectHardwareProfile()
          : {
              hardwareConcurrency: null,
              deviceMemory: null,
              saveData: false,
              prefersReducedMotion: false,
              softwareRenderer: false,
            },
        { dataSaver: preferences.dataSaver, reducedMotion: preferences.reducedMotion },
      ),
    [preferences.hardwareAcceleration, preferences.dataSaver, preferences.reducedMotion, ready],
  );

  const toggleNavbarShortcut = useCallback((id: NavbarItemId) => {
    setPreferences((current) => ({
      ...current,
      navbarItems: toggleNavbarItem(current.navbarItems, id),
    }));
  }, []);

  const moveNavbarShortcut = useCallback((id: NavbarItemId, direction: "left" | "right") => {
    setPreferences((current) => ({
      ...current,
      navbarItems: moveNavbarItem(current.navbarItems, id, direction),
    }));
  }, []);

  const resetNavbarShortcuts = useCallback(() => {
    setPreferences((current) => ({
      ...current,
      navbarItems: [...DEFAULT_NAVBAR_ITEMS],
    }));
  }, []);

  const toggleHomeBlock = useCallback((id: HomeBlockId) => {
    setPreferences((current) => ({
      ...current,
      homeBlocks: current.homeBlocks.map((block) =>
        block.id === id ? { ...block, visible: !block.visible } : block,
      ),
    }));
  }, []);

  const moveHomeBlock = useCallback((id: HomeBlockId, direction: "up" | "down") => {
    setPreferences((current) => {
      const index = current.homeBlocks.findIndex((block) => block.id === id);
      const target = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= current.homeBlocks.length) return current;
      const homeBlocks = [...current.homeBlocks];
      const [moved] = homeBlocks.splice(index, 1);
      if (!moved) return current;
      homeBlocks.splice(target, 0, moved);
      return { ...current, homeBlocks };
    });
  }, []);

  const reorderHomeBlock = useCallback((sourceId: HomeBlockId, targetId: HomeBlockId) => {
    setPreferences((current) => {
      const sourceIndex = current.homeBlocks.findIndex((block) => block.id === sourceId);
      const targetIndex = current.homeBlocks.findIndex((block) => block.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;
      const homeBlocks = [...current.homeBlocks];
      const [moved] = homeBlocks.splice(sourceIndex, 1);
      if (!moved) return current;
      homeBlocks.splice(targetIndex, 0, moved);
      return { ...current, homeBlocks };
    });
  }, []);

  const applyPreset = useCallback((presetId: string) => {
    const preset = STYLE_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    if (preset.patch.titleFormat) {
      setPreferredTitleFormat(preset.patch.titleFormat);
    }
    setPreferences((current) => ({
      ...current,
      ...preset.patch,
    }));
  }, []);

  const importPreferencesJson = useCallback((raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      const normalized = normalizePreferences(parsed);
      setPreferredTitleFormat(normalized.titleFormat);
      setPreferences(normalized);
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetAll = useCallback(() => {
    const defaults = {
      ...DEFAULT_PREFERENCES,
      navbarItems: [...DEFAULT_NAVBAR_ITEMS],
      homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })),
    };
    setPreferredTitleFormat(defaults.titleFormat);
    setPreferences(defaults);
  }, []);

  const value = useMemo<ThemePreferencesContextValue>(
    () => ({
      preferences,
      setTheme,
      setGeminiGlow,
      setCustomAccent,
      setSurfaceMood,
      setAuroraBackground,
      setAuroraIntensity,
      setAuroraSpeed,
      setAuroraInteractive,
      setFontStyle,
      setTextScale,
      setGlassBlur,
      setCornerRadius,
      setGridDensity,
      setCinemaMode,
      setFilmGrain,
      setWinterSnow,
      setVhsMode,
      setSakuraPetals,
      setMangaMode,
      setShowCardScores,
      setHoverPreview,
      setSpoilerFree,
      setKeyboardShortcuts,
      setSessionReminderMinutes,
      setDefaultLanguage,
      setBackgroundTrailers,
      setMutedByDefault,
      setTitleFormat,
      setNavbarStyle,
      setWarmFilter,
      setHighContrast,
      setReducedMotion,
      setDataSaver,
      setQuickListButton,
      setHeroAutoRotate,
      setPrivacyMode,
      setPlayerLightsOff,
      setPlayerWidth,
      setScrollProgressBar,
      setShowBackToTop,
      setPlayerAmbientGlow,
      setAmbientIntensity,
      setPlayerFocusMode,
      setShowRecentlyViewed,
      setConfettiEnabled,
      setPlayerToolbarVisible,
      setShowPlayerSessionTimer,
      setShowAmbientMusic,
      setShowAiCompanion,
      setShowFooterQuotes,
      setShowAnimeIntel,
      setShowAtelierShortcuts,
      setShowInfoBanner,
      setEnableComparator,
      setEnableSessionGoal,
      setHomeInterface,
      setHardwareAcceleration,
      setDiscordRichPresence,
      setDiscordRichPresenceShowSynopsis,
      effectiveHardwareAcceleration: resolvedHardwareAcceleration.effectiveMode,
      hardwareAccelerationReason: resolvedHardwareAcceleration.reason,
      toggleNavbarShortcut,
      moveNavbarShortcut,
      resetNavbarShortcuts,
      toggleHomeBlock,
      moveHomeBlock,
      reorderHomeBlock,
      applyPreset,
      importPreferencesJson,
      resetAll,
    }),
    [
      preferences,
      setTheme,
      setGeminiGlow,
      setCustomAccent,
      setSurfaceMood,
      setAuroraBackground,
      setAuroraIntensity,
      setAuroraSpeed,
      setAuroraInteractive,
      setFontStyle,
      setTextScale,
      setGlassBlur,
      setCornerRadius,
      setGridDensity,
      setCinemaMode,
      setFilmGrain,
      setWinterSnow,
      setVhsMode,
      setSakuraPetals,
      setMangaMode,
      setShowCardScores,
      setHoverPreview,
      setSpoilerFree,
      setKeyboardShortcuts,
      setSessionReminderMinutes,
      setDefaultLanguage,
      setBackgroundTrailers,
      setMutedByDefault,
      setTitleFormat,
      setNavbarStyle,
      setWarmFilter,
      setHighContrast,
      setReducedMotion,
      setDataSaver,
      setQuickListButton,
      setHeroAutoRotate,
      setPrivacyMode,
      setPlayerLightsOff,
      setPlayerWidth,
      setScrollProgressBar,
      setShowBackToTop,
      setPlayerAmbientGlow,
      setAmbientIntensity,
      setPlayerFocusMode,
      setShowRecentlyViewed,
      setConfettiEnabled,
      setPlayerToolbarVisible,
      setShowPlayerSessionTimer,
      setShowAmbientMusic,
      setShowAiCompanion,
      setShowFooterQuotes,
      setShowAnimeIntel,
      setShowAtelierShortcuts,
      setShowInfoBanner,
      setEnableComparator,
      setEnableSessionGoal,
      setHomeInterface,
      setHardwareAcceleration,
      setDiscordRichPresence,
      setDiscordRichPresenceShowSynopsis,
      resolvedHardwareAcceleration.effectiveMode,
      resolvedHardwareAcceleration.reason,
      toggleNavbarShortcut,
      moveNavbarShortcut,
      resetNavbarShortcuts,
      toggleHomeBlock,
      moveHomeBlock,
      reorderHomeBlock,
      applyPreset,
      importPreferencesJson,
      resetAll,
    ],
  );

  return (
    <ThemePreferencesContext.Provider value={value}>{children}</ThemePreferencesContext.Provider>
  );
}

export const useThemePreferences = () => useContext(ThemePreferencesContext);

/** Compatibility helper for components that only need the accent theme. */
export const useTheme = () => {
  const { preferences, setTheme } = useThemePreferences();
  return { theme: preferences.theme, setTheme };
};
