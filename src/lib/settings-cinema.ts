import { normalizeHexColor } from "@/lib/anime-palette";
import {
  DEFAULT_PREFERENCES,
  ECLIPSE_THEME_META,
  GEMINI_THEME_META,
  SURFACE_MOODS,
  THEMES,
  UNIVERSE_THEMES_META,
  type DefaultLanguage,
  type EffectiveHardwareAcceleration,
  type SurfaceMood,
  type ThemePreferences,
  type ThemeSelection,
} from "@/lib/theme";

export type SettingsSectionId = "apparence" | "lecture" | "confort" | "donnees";

export interface SettingsSearchEntry {
  id: string;
  section: SettingsSectionId;
  label: string;
  keywords: readonly string[];
}

export const SETTINGS_SEARCH_ENTRIES: readonly SettingsSearchEntry[] = [
  {
    id: "accent",
    section: "apparence",
    label: "Couleur d'accentuation",
    keywords: ["couleur", "theme", "accent", "violet", "sakura", "ocean", "gemini", "palette"],
  },
  {
    id: "surface",
    section: "apparence",
    label: "Nuance du fond",
    keywords: ["fond", "surface", "obsidienne", "minuit", "oled", "noir", "ardoise"],
  },
  {
    id: "typography",
    section: "apparence",
    label: "Typographie & Affichage",
    keywords: [
      "police",
      "font",
      "texte",
      "taille",
      "densite",
      "grille",
      "arrondi",
      "carte",
      "flou",
      "verre",
    ],
  },
  {
    id: "catalog-prefs",
    section: "lecture",
    label: "Catalogue & Langue",
    keywords: ["langue", "vostfr", "vf", "titre", "romaji", "japonais", "bande-annonce", "trailer"],
  },
  {
    id: "video-player",
    section: "lecture",
    label: "Lecteur vidéo",
    keywords: [
      "lecteur",
      "video",
      "largeur",
      "cinema",
      "halo",
      "ambiant",
      "salle sombre",
      "concentration",
      "barre",
      "chronometre",
      "seance",
    ],
  },
  {
    id: "discord-presence",
    section: "lecture",
    label: "Discord Rich Presence",
    keywords: [
      "discord",
      "rich",
      "presence",
      "rpc",
      "statut",
      "profil",
      "activite",
      "regarde",
      "partage",
      "synopsis",
      "desktop",
    ],
  },
  {
    id: "visual-comfort",
    section: "confort",
    label: "Confort visuel & discrétion",
    keywords: [
      "anti-spoiler",
      "spoiler",
      "synopsis",
      "discret",
      "floute",
      "nuit",
      "chaude",
      "filtre",
      "contraste",
      "animation",
      "mouvement",
    ],
  },
  {
    id: "performance",
    section: "confort",
    label: "Performances & navigation",
    keywords: [
      "performance",
      "gpu",
      "cpu",
      "acceleration",
      "materielle",
      "pause",
      "rappel",
      "economie",
      "donnees",
      "raccourcis",
      "clavier",
      "retour",
      "haut",
    ],
  },
  {
    id: "local-data",
    section: "donnees",
    label: "Données locales",
    keywords: ["historique", "consultes", "recherches", "notes", "effacer", "vider", "local"],
  },
  {
    id: "backup",
    section: "donnees",
    label: "Sauvegarde & Mode TV",
    keywords: ["sauvegarde", "exporter", "importer", "json", "copier", "telecharger", "tv"],
  },
];

const FALLBACK_ACCENT_HEX = "#8b5cf6";

