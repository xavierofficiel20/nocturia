import { useMemo, useState } from "react";
import {
  Check,
  Database,
  Lock,
  Palette,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from "lucide-react";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import {
  ECLIPSE_THEME_META,
  GEMINI_THEME_META,
  SURFACE_MOODS,
  THEMES,
  UNIVERSE_THEMES_META,
  useThemePreferences,
  type AmbientIntensity,
  type CornerRadius,
  type DefaultLanguage,
  type FontStyle,
  type GlassBlur,
  type GridDensity,
  type HardwareAccelerationMode,
  type PlayerWidth,
  type SessionReminderMinutes,
  type TextScale,
  type TitleFormat,
} from "@/lib/theme";
import {
  hasUnlockedEclipseTheme,
  hasUnlockedGeminiTheme,
  hasUnlockedUniverseTheme,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import {
  buildSettingsMetaSegments,
  countCustomizedSettings,
  matchSettingsBlocks,
  resolveSettingsAccentHex,
  type SettingsSectionId,
} from "@/lib/settings-cinema";
import { useTV } from "@/lib/tv-context";
import {
  BackupControls,
  LocalDataControls,
  SegmentedChoice,
  SettingSwitchRow,
} from "@/components/nocturia/SettingsControls";
import { SettingsLivePreview } from "@/components/nocturia/SettingsLivePreview";
import { GeminiLogoMark } from "@/components/nocturia/GeminiThemeVisuals";
import { triggerCinemaIntroReplay } from "@/components/nocturia/CinemaMotion";
import { cn } from "@/lib/utils";

const SECTIONS: readonly {
  id: SettingsSectionId;
  label: string;
  icon: typeof Palette;
}[] = [
  { id: "apparence", label: "Apparence", icon: Palette },
  { id: "lecture", label: "Lecture", icon: Play },
  { id: "confort", label: "Confort", icon: SlidersHorizontal },
  { id: "donnees", label: "Données", icon: Database },
];

const FONT_OPTIONS: readonly { value: FontStyle; label: string }[] = [
  { value: "editorial", label: "Éditorial" },
  { value: "moderne", label: "Moderne" },
  { value: "douce", label: "Douce" },
];

const TEXT_SCALE_OPTIONS: readonly { value: TextScale; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "normal", label: "Normal" },
  { value: "large", label: "Confort +" },
];

const RADIUS_OPTIONS: readonly { value: CornerRadius; label: string }[] = [
  { value: "square", label: "Net" },
  { value: "rounded", label: "Arrondi" },
  { value: "very-rounded", label: "Doux" },
];

const DENSITY_OPTIONS: readonly { value: GridDensity; label: string }[] = [
  { value: "compact", label: "Dense" },
  { value: "normal", label: "Équilibrée" },
  { value: "large", label: "Aérée" },
];

const BLUR_OPTIONS: readonly { value: GlassBlur; label: string }[] = [
  { value: "light", label: "Léger" },
  { value: "normal", label: "Normal" },
  { value: "intense", label: "Intense" },
];

const LANGUAGE_OPTIONS: readonly { value: DefaultLanguage; label: string }[] = [
  { value: "VOSTFR", label: "VOSTFR" },
  { value: "VF", label: "VF" },
];

const TITLE_OPTIONS: readonly { value: TitleFormat; label: string }[] = [
  { value: "english", label: "Français / Anglais" },
  { value: "romaji", label: "Romaji" },
  { value: "native", label: "Japonais" },
];

const PLAYER_WIDTH_OPTIONS: readonly { value: PlayerWidth; label: string }[] = [
  { value: "normal", label: "Standard" },
  { value: "cinema", label: "Cinéma large" },
];

const AMBIENT_INTENSITY_OPTIONS: readonly { value: AmbientIntensity; label: string }[] = [
  { value: "doux", label: "Subtil" },
  { value: "normal", label: "Normal" },
  { value: "intense", label: "Intense" },
];

const REMINDER_OPTIONS: readonly { value: SessionReminderMinutes; label: string }[] = [
  { value: 0, label: "Désactivé" },
  { value: 45, label: "45 min" },
  { value: 90, label: "90 min" },
  { value: 120, label: "2 h" },
];

const HW_OPTIONS: readonly { value: HardwareAccelerationMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "enabled", label: "GPU actif" },
  { value: "disabled", label: "Éco CPU" },
];

