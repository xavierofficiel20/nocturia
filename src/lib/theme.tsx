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
import { AuthContext, useAuth } from "@/lib/auth";

export const THEMES = [
  { id: "violet", label: "Violet néon", hex: "#8b5cf6" },
  { id: "sakura", label: "Sakura", hex: "#f9a8d4" },
  { id: "ocean", label: "Océan", hex: "#38bdf8" },
  { id: "braise", label: "Braise", hex: "#f97316" },
  { id: "jade", label: "Jade", hex: "#34d399" },
  { id: "crepuscule", label: "Crépuscule", hex: "#fb7185" },
  { id: "glace", label: "Glace", hex: "#bae6fd" },
  { id: "cyber", label: "Cyber", hex: "#a3e635" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export type ThemeSelection = ThemeId | "custom";
export type GlassBlur = "light" | "normal" | "intense";
export type CornerRadius = "square" | "rounded" | "very-rounded";
export type GridDensity = "compact" | "normal" | "large";
export type DefaultLanguage = "VOSTFR" | "VF";
export type HomeBlockId = "featured" | "resume" | "trending" | "season" | "popular" | "top";

export interface HomeBlockPreference {
  id: HomeBlockId;
  visible: boolean;
}

export interface ThemePreferences {
  theme: ThemeSelection;
  customAccent: string;
  glassBlur: GlassBlur;
  cornerRadius: CornerRadius;
  gridDensity: GridDensity;
  cinemaMode: boolean;
  defaultLanguage: DefaultLanguage;
  backgroundTrailers: boolean;
  mutedByDefault: boolean;
  homeBlocks: HomeBlockPreference[];
}

export const HOME_BLOCK_LABELS: Record<HomeBlockId, string> = {
  featured: "Hero Vedette",
  resume: "Reprendre la lecture",
  trending: "Tendances de la semaine",
  season: "Saison en cours",
  popular: "Populaires",
  top: "Mieux notés",
};

export const DEFAULT_HOME_BLOCKS: HomeBlockPreference[] = [
  { id: "featured", visible: true },
  { id: "resume", visible: true },
  { id: "trending", visible: true },
  { id: "season", visible: true },
  { id: "popular", visible: true },
  { id: "top", visible: true },
];

export const DEFAULT_PREFERENCES: ThemePreferences = {
  theme: "violet",
  customAccent: "#8b5cf6",
  glassBlur: "normal",
  cornerRadius: "rounded",
  gridDensity: "normal",
  cinemaMode: false,
  defaultLanguage: "VOSTFR",
  backgroundTrailers: true,
  mutedByDefault: true,
  homeBlocks: DEFAULT_HOME_BLOCKS.map((block) => ({ ...block })),
};

/* ---------- Mapping Supabase (user_settings) ---------- */

interface DbUserSettings {
  id: string;
  user_id: string;
  preferences: ThemePreferences;
  updated_at: string;
}

function preferencesToDbSettings(
  preferences: ThemePreferences,
  userId: string,
): Partial<DbUserSettings> {
  return {
    user_id: userId,
    preferences,
    updated_at: new Date().toISOString(),
  };
}

function dbSettingsToPreferences(db: DbUserSettings): ThemePreferences {
  return db.preferences;
}

const STORAGE_KEY = "nocturia-preferences";
const LEGACY_STORAGE_KEY = "nocturia-theme";
const THEME_IDS = new Set<string>(THEMES.map((theme) => theme.id));

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === "string" && values.includes(value as T);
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

function normalizePreferences(value: unknown): ThemePreferences {
  if (!value || typeof value !== "object") return { ...DEFAULT_PREFERENCES, homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })) };

  const candidate = value as Partial<Record<keyof ThemePreferences, unknown>>;
  const theme: ThemeSelection =
    candidate.theme === "custom"
      ? "custom"
      : typeof candidate.theme === "string" && THEME_IDS.has(candidate.theme)
        ? (candidate.theme as ThemeId)
        : DEFAULT_PREFERENCES.theme;
  const customAccent =
    typeof candidate.customAccent === "string" && /^#[0-9a-f]{6}$/i.test(candidate.customAccent)
      ? candidate.customAccent
      : DEFAULT_PREFERENCES.customAccent;

  return {
    theme,
    customAccent,
    glassBlur: isOneOf(candidate.glassBlur, ["light", "normal", "intense"] as const)
      ? candidate.glassBlur
      : DEFAULT_PREFERENCES.glassBlur,
    cornerRadius: isOneOf(candidate.cornerRadius, ["square", "rounded", "very-rounded"] as const)
      ? candidate.cornerRadius
      : DEFAULT_PREFERENCES.cornerRadius,
    gridDensity: isOneOf(candidate.gridDensity, ["compact", "normal", "large"] as const)
      ? candidate.gridDensity
      : DEFAULT_PREFERENCES.gridDensity,
    cinemaMode:
      typeof candidate.cinemaMode === "boolean" ? candidate.cinemaMode : DEFAULT_PREFERENCES.cinemaMode,
    defaultLanguage: isOneOf(candidate.defaultLanguage, ["VOSTFR", "VF"] as const)
      ? candidate.defaultLanguage
      : DEFAULT_PREFERENCES.defaultLanguage,
    backgroundTrailers:
      typeof candidate.backgroundTrailers === "boolean"
        ? candidate.backgroundTrailers
        : DEFAULT_PREFERENCES.backgroundTrailers,
    mutedByDefault:
      typeof candidate.mutedByDefault === "boolean"
        ? candidate.mutedByDefault
        : DEFAULT_PREFERENCES.mutedByDefault,
    homeBlocks: normalizeHomeBlocks(candidate.homeBlocks),
  };
}