export function resolveSettingsAccentHex(
  theme: ThemeSelection,
  customAccent?: string | null,
): string {
  if (theme === "custom") {
    return normalizeHexColor(customAccent) ?? FALLBACK_ACCENT_HEX;
  }
  if (theme === "gemini") {
    return GEMINI_THEME_META.hex;
  }
  if (theme === "eclipse") {
    return ECLIPSE_THEME_META.hex;
  }
  const standard = THEMES.find((t) => t.id === theme);
  if (standard) {
    return standard.hex;
  }
  const universe = UNIVERSE_THEMES_META.find((u) => u.id === theme);
  if (universe) {
    return universe.hex;
  }
  return FALLBACK_ACCENT_HEX;
}

export function resolveThemeLabel(theme: ThemeSelection): string {
  if (theme === "custom") return "Personnalisée";
  if (theme === "gemini") return GEMINI_THEME_META.label;
  if (theme === "eclipse") return ECLIPSE_THEME_META.label;
  const standard = THEMES.find((t) => t.id === theme);
  if (standard) return standard.label;
  const universe = UNIVERSE_THEMES_META.find((u) => u.id === theme);
  if (universe) return universe.label;
  return "Violet";
}

export function resolveSurfaceMoodInfo(mood: SurfaceMood): {
  label: string;
  hint: string;
  bg: string;
} {
  const found = SURFACE_MOODS.find((item) => item.id === mood);
  return found ?? SURFACE_MOODS[0]!;
}

const TRACKED_SETTINGS_KEYS: readonly (keyof ThemePreferences)[] = [
  "theme",
  "geminiGlow",
  "surfaceMood",
  "fontStyle",
  "textScale",
  "glassBlur",
  "cornerRadius",
  "gridDensity",
  "defaultLanguage",
  "titleFormat",
  "backgroundTrailers",
  "playerWidth",
  "playerAmbientGlow",
  "ambientIntensity",
  "playerLightsOff",
  "playerFocusMode",
  "playerToolbarVisible",
  "showPlayerSessionTimer",
  "discordRichPresence",
  "discordRichPresenceShowSynopsis",
  "spoilerFree",
  "privacyMode",
  "warmFilter",
  "highContrast",
  "reducedMotion",
  "hardwareAcceleration",
  "sessionReminderMinutes",
  "dataSaver",
  "keyboardShortcuts",
  "showBackToTop",
];

export function countCustomizedSettings(preferences: ThemePreferences): number {
  let count = 0;
  for (const key of TRACKED_SETTINGS_KEYS) {
    if (preferences[key] !== DEFAULT_PREFERENCES[key]) {
      count += 1;
    }
  }
  if (
    preferences.theme === "custom" &&
    preferences.customAccent.toLowerCase() !== DEFAULT_PREFERENCES.customAccent.toLowerCase()
  ) {
    // Theme already counts as 1 modification; avoid double counting customAccent
  }
  return count;
}

export function buildSettingsMetaSegments(params: {
  theme: ThemeSelection;
  surfaceMood: SurfaceMood;
  defaultLanguage: DefaultLanguage;
  effectiveHardwareAcceleration: EffectiveHardwareAcceleration;
  customizedCount: number;
}): string[] {
  const segments = [
    resolveThemeLabel(params.theme),
    resolveSurfaceMoodInfo(params.surfaceMood).label,
    params.defaultLanguage,
    params.effectiveHardwareAcceleration === "gpu" ? "GPU actif" : "Mode Éco CPU",
  ];
  if (params.customizedCount > 0) {
    segments.push(
      `${params.customizedCount} réglage${params.customizedCount > 1 ? "s" : ""} personnalisé${params.customizedCount > 1 ? "s" : ""}`,
    );
  }
  return segments;
}

function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function matchSettingsBlocks(query: string): Set<string> | null {
  const normalized = normalizeSearchText(query);
  if (!normalized) return null;
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const matched = new Set<string>();

  for (const entry of SETTINGS_SEARCH_ENTRIES) {
    const haystack = normalizeSearchText(`${entry.label} ${entry.keywords.join(" ")}`);
    if (tokens.every((token) => haystack.includes(token))) {
      matched.add(entry.id);
    }
  }
  return matched;
}