const CINEMA_PANEL =
  "rounded-[26px] border border-white/11 bg-white/[0.045] p-6 backdrop-blur-xl shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)] sm:p-8";

const GLASS_TAB_BASE =
  "inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 text-xs transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]";

const GLASS_TAB_IDLE =
  "border border-white/14 bg-white/[0.06] font-medium text-white/80 backdrop-blur-md hover:border-white/30 hover:bg-white/[0.12] hover:text-white";

const GLASS_TAB_ACTIVE =
  "border border-transparent bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)]";

export function DesktopSettings() {
  const {
    preferences,
    setTheme,
    setGeminiGlow,
    setCustomAccent,
    setSurfaceMood,
    setFontStyle,
    setTextScale,
    setGlassBlur,
    setCornerRadius,
    setGridDensity,
    setSpoilerFree,
    setKeyboardShortcuts,
    setSessionReminderMinutes,
    setDefaultLanguage,
    setBackgroundTrailers,
    setTitleFormat,
    setWarmFilter,
    setHighContrast,
    setReducedMotion,
    setIntroAnimation,
    setDataSaver,
    setPrivacyMode,
    setPlayerLightsOff,
    setPlayerWidth,
    setShowBackToTop,
    setPlayerAmbientGlow,
    setAmbientIntensity,
    setPlayerFocusMode,
    setPlayerToolbarVisible,
    setShowPlayerSessionTimer,
    setHardwareAcceleration,
    effectiveHardwareAcceleration,
    resetAll,
  } = useThemePreferences();

  const extras = useNocturiaExtras();
  const geminiUnlocked = hasUnlockedGeminiTheme(extras);
  const eclipseUnlocked = hasUnlockedEclipseTheme(extras);
  const unlockedUniverses = UNIVERSE_THEMES_META.filter((u) =>
    hasUnlockedUniverseTheme(extras, u.id),
  );
  const { canUseTvMode, isTVMode, toggleTVMode } = useTV();

  const [section, setSection] = useState<SettingsSectionId>("apparence");
  const [searchQuery, setSearchQuery] = useState("");
  const [resetDone, setResetDone] = useState(false);

  const isLightTheme = preferences.theme === "kaze";
  const accentHex = useMemo(
    () => resolveSettingsAccentHex(preferences.theme, preferences.customAccent),
    [preferences.theme, preferences.customAccent],
  );
  const atmosphericPalette = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);
  const customizedCount = useMemo(() => countCustomizedSettings(preferences), [preferences]);
  const metaSegments = useMemo(
    () =>
      buildSettingsMetaSegments({
        theme: preferences.theme,
        surfaceMood: preferences.surfaceMood,
        defaultLanguage: preferences.defaultLanguage,
        effectiveHardwareAcceleration,
        customizedCount,
      }),
    [
      preferences.theme,
      preferences.surfaceMood,
      preferences.defaultLanguage,
      effectiveHardwareAcceleration,
      customizedCount,
    ],
  );

  const matchedBlocks = useMemo(() => matchSettingsBlocks(searchQuery), [searchQuery]);
  const isSearching = matchedBlocks !== null;

  const showBlock = (blockId: string, blockSection: SettingsSectionId) => {
    if (isSearching) {
      return matchedBlocks.has(blockId);
    }
    return section === blockSection;
  };

  const handleReset = () => {
    resetAll();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2200);
  };

  const showAccentOrSurface = showBlock("accent", "apparence") || showBlock("surface", "apparence");
  const showTypography = showBlock("typography", "apparence");
  const showCatalogPrefs = showBlock("catalog-prefs", "lecture");
  const showVideoPlayer = showBlock("video-player", "lecture");
  const showVisualComfort = showBlock("visual-comfort", "confort");
  const showPerformance = showBlock("performance", "confort");
  const showLocalData = showBlock("local-data", "donnees");
  const showBackup = showBlock("backup", "donnees");
  const hasAnyVisibleBlock =
    showAccentOrSurface ||
    showTypography ||
    showCatalogPrefs ||
    showVideoPlayer ||
    showVisualComfort ||
    showPerformance ||
    showLocalData ||
    showBackup;

  return (
    <div
      data-testid="settings-cinema-canvas"
      data-accent-hex={accentHex}
      className={cn(
        "relative isolate min-h-screen overflow-x-clip pb-24",
        isLightTheme && "bg-background",
      )}
      style={!isLightTheme ? { background: atmosphericPalette.pageGradient } : undefined}
    >
      {/* Dégradé atmosphérique dynamique identique à l'accueil, au catalogue et aux fiches d'animé */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
        >
          <div
            className="absolute inset-0 transition-[background] duration-700 ease-out"
            style={{ background: atmosphericPalette.pageGradient }}
          >
            <div
              className="absolute inset-0 transition-[background-image] duration-700 ease-out"
              style={{
                backgroundImage: `radial-gradient(66% 42% at 78% 10%, ${atmosphericPalette.topGlowRgba}, transparent 72%), radial-gradient(58% 44% at 14% 46%, ${atmosphericPalette.midGlowRgba}, transparent 74%), radial-gradient(68% 48% at 62% 84%, ${atmosphericPalette.bottomGlowRgba}, transparent 78%)`,
              }}
            />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="relative z-10">
        {/* 1. En-tête cinéma plein cadre harmonisé avec le Catalogue */}
        <section
          aria-label="En-tête des paramètres"
          className="relative pb-6 pt-28 sm:pb-8 sm:pt-32"
        >
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <h1 className="font-display text-4xl font-bold leading-[1.03] tracking-[-0.03em] text-white sm:text-5xl lg:text-[54px]">
                  Paramètres
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-white/75 sm:text-[15px]">
                  Adapte l&apos;ambiance, le lecteur vidéo et ton confort sur Nocturia. Chaque
                  réglage s&apos;applique en direct et s&apos;enregistre automatiquement.
                </p>
                <p className="mt-3 font-mono text-xs text-white/65 tabular-nums">
                  {metaSegments.join(" · ")}
                </p>
              </div>

              {/* Recherche rapide + Réinitialisation sur une seule ligne verre dépoli */}
              <div className="flex w-full items-center gap-2 sm:gap-2.5 lg:w-auto lg:min-w-[440px]">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/65" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un réglage…"
                    aria-label="Rechercher un réglage"
                    className="h-12 w-full rounded-full border border-white/18 bg-[#0c0f18]/65 pl-11 pr-10 text-sm text-white placeholder:text-white/50 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.7)] backdrop-blur-xl transition-all focus:border-white/40 focus:bg-[#0c0f18]/85 focus:outline-hidden"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Effacer la recherche de réglages"
                      className="absolute right-3 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-white/65 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/16 bg-white/[0.07] px-4 text-xs font-medium text-white/90 backdrop-blur-xl transition-all hover:border-white/32 hover:bg-white/[0.13] hover:text-white active:scale-[0.98] sm:px-5"
                >
                  {resetDone ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  {resetDone ? "Réinitialisé" : "Réinitialiser"}
                </button>
              </div>
            </div>

            {/* Barre d'onglets horizontale verre dépoli + actif ivoire (#f5f0e6) */}
            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
              <nav
                aria-label="Catégories de paramètres"
                className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0"
              >
                {SECTIONS.map((item) => {
                  const Icon = item.icon;
                  const active = !isSearching && section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setSearchQuery("");
                      }}
                      aria-pressed={active}
                      className={cn(GLASS_TAB_BASE, active ? GLASS_TAB_ACTIVE : GLASS_TAB_IDLE)}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>

              {isSearching ? (
                <div className="flex items-center gap-3 text-xs text-white/70">
                  <span className="font-mono tabular-nums">
                    {matchedBlocks.size === 0
                      ? "Aucun résultat"
                      : `${matchedBlocks.size} section${matchedBlocks.size > 1 ? "s" : ""} trouvée${matchedBlocks.size > 1 ? "s" : ""}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="font-medium text-white underline-offset-4 hover:underline"
                  >
                    Tout afficher
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* 2. Corps principal plein cadre 1440px */}
        <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 sm:px-8 lg:px-10">
          {!hasAnyVisibleBlock ? (
            <section className={cn(CINEMA_PANEL, "py-14 text-center")}>
              <p className="font-display text-lg font-bold text-white">
                Aucun réglage trouvé pour « {searchQuery.trim()} »
              </p>
              <p className="mt-1.5 text-xs text-white/60">
                Essaie un autre mot-clé comme couleur, langue, lecteur, spoiler ou sauvegarde.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-5 inline-flex h-10 items-center rounded-full bg-[#f5f0e6] px-5 text-xs font-semibold text-[#111318] transition-all hover:bg-white active:scale-[0.98]"
              >
                Afficher tous les paramètres
              </button>
            </section>
          ) : null}

          {/* SECTION APPARENCE */}
          {showAccentOrSurface ? (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px] xl:gap-8">
              <section className={cn(CINEMA_PANEL, "space-y-8")}>
                {showBlock("accent", "apparence") ? (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                          Couleur d&apos;accentuation
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-white/60">
                          Teinte signature appliquée aux accents, focus et ambiance de Nocturia.
                        </p>
                      </div>

                      <label
                        className={cn(
                          "relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-2.5 rounded-full border px-3.5 text-xs transition-all duration-200",
                          preferences.theme === "custom"
                            ? "border-white/40 bg-white/[0.14] font-semibold text-white"
                            : "border-white/14 bg-white/[0.05] font-medium text-white/80 hover:border-white/30 hover:bg-white/[0.1] hover:text-white",
                        )}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-full ring-1 ring-white/35"
                          style={{ backgroundColor: preferences.customAccent }}
                        />
                        <input
                          type="color"
                          value={preferences.customAccent}
                          onChange={(e) => {
                            setCustomAccent(e.target.value);
                            setTheme("custom");
                          }}
                          aria-label="Couleur personnalisée"
                          className="sr-only"
                        />
                        <span className="whitespace-nowrap">Personnalisée</span>
                        {preferences.theme === "custom" ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-white" />
                        ) : null}
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {THEMES.map((t) => {
                        const active = preferences.theme === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTheme(t.id)}
                            aria-pressed={active}
                            className={cn(
                              "flex min-h-[48px] items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-xs transition-all duration-200 active:scale-[0.98]",
                              active
                                ? "border-white/40 bg-white/[0.14] font-semibold text-white shadow-[0_12px_28px_-14px_rgba(0,0,0,0.75)]"
                                : "border-white/10 bg-white/[0.03] font-medium text-white/75 hover:border-white/25 hover:bg-white/[0.08] hover:text-white",
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-4 w-4 shrink-0 rounded-full ring-1 ring-white/30"
                                style={{ backgroundColor: t.hex }}
                              />
                              <span className="truncate">{t.label}</span>
                            </span>
                            {active ? <Check className="h-3.5 w-3.5 shrink-0 text-white" /> : null}
                          </button>
                        );
                      })}
                    </div>

                    {/* Thème secret Gemini & univers débloqués — séparés par filet fin sans boîte imbriquée */}
                    <div className="border-t border-white/[0.08] pt-5">
                      {geminiUnlocked ? (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.08]">
                                <GeminiLogoMark />
                              </span>
                              <div>
                                <p className="text-sm font-semibold text-white">
                                  Thème Spécial {GEMINI_THEME_META.label}
                                </p>
                                <p className="text-xs text-white/60">
                                  Palette débloquée avec halo lumineux périphérique optionnel.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setTheme("gemini")}
                              className={cn(
                                "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-all active:scale-[0.98]",
                                preferences.theme === "gemini"
                                  ? "bg-[#f5f0e6] text-[#111318]"
                                  : "border border-sky-300/35 bg-sky-400/15 text-white hover:bg-sky-400/25",
                              )}
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Activer le thème Gemini
                            </button>
                          </div>
                          <div className="border-t border-white/[0.07] pt-1">
                            <SettingSwitchRow
                              title="Effet Glow autour du site"
                              description="Ajoute une lueur périphérique inspirée de la palette Gemini."
                              checked={preferences.geminiGlow}
                              onCheckedChange={setGeminiGlow}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3.5">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/55">
                            <Lock className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white/85">
                              Thème &amp; Effet Glow Secrets
                            </p>
                            <p className="text-xs text-white/55">
                              Un thème caché se débloque en explorant attentivement le pied de page.
                            </p>
                          </div>
                        </div>
                      )}

                      {eclipseUnlocked || unlockedUniverses.length > 0 ? (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.07] pt-4">
                          {eclipseUnlocked ? (
                            <button
                              type="button"
                              onClick={() => setTheme("eclipse")}
                              aria-pressed={preferences.theme === "eclipse"}
                              className={cn(
                                "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-xs font-medium transition-all",
                                preferences.theme === "eclipse"
                                  ? "border-red-400/60 bg-red-500/20 text-white"
                                  : "border-white/12 bg-white/[0.05] text-white/75 hover:text-white",
                              )}
                            >
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: ECLIPSE_THEME_META.hex }}
                              />
                              {ECLIPSE_THEME_META.label}
                            </button>
                          ) : null}
                          {unlockedUniverses.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => setTheme(u.id)}
                              aria-pressed={preferences.theme === u.id}
                              className={cn(
                                "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-xs font-medium transition-all",
                                preferences.theme === u.id
                                  ? "border-white/40 bg-white/[0.14] text-white"
                                  : "border-white/12 bg-white/[0.05] text-white/75 hover:text-white",
                              )}
                            >
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{ background: u.swatchGradient }}
                              />
                              {u.label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {showBlock("surface", "apparence") ? (
                  <div
                    className={cn(
                      "space-y-4",
                      showBlock("accent", "apparence") && "border-t border-white/[0.08] pt-7",
                    )}
                  >
                    <div>
                      <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                        Nuance du fond
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-white/60">
                        Choisis la profondeur sombre des surfaces principales du site.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                      {SURFACE_MOODS.map((mood) => {
                        const active = preferences.surfaceMood === mood.id;
                        return (
                          <button
                            key={mood.id}
                            type="button"
                            onClick={() => setSurfaceMood(mood.id)}
                            aria-pressed={active}
                            className={cn(
                              "flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all duration-200 active:scale-[0.98]",
                              active
                                ? "border-white/40 bg-white/[0.13] text-white shadow-[0_12px_28px_-14px_rgba(0,0,0,0.75)]"
                                : "border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25 hover:bg-white/[0.07] hover:text-white",
                            )}
                          >
                            <span
                              className="h-7 w-7 shrink-0 rounded-full border border-white/20 shadow-inner"
                              style={{ backgroundColor: mood.bg }}
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold">
                                {mood.label}
                              </span>
                              <span className="mt-0.5 block truncate text-[11px] text-white/50">
                                {mood.hint}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </section>

              <SettingsLivePreview preferences={preferences} accentHex={accentHex} />
            </div>
          ) : null}

          {showTypography ? (
            <section className={cn(CINEMA_PANEL, "space-y-6")}>
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                  Typographie &amp; Affichage
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white/60">
                  Ajuste le style de police, la taille des textes, la densité des affiches et la
                  finesse du verre dépoli.
                </p>
              </div>
              <div className="space-y-6">
                <div className="grid gap-6 md:grid-cols-3">
                  <SegmentedChoice
                    label="Police d'affichage"
                    value={preferences.fontStyle}
                    options={FONT_OPTIONS}
                    onChange={setFontStyle}
                  />
                  <SegmentedChoice
                    label="Taille du texte"
                    value={preferences.textScale}
                    options={TEXT_SCALE_OPTIONS}
                    onChange={setTextScale}
                  />
                  <SegmentedChoice
                    label="Densité des grilles"
                    value={preferences.gridDensity}
                    options={DENSITY_OPTIONS}
                    onChange={setGridDensity}
                  />
                </div>
                <div className="grid gap-6 border-t border-white/[0.08] pt-6 md:grid-cols-2">
                  <SegmentedChoice
                    label="Arrondi des cartes"
                    value={preferences.cornerRadius}
                    options={RADIUS_OPTIONS}
                    onChange={setCornerRadius}
                  />
                  <SegmentedChoice
                    label="Flou du verre dépoli"
                    value={preferences.glassBlur}
                    options={BLUR_OPTIONS}
                    onChange={setGlassBlur}
                  />
                </div>
              </div>
            </section>
          ) : null}

          {/* SECTION LECTURE */}
          {showCatalogPrefs || showVideoPlayer ? (
            <div className="grid items-stretch gap-6 lg:grid-cols-2">
              {showCatalogPrefs ? (
                <section className={cn(CINEMA_PANEL, "space-y-6")}>
                  <div>
                    <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                      Catalogue &amp; Langue
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-white/60">
                      Choisis ta langue audio prioritaire et l&apos;affichage des titres sur tout le
                      site.
                    </p>
                  </div>
                  <div className="space-y-5">
                    <SegmentedChoice
                      label="Langue par défaut"
                      hint="Sélectionnée automatiquement au lancement d'un épisode."
                      value={preferences.defaultLanguage}
                      options={LANGUAGE_OPTIONS}
                      onChange={setDefaultLanguage}
                    />
                    <SegmentedChoice
                      label="Format des titres"
                      hint="S'applique à l'accueil, au catalogue et à la recherche."
                      value={preferences.titleFormat}
                      options={TITLE_OPTIONS}
                      onChange={setTitleFormat}
                    />
                  </div>
                  <div className="border-t border-white/[0.08] pt-3">
                    <SettingSwitchRow
                      title="Bandes-annonces automatiques"
                      description="Lance silencieusement la bande-annonce YouTube après 5 secondes sur l'accueil et les fiches d'animé."
                      checked={preferences.backgroundTrailers}
                      onCheckedChange={setBackgroundTrailers}
                    />
                  </div>
                </section>
              ) : null}

              {showVideoPlayer ? (
                <section className={cn(CINEMA_PANEL, "space-y-6")}>
                  <div>
                    <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                      Lecteur vidéo
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-white/60">
                      Configure l&apos;ambiance lumineuse et les contrôles affichés autour de la
                      vidéo.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <SegmentedChoice
                      label="Largeur du lecteur"
                      value={preferences.playerWidth}
                      options={PLAYER_WIDTH_OPTIONS}
                      onChange={setPlayerWidth}
                    />
                    {preferences.playerAmbientGlow ? (
                      <SegmentedChoice
                        label="Intensité du halo ambiant"
                        value={preferences.ambientIntensity}
                        options={AMBIENT_INTENSITY_OPTIONS}
                        onChange={setAmbientIntensity}
                      />
                    ) : null}
                  </div>

                  <div className="divide-y divide-white/[0.07] border-t border-white/[0.08] pt-3">
                    <SettingSwitchRow
                      title="Halo lumineux ambiant"
                      description="Projette une douce lueur colorée autour du lecteur pendant la lecture."
                      checked={preferences.playerAmbientGlow}
                      onCheckedChange={setPlayerAmbientGlow}
                    />
                    <SettingSwitchRow
                      title="Mode salle sombre"
                      description="Assombrit le reste de la page pour garder toute l'attention sur l'épisode."
                      checked={preferences.playerLightsOff}
                      onCheckedChange={setPlayerLightsOff}
                    />
                    <SettingSwitchRow
                      title="Mode concentration"
                      description="Masque les éléments secondaires pendant le visionnage."
                      checked={preferences.playerFocusMode}
                      onCheckedChange={setPlayerFocusMode}
                    />
                    <SettingSwitchRow
                      title="Barre d'outils du lecteur"
                      description="Affiche les raccourcis rapides juste sous la vidéo."
                      checked={preferences.playerToolbarVisible}
                      onCheckedChange={setPlayerToolbarVisible}
                    />
                    <SettingSwitchRow
                      title="Chronomètre de séance"
                      description="Indique discrètement le temps passé dans ta séance en cours."
                      checked={preferences.showPlayerSessionTimer}
                      onCheckedChange={setShowPlayerSessionTimer}
                    />
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {/* SECTION CONFORT */}
          {showVisualComfort || showPerformance ? (
            <div className="grid items-stretch gap-6 lg:grid-cols-2">
              {showVisualComfort ? (
                <section className={cn(CINEMA_PANEL, "space-y-5")}>
                  <div>
                    <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                      Confort visuel &amp; discrétion
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-white/60">
                      Des options simples pour naviguer sans spoilers et ménager tes yeux le soir.
                    </p>
                  </div>
                  <div className="divide-y divide-white/[0.07]">
                    <SettingSwitchRow
                      title="Mode anti-spoiler"
                      description="Masque les synopsis sur l'accueil, le catalogue et les fiches tant que tu ne demandes pas à les lire."
                      checked={preferences.spoilerFree}
                      onCheckedChange={setSpoilerFree}
                    />
                    <SettingSwitchRow
                      title="Mode discret"
                      description="Floute légèrement les affiches jusqu'au survol pour naviguer discrètement."
                      checked={preferences.privacyMode}
                      onCheckedChange={setPrivacyMode}
                    />
                    <SettingSwitchRow
                      title="Filtre nuit chaude"
                      description="Ajoute une très légère teinte ambrée pour limiter la fatigue oculaire tard le soir."
                      checked={preferences.warmFilter}
                      onCheckedChange={setWarmFilter}
                    />
                    <SettingSwitchRow
                      title="Contraste renforcé"
                      description="Renforce la lisibilité des textes secondaires et des bordures."
                      checked={preferences.highContrast}
                      onCheckedChange={setHighContrast}
                    />
                    <SettingSwitchRow
                      title="Réduire les animations"
                      description="Rend les transitions quasi instantanées pour une navigation plus sobre."
                      checked={preferences.reducedMotion}
                      onCheckedChange={setReducedMotion}
                    />
                    <div className="space-y-1 pb-2">
                      <SettingSwitchRow
                        title="Animation d'intro au lancement"
                        description="Affiche l'ouverture Nocturia une fois le site entièrement chargé."
                        checked={preferences.introAnimation}
                        onCheckedChange={setIntroAnimation}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <p className="text-[11px] leading-relaxed text-white/50">
                          Tu peux cliquer ou appuyer sur Échap pour la passer à tout moment.
                        </p>
                        <button
                          type="button"
                          onClick={triggerCinemaIntroReplay}
                          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-4 text-xs font-medium text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition hover:border-white/30 hover:bg-white/[0.14] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Rejouer l&apos;intro
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {showPerformance ? (
                <section className={cn(CINEMA_PANEL, "space-y-6")}>
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                        Performances &amp; navigation
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-white/60">
                        Optimise la fluidité selon ton appareil et ta connexion.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-white/60 tabular-nums">
                      {effectiveHardwareAcceleration === "gpu" ? "GPU actif" : "Mode Éco CPU"}
                    </span>
                  </div>

                  <div className="space-y-5">
                    <SegmentedChoice
                      label="Accélération matérielle"
                      value={preferences.hardwareAcceleration}
                      options={HW_OPTIONS}
                      onChange={setHardwareAcceleration}
                    />
                    <SegmentedChoice
                      label="Rappel de pause"
                      value={preferences.sessionReminderMinutes}
                      options={REMINDER_OPTIONS}
                      onChange={setSessionReminderMinutes}
                    />
                  </div>

                  <div className="divide-y divide-white/[0.07] border-t border-white/[0.08] pt-3">
                    <SettingSwitchRow
                      title="Mode économie de données"
                      description="Désactive les bandes-annonces automatiques et allège les effets visuels."
                      checked={preferences.dataSaver}
                      onCheckedChange={setDataSaver}
                    />
                    <SettingSwitchRow
                      title="Raccourcis clavier"
                      description="Active les raccourcis rapides (/ pour rechercher, contrôles du lecteur)."
                      checked={preferences.keyboardShortcuts}
                      onCheckedChange={setKeyboardShortcuts}
                    />
                    <SettingSwitchRow
                      title="Bouton retour en haut"
                      description="Affiche un bouton discret en bas à droite pour remonter en un clic."
                      checked={preferences.showBackToTop}
                      onCheckedChange={setShowBackToTop}
                    />
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {/* SECTION DONNÉES */}
          {showLocalData || showBackup ? (
            <div className="grid items-stretch gap-6 lg:grid-cols-2">
              {showLocalData ? (
                <section className={cn(CINEMA_PANEL, "space-y-5")}>
                  <div>
                    <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                      Données locales
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-white/60">
                      Nettoie en un clic les éléments mémorisés uniquement sur cet appareil.
                    </p>
                  </div>
                  <LocalDataControls />
                </section>
              ) : null}

              {showBackup ? (
                <section className={cn(CINEMA_PANEL, "space-y-6")}>
                  <div className="space-y-4">
                    <div>
                      <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-white">
                        Sauvegarde des réglages
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-white/60">
                        Exporte ou importe tes préférences d&apos;affichage au format JSON.
                      </p>
                    </div>
                    <BackupControls />
                  </div>

                  {canUseTvMode ? (
                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
                      <div className="flex items-center gap-3">
                        <Tv className="h-4.5 w-4.5 shrink-0 text-white/80" />
                        <div>
                          <h3 className="font-display text-base font-bold text-white">Mode TV</h3>
                          <p className="text-xs text-white/60">
                            Interface grand écran pensée pour la télécommande et le clavier.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={toggleTVMode}
                        className="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-[#f5f0e6] px-5 text-xs font-semibold text-[#111318] transition-all hover:bg-white active:scale-[0.98]"
                      >
                        {isTVMode ? "Quitter le Mode TV" : "Activer le Mode TV"}
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