function readPreferences(): ThemePreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizePreferences(JSON.parse(raw) as unknown);

    const legacyTheme = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyTheme && THEME_IDS.has(legacyTheme)) {
      return { ...DEFAULT_PREFERENCES, theme: legacyTheme as ThemeId, homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })) };
    }
  } catch {
    /* localStorage can be unavailable in privacy mode. */
  }
  return { ...DEFAULT_PREFERENCES, homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })) };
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
  const luminance = 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
  return luminance > 0.46 ? "#09090b" : "#ffffff";
}

const GLASS_BLUR_VALUES: Record<GlassBlur, string> = {
  light: "12px",
  normal: "24px",
  intense: "40px",
};

const RADIUS_VALUES: Record<CornerRadius, string> = {
  square: "0.375rem",
  rounded: "0.75rem",
  "very-rounded": "1.25rem",
};

const GRID_DENSITY_VALUES: Record<GridDensity, { columns: string; gap: string; rowWidth: string }> = {
  compact: { columns: "3 4 5 6 8", gap: "1.25rem 0.75rem", rowWidth: "13%" },
  normal: { columns: "3 4 5 6 6", gap: "1.75rem 1rem", rowWidth: "15.5%" },
  large: { columns: "2 3 4 5 5", gap: "2rem 1.25rem", rowWidth: "19%" },
};

function applyPreferences(preferences: ThemePreferences) {
  const root = document.documentElement;
  root.setAttribute("data-theme", preferences.theme);
  root.setAttribute("data-glass-blur", preferences.glassBlur);
  root.setAttribute("data-radius", preferences.cornerRadius);
  root.setAttribute("data-density", preferences.gridDensity);
  root.setAttribute("data-language", preferences.defaultLanguage);
  root.setAttribute("data-cinema-mode", String(preferences.cinemaMode));
  root.classList.toggle("cinema-mode", preferences.cinemaMode);
  root.style.setProperty("--glass-blur", GLASS_BLUR_VALUES[preferences.glassBlur]);
  root.style.setProperty("--radius", RADIUS_VALUES[preferences.cornerRadius]);
  root.style.setProperty("--custom-accent", preferences.customAccent);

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

/** Inline script run before paint so saved preferences never flash. */
export const themeBootScript = `(function(){try{var key="${STORAGE_KEY}";var raw=localStorage.getItem(key);var p=raw?JSON.parse(raw):null;if(!p){var legacy=localStorage.getItem("${LEGACY_STORAGE_KEY}");p=legacy?{theme:legacy}:null}if(!p)return;var root=document.documentElement;if(p.theme)root.setAttribute("data-theme",p.theme);if(p.glassBlur)root.setAttribute("data-glass-blur",p.glassBlur);if(p.cornerRadius)root.setAttribute("data-radius",p.cornerRadius);if(p.gridDensity)root.setAttribute("data-density",p.gridDensity);if(p.defaultLanguage)root.setAttribute("data-language",p.defaultLanguage);if(typeof p.cinemaMode==="boolean"){root.setAttribute("data-cinema-mode",String(p.cinemaMode));root.classList.toggle("cinema-mode",p.cinemaMode)}if(p.theme==="custom"&&typeof p.customAccent==="string"&&/^#[0-9a-f]{6}$/i.test(p.customAccent)){root.style.setProperty("--primary",p.customAccent);var hex=p.customAccent.slice(1);var rgb=[0,2,4].map(function(i){return parseInt(hex.slice(i,i+2),16)/255}).map(function(c){return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});var l=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];root.style.setProperty("--primary-foreground",l>.46?"#09090b":"#ffffff")}}catch(e){}})();`;

interface ThemePreferencesContextValue {
  preferences: ThemePreferences;
  setTheme: (theme: ThemeSelection) => void;
  setCustomAccent: (accent: string) => void;
  setGlassBlur: (blur: GlassBlur) => void;
  setCornerRadius: (radius: CornerRadius) => void;
  setGridDensity: (density: GridDensity) => void;
  setCinemaMode: (enabled: boolean) => void;
  setDefaultLanguage: (language: DefaultLanguage) => void;
  setBackgroundTrailers: (enabled: boolean) => void;
  setMutedByDefault: (muted: boolean) => void;
  toggleHomeBlock: (id: HomeBlockId) => void;
  moveHomeBlock: (id: HomeBlockId, direction: "up" | "down") => void;
  reorderHomeBlock: (sourceId: HomeBlockId, targetId: HomeBlockId) => void;
  resetAll: () => void;
}

export const ThemePreferencesContext = createContext<ThemePreferencesContextValue>({
  preferences: DEFAULT_PREFERENCES,
  setTheme: () => {},
  setCustomAccent: () => {},
  setGlassBlur: () => {},
  setCornerRadius: () => {},
  setGridDensity: () => {},
  setCinemaMode: () => {},
  setDefaultLanguage: () => {},
  setBackgroundTrailers: () => {},
  setMutedByDefault: () => {},
  toggleHomeBlock: () => {},
  moveHomeBlock: () => {},
  reorderHomeBlock: () => {},
  resetAll: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const [preferences, setPreferences] = useState<ThemePreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })),
  }));
  const [ready, setReady] = useState(false);
  const saveSettingsRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPreferences(readPreferences());
    setReady(true);
  }, []);

  // Charger les préférences depuis l'API serveur à la connexion
  useEffect(() => {
    if (!user) return;

    const loadSettings = async () => {
      try {
        const res = await fetch("/api/settings", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && data.settings) {
          const cloudPrefs = normalizePreferences(data.settings.preferences ?? {});
          // Appliquer aussi default_language et theme depuis les settings plats
          const merged: ThemePreferences = {
            ...cloudPrefs,
            defaultLanguage: (data.settings.default_language as ThemePreferences["defaultLanguage"]) ?? cloudPrefs.defaultLanguage,
            theme: (data.settings.theme as ThemePreferences["theme"]) ?? cloudPrefs.theme,
          };
          setPreferences(merged);
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {
            /* storage unavailable */
          }
        }
      } catch (err) {
        console.error("[Theme] Erreur chargement paramètres API:", err);
      }
    };

    loadSettings();
  }, [user]);

  useEffect(() => {
    if (!ready) return;
    applyPreferences(preferences);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      /* storage unavailable */
    }
  }, [preferences, ready]);

  // Sauvegarder dans l'API serveur (debounced) à chaque changement
  useEffect(() => {
    if (!ready || !user) return;

    if (saveSettingsRef.current) clearTimeout(saveSettingsRef.current);
    saveSettingsRef.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/settings", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            default_language: preferences.defaultLanguage,
            muted_by_default: preferences.mutedByDefault,
            background_trailers: preferences.backgroundTrailers,
            theme: preferences.theme,
            preferences,
          }),
        });
        if (!res.ok) {
          console.error("[Theme] Erreur sauvegarde paramètres API:", res.status);
        }
      } catch (err) {
        console.error("[Theme] Erreur sauvegarde paramètres API:", err);
      }
    }, 500);

    return () => {
      if (saveSettingsRef.current) clearTimeout(saveSettingsRef.current);
    };
  }, [preferences, ready, user]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        setPreferences(normalizePreferences(JSON.parse(event.newValue) as unknown));
      } catch {
        /* Ignore malformed values from another tab. */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setTheme = useCallback((theme: ThemeSelection) => {
    setPreferences((current) => ({ ...current, theme }));
  }, []);

  const setCustomAccent = useCallback((accent: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(accent)) return;
    setPreferences((current) => ({ ...current, theme: "custom", customAccent: accent.toLowerCase() }));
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

  const setDefaultLanguage = useCallback((defaultLanguage: DefaultLanguage) => {
    setPreferences((current) => ({ ...current, defaultLanguage }));
  }, []);

  const setBackgroundTrailers = useCallback((backgroundTrailers: boolean) => {
    setPreferences((current) => ({ ...current, backgroundTrailers }));
  }, []);

  const setMutedByDefault = useCallback((mutedByDefault: boolean) => {
    setPreferences((current) => ({ ...current, mutedByDefault }));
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

  const resetAll = useCallback(() => {
    const defaults = {
      ...DEFAULT_PREFERENCES,
      homeBlocks: DEFAULT_PREFERENCES.homeBlocks.map((block) => ({ ...block })),
    };
    setPreferences(defaults);
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo<ThemePreferencesContextValue>(
    () => ({
      preferences,
      setTheme,
      setCustomAccent,
      setGlassBlur,
      setCornerRadius,
      setGridDensity,
      setCinemaMode,
      setDefaultLanguage,
      setBackgroundTrailers,
      setMutedByDefault,
      toggleHomeBlock,
      moveHomeBlock,
      reorderHomeBlock,
      resetAll,
    }),
    [
      preferences,
      setTheme,
      setCustomAccent,
      setGlassBlur,
      setCornerRadius,
      setGridDensity,
      setCinemaMode,
      setDefaultLanguage,
      setBackgroundTrailers,
      setMutedByDefault,
      toggleHomeBlock,
      moveHomeBlock,
      reorderHomeBlock,
      resetAll,
    ],
  );

  return <ThemePreferencesContext.Provider value={value}>{children}</ThemePreferencesContext.Provider>;
}

export const useThemePreferences = () => useContext(ThemePreferencesContext);

/** Compatibility helper for components that only need the accent theme. */
export const useTheme = () => {
  const { preferences, setTheme } = useThemePreferences();
  return { theme: preferences.theme, setTheme };
};
