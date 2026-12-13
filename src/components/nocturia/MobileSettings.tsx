import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Compass,
  EyeOff,
  Film,
  Home,
  Languages,
  Layers,
  Leaf,
  Lock,
  MonitorPlay,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { CINEMA_EASE, triggerCinemaIntroReplay } from "@/components/nocturia/CinemaMotion";
import { GeminiLogoMark } from "@/components/nocturia/GeminiThemeVisuals";
import { NavbarCustomizer } from "@/components/nocturia/NavbarCustomizer";
import {
  BackupControls,
  LivePreviewCard,
  LocalDataControls,
  SegmentedChoice,
  SettingSwitchRow,
} from "@/components/nocturia/SettingsControls";
import {
  hasUnlockedEclipseTheme,
  hasUnlockedGeminiTheme,
  hasUnlockedMangaMode,
  hasUnlockedSakuraPetals,
  hasUnlockedUniverseTheme,
  hasUnlockedVhsMode,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import { dispatchEasterEggTrigger } from "@/lib/easter-eggs";
import {
  ECLIPSE_THEME_META,
  GEMINI_THEME_META,
  HOME_BLOCK_LABELS,
  STYLE_PRESETS,
  SURFACE_MOODS,
  THEMES,
  UNIVERSE_THEMES_META,
  useThemePreferences,
  type AmbientIntensity,
  type DefaultLanguage,
  type FontStyle,
  type GlassBlur,
  type GridDensity,
  type NavbarStyle,
  type SessionReminderMinutes,
  type TextScale,
  type TitleFormat,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

type MobileSection =
  null | "ambiance" | "affichage" | "navigation" | "fonctions" | "accueil" | "lecture" | "outils";

export function MobileSettings() {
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
    setCinemaMode,
    setFilmGrain,
    setIntroAnimation,
    setWinterSnow,
    setVhsMode,
    setSakuraPetals,
    setMangaMode,
    setShowCardScores,
    setHoverPreview,
    setSpoilerFree,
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
    setPrivacyMode,
    setPlayerLightsOff,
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
    toggleHomeBlock,
    moveHomeBlock,
    applyPreset,
    resetAll,
  } = useThemePreferences();

  const extras = useNocturiaExtras();
  const geminiUnlocked = hasUnlockedGeminiTheme(extras);
  const eclipseUnlocked = hasUnlockedEclipseTheme(extras);
  const vhsUnlocked = hasUnlockedVhsMode(extras);
  const sakuraUnlocked = hasUnlockedSakuraPetals(extras);
  const mangaUnlocked = hasUnlockedMangaMode(extras);
  const unlockedUniverses = UNIVERSE_THEMES_META.filter((u) =>
    hasUnlockedUniverseTheme(extras, u.id),
  );
  const unlockedSecretModesCount =
    [eclipseUnlocked, vhsUnlocked, sakuraUnlocked, mangaUnlocked].filter(Boolean).length +
    unlockedUniverses.length;
  const [section, setSection] = useState<MobileSection>(null);
  const [resetDone, setResetDone] = useState(false);

  const activeThemeLabel =
    preferences.theme === "custom"
      ? "Couleur perso"
      : preferences.theme === "gemini"
        ? GEMINI_THEME_META.label
        : preferences.theme === "eclipse"
          ? ECLIPSE_THEME_META.label
          : (UNIVERSE_THEMES_META.find((u) => u.id === preferences.theme)?.label ??
            THEMES.find((t) => t.id === preferences.theme)?.label ??
            "Violet");
  const activeSurfaceLabel =
    SURFACE_MOODS.find((s) => s.id === preferences.surfaceMood)?.label ?? "Obsidienne";
  const visibleBlocksCount = preferences.homeBlocks.filter((b) => b.visible).length;
  const activeFeaturesCount = [
    preferences.showAmbientMusic,
    preferences.showAiCompanion,
    preferences.showFooterQuotes,
    preferences.showInfoBanner,
    preferences.showAtelierShortcuts,
    preferences.playerToolbarVisible,
    preferences.showPlayerSessionTimer,
    preferences.showAnimeIntel,
    preferences.enableComparator,
    preferences.enableSessionGoal,
  ].filter(Boolean).length;
  const titleFormatLabel =
    preferences.titleFormat === "romaji"
      ? "Romaji"
      : preferences.titleFormat === "native"
        ? "Japonais"
        : "International";

  const menuRows: {
    id: Exclude<MobileSection, null>;
    title: string;
    summary: string;
    icon: LucideIcon;
  }[] = [
    {
      id: "ambiance",
      title: "Couleurs et fond",
      summary: `${activeThemeLabel} · ${activeSurfaceLabel}`,
      icon: Palette,
    },
    {
      id: "affichage",
      title: "Titres, texte et affiches",
      summary: `${titleFormatLabel} · ${preferences.textScale === "large" ? "Grand texte" : preferences.textScale === "compact" ? "Texte compact" : "Texte normal"}`,
      icon: Sliders,
    },
    {
      id: "navigation",
      title: "Barre de navigation",
      summary: `${preferences.navbarItems.length} raccourcis dans la barre`,
      icon: Compass,
    },
    {
      id: "fonctions",
      title: "Fonctionnalités",
      summary: `${activeFeaturesCount}/10 modules actifs`,
      icon: Layers,
    },
    {
      id: "accueil",
      title: "Page d'accueil",
      summary: `${visibleBlocksCount} sections affichées`,
      icon: Home,
    },
    {
      id: "lecture",
      title: "Lecture, éco et pause",
      summary: `${preferences.defaultLanguage}${preferences.dataSaver ? " · Mode Éco" : ""}${preferences.sessionReminderMinutes > 0 ? ` · Pause ${preferences.sessionReminderMinutes} min` : ""}`,
      icon: MonitorPlay,
    },
    {
      id: "outils",
      title: "Confidentialité et données",
      summary: "Mode discret, sauvegarde et nettoyage",
      icon: Wrench,
    },
  ];

  const handleReset = () => {
    resetAll();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2000);
  };

  return (
    <div className="min-h-screen px-4 pb-10 pt-20 lg:hidden">
      <AnimatePresence mode="wait">
        {section === null ? (
          <motion.div
            key="mobile-settings-root"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.22, ease: CINEMA_EASE }}
            className="space-y-6"
          >
            {/* En-tête mobile */}
            <div>
              <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">
                Paramètres
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Personnalise tout Nocturia simplement à une main.
              </p>
            </div>

            {/* Mini carte d'aperçu en direct */}
            <LivePreviewCard preferences={preferences} compact />

            {/* 6 accès rapides tactiles 2x3 */}
            <div>
              <p className="mb-2.5 px-1 text-xs font-semibold text-muted-foreground">
                Accès rapides
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCinemaMode(!preferences.cinemaMode)}
                  className={cn(
                    "flex min-h-[66px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]",
                    preferences.cinemaMode
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.09] bg-surface text-foreground/90",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                      preferences.cinemaMode
                        ? "bg-primary text-primary-foreground"
                        : "bg-white/[0.06] text-primary",
                    )}
                  >
                    <Moon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Mode Cinéma</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {preferences.cinemaMode ? "Activé" : "Coupé"}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWarmFilter(!preferences.warmFilter)}
                  className={cn(
                    "flex min-h-[66px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]",
                    preferences.warmFilter
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.09] bg-surface text-foreground/90",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                      preferences.warmFilter
                        ? "bg-primary text-primary-foreground"
                        : "bg-white/[0.06] text-primary",
                    )}
                  >
                    <Sun className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Nuit chaude</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {preferences.warmFilter ? "Activée" : "Coupée"}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSpoilerFree(!preferences.spoilerFree)}
                  className={cn(
                    "flex min-h-[66px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]",
                    preferences.spoilerFree
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.09] bg-surface text-foreground/90",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                      preferences.spoilerFree
                        ? "bg-primary text-primary-foreground"
                        : "bg-white/[0.06] text-primary",
                    )}
                  >
                    <EyeOff className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Anti-Spoiler</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {preferences.spoilerFree ? "Protégé" : "Normal"}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPrivacyMode(!preferences.privacyMode)}
                  className={cn(
                    "flex min-h-[66px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]",
                    preferences.privacyMode
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.09] bg-surface text-foreground/90",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                      preferences.privacyMode
                        ? "bg-primary text-primary-foreground"
                        : "bg-white/[0.06] text-primary",
                    )}
                  >
                    <Shield className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Mode Discret</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {preferences.privacyMode ? "Flouté" : "Visible"}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDefaultLanguage(preferences.defaultLanguage === "VOSTFR" ? "VF" : "VOSTFR")
                  }
                  className="flex min-h-[66px] items-center gap-3 rounded-2xl border border-white/[0.09] bg-surface p-3.5 text-left text-foreground/90 transition-all active:scale-[0.98]"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.06] text-primary">
                    <Languages className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Langue</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {preferences.defaultLanguage}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setDataSaver(!preferences.dataSaver)}
                  className={cn(
                    "flex min-h-[66px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]",
                    preferences.dataSaver
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.09] bg-surface text-foreground/90",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                      preferences.dataSaver
                        ? "bg-primary text-primary-foreground"
                        : "bg-white/[0.06] text-primary",
                    )}
                  >
                    <Leaf className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Éco données</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {preferences.dataSaver ? "Actif" : "Normal"}
                    </span>
                  </span>
                </button>
              </div>
            </div>

            {/* Ambiances prêtes en 1 geste */}
            <div>
              <p className="mb-2.5 px-1 text-xs font-semibold text-muted-foreground">
                Ambiances en 1 geste
              </p>
              <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className="flex shrink-0 items-center gap-2.5 rounded-full border border-white/[0.1] bg-surface py-2 pl-2 pr-4 text-left transition-colors active:scale-95"
                  >
                    <span
                      className="grid h-8 w-8 place-items-center rounded-full border border-white/15"
                      style={{ backgroundColor: preset.surfaceHex }}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: preset.accentHex }}
                      />
                    </span>
                    <span className="whitespace-nowrap text-xs font-semibold text-foreground">
                      {preset.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Liste claire des catégories tactiles */}
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-3xl border border-white/[0.09] bg-surface">
              {menuRows.map(({ id, title, summary, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-white/[0.05]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/14 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{title}</p>
                      <p className="truncate text-xs text-muted-foreground">{summary}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key={`mobile-section-${section}`}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.22, ease: CINEMA_EASE }}
            className="space-y-5"
          >
            {/* Barre de retour mobile */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSection(null)}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.12] bg-surface px-4 text-xs font-semibold text-foreground active:scale-95"
              >
                <ArrowLeft className="h-4 w-4" />
                Paramètres
              </button>
              <h2 className="truncate font-serif text-xl font-medium text-foreground">
                {menuRows.find((r) => r.id === section)?.title}
              </h2>
            </div>

            {section === "ambiance" ? (
              <div className="space-y-5">
                <LivePreviewCard preferences={preferences} compact />

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="mb-3 text-sm font-semibold text-foreground">Couleur du site</p>
                  <div className="grid grid-cols-2 gap-2">
                    {THEMES.map((theme) => {
                      const active = preferences.theme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setTheme(theme.id)}
                          className={cn(
                            "flex min-h-[46px] items-center gap-2.5 rounded-full border px-3 py-2 text-left active:scale-95",
                            active
                              ? "border-primary bg-primary/16 text-foreground"
                              : "border-white/[0.09] bg-background/50 text-foreground/85",
                          )}
                        >
                          <span
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white"
                            style={{ backgroundColor: theme.hex }}
                          >
                            {active ? <Check className="h-3.5 w-3.5" /> : null}
                          </span>
                          <span className="truncate text-xs font-semibold">{theme.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <label className="mt-3 flex min-h-[48px] items-center justify-between rounded-full border border-white/[0.09] bg-background/50 py-1.5 pl-2.5 pr-4">
                    <span className="flex items-center gap-2.5">
                      <input
                        type="color"
                        value={preferences.customAccent}
                        onChange={(e) => setCustomAccent(e.target.value)}
                        aria-label="Couleur personnalisée"
                        className="h-8 w-8 rounded-full border-0 bg-transparent"
                      />
                      <span className="text-xs font-semibold text-foreground">Couleur libre</span>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {preferences.customAccent.toUpperCase()}
                    </span>
                  </label>
                </section>

                <section
                  aria-label="Édition Spéciale Gemini"
                  className={cn(
                    "rounded-3xl border p-4",
                    geminiUnlocked
                      ? "border-sky-400/35 bg-gradient-to-br from-[#4285F4]/12 via-[#9B72CB]/10 to-[#D96570]/10"
                      : "border-white/[0.08] bg-surface",
                  )}
                >
                  {geminiUnlocked ? (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/15 bg-black/35">
                            <GeminiLogoMark className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              Thème Spécial {GEMINI_THEME_META.label}
                            </p>
                            <p className="truncate text-[11px] text-sky-200/85">
                              Édition secrète débloquée
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTheme("gemini")}
                          aria-pressed={preferences.theme === "gemini"}
                          className={cn(
                            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold active:scale-95",
                            preferences.theme === "gemini"
                              ? "border-sky-300/70 bg-white/15 text-white"
                              : "border-white/15 bg-black/30 text-foreground",
                          )}
                        >
                          {preferences.theme === "gemini" ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-sky-300" />
                              Actif
                            </>
                          ) : (
                            "Activer"
                          )}
                        </button>
                      </div>

                      <div className="border-t border-white/[0.08] pt-1">
                        <SettingSwitchRow
                          title="Effet Glow autour du site"
                          description="Halo lumineux Gemini tout autour de l'écran."
                          checked={preferences.geminiGlow}
                          onCheckedChange={setGeminiGlow}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-muted-foreground">
                          <Lock className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            ??? — Thème &amp; Glow Secrets
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            À découvrir quelque part sur Nocturia.
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        ???
                      </span>
                    </div>
                  )}
                </section>

                {unlockedSecretModesCount > 0 ? (
                  <section
                    aria-label="Découvertes secrètes"
                    className="rounded-3xl border border-red-400/25 bg-gradient-to-br from-red-950/25 via-surface to-surface p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          Collection Secrète
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {unlockedSecretModesCount} / 9 découverts
                        </p>
                      </div>
                      {eclipseUnlocked ? (
                        <button
                          type="button"
                          onClick={() => setTheme("eclipse")}
                          aria-pressed={preferences.theme === "eclipse"}
                          className={cn(
                            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold active:scale-95",
                            preferences.theme === "eclipse"
                              ? "border-red-400/70 bg-red-500/20 text-red-50"
                              : "border-white/15 bg-black/30 text-foreground",
                          )}
                        >
                          {preferences.theme === "eclipse" ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-red-300" />
                              {ECLIPSE_THEME_META.label}
                            </>
                          ) : (
                            ECLIPSE_THEME_META.label
                          )}
                        </button>
                      ) : null}
                    </div>

                    {unlockedUniverses.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {unlockedUniverses.map((u) => {
                          const active = preferences.theme === u.id;
                          return (
                            <div
                              key={u.id}
                              className={cn(
                                "flex items-center justify-between gap-2.5 rounded-2xl border p-2.5",
                                active
                                  ? "border-amber-300/65 bg-amber-400/12"
                                  : "border-white/[0.1] bg-background/45",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => setTheme(u.id)}
                                aria-pressed={active}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span
                                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                                  style={{ background: u.swatchGradient }}
                                >
                                  {active ? (
                                    <Check className="h-3.5 w-3.5 text-zinc-950" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5 text-white" />
                                  )}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-semibold text-foreground">
                                    {u.label}
                                  </span>
                                  <span className="block truncate text-[10px] text-muted-foreground">
                                    {u.tagline}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  dispatchEasterEggTrigger(u.id, "settings-replay", true)
                                }
                                aria-label={`Rejouer la cinématique ${u.label}`}
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground"
                              >
                                <Play className="h-3 w-3 fill-current" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    {vhsUnlocked || sakuraUnlocked || mangaUnlocked ? (
                      <div className="mt-3 divide-y divide-white/[0.06] border-t border-white/[0.08] pt-1">
                        {vhsUnlocked ? (
                          <SettingSwitchRow
                            title="Mode VHS 1998"
                            description="Scanlines CRT & compteur rétro."
                            checked={preferences.vhsMode}
                            onCheckedChange={setVhsMode}
                          />
                        ) : null}
                        {sakuraUnlocked ? (
                          <SettingSwitchRow
                            title="Pétales Sakura"
                            description="Pluie de fleurs de cerisier."
                            checked={preferences.sakuraPetals}
                            onCheckedChange={setSakuraPetals}
                          />
                        ) : null}
                        {mangaUnlocked ? (
                          <SettingSwitchRow
                            title="Mode Manga Papier"
                            description="Noir & blanc contrasté avec trame."
                            checked={preferences.mangaMode}
                            onCheckedChange={setMangaMode}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </section>
                ) : null}

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="mb-3 text-sm font-semibold text-foreground">Teinte du fond</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {SURFACE_MOODS.map((mood) => {
                      const active = preferences.surfaceMood === mood.id;
                      return (
                        <button
                          key={mood.id}
                          type="button"
                          onClick={() => setSurfaceMood(mood.id)}
                          className={cn(
                            "flex min-h-[54px] items-center gap-2.5 rounded-2xl border p-3 text-left active:scale-95",
                            active
                              ? "border-primary bg-primary/16"
                              : "border-white/[0.09] bg-background/50",
                          )}
                        >
                          <span
                            className="h-7 w-7 shrink-0 rounded-full border border-white/15"
                            style={{ backgroundColor: mood.bg }}
                          />
                          <span className="truncate text-xs font-semibold text-foreground">
                            {mood.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 divide-y divide-white/[0.06]">
                    <SettingSwitchRow
                      title="Filtre nuit chaude"
                      description="Adoucit la lumière bleue le soir."
                      checked={preferences.warmFilter}
                      onCheckedChange={setWarmFilter}
                    />
                    <SettingSwitchRow
                      title="Neige d'hiver"
                      description="Légers flocons en arrière-plan."
                      checked={preferences.winterSnow}
                      onCheckedChange={setWinterSnow}
                    />
                  </div>
                </section>
              </div>
            ) : null}

            {section === "affichage" ? (
              <div className="space-y-5 rounded-3xl border border-white/[0.09] bg-surface p-4">
                <SegmentedChoice<TitleFormat>
                  label="Langue des titres"
                  value={preferences.titleFormat}
                  onChange={setTitleFormat}
                  options={[
                    { value: "english", label: "International" },
                    { value: "romaji", label: "Romaji" },
                    { value: "native", label: "Japonais" },
                  ]}
                />
                <SegmentedChoice<FontStyle>
                  label="Style des titres"
                  value={preferences.fontStyle}
                  onChange={setFontStyle}
                  options={[
                    { value: "editorial", label: "Éditorial" },
                    { value: "moderne", label: "Moderne" },
                    { value: "douce", label: "Doux" },
                  ]}
                />
                <SegmentedChoice<TextScale>
                  label="Taille du texte"
                  value={preferences.textScale}
                  onChange={setTextScale}
                  options={[
                    { value: "compact", label: "Petit" },
                    { value: "normal", label: "Normal" },
                    { value: "large", label: "Grand" },
                  ]}
                />
                <SegmentedChoice<GlassBlur>
                  label="Flou des menus"
                  value={preferences.glassBlur}
                  onChange={setGlassBlur}
                  options={[
                    { value: "light", label: "Léger" },
                    { value: "normal", label: "Normal" },
                    { value: "intense", label: "Fort" },
                  ]}
                />
                <SegmentedChoice
                  label="Arrondi des cartes"
                  value={preferences.cornerRadius}
                  onChange={setCornerRadius}
                  options={[
                    { value: "square", label: "Carré" },
                    { value: "rounded", label: "Arrondi" },
                    { value: "very-rounded", label: "Très rond" },
                  ]}
                />
                <SegmentedChoice<GridDensity>
                  label="Taille des affiches"
                  value={preferences.gridDensity}
                  onChange={setGridDensity}
                  options={[
                    { value: "compact", label: "Compact" },
                    { value: "normal", label: "Normal" },
                    { value: "large", label: "Large" },
                  ]}
                />

                <div className="divide-y divide-white/[0.06]">
                  <SettingSwitchRow
                    title="Bouton + rapide sur les affiches"
                    description="Ajoute un animé à ta liste en 1 toucher."
                    checked={preferences.quickListButton}
                    onCheckedChange={setQuickListButton}
                  />
                  <SettingSwitchRow
                    title="Notes sur les affiches"
                    description="Affiche la note moyenne sous chaque animé."
                    checked={preferences.showCardScores}
                    onCheckedChange={setShowCardScores}
                  />
                  <SettingSwitchRow
                    title="Contraste élevé"
                    description="Textes plus lisibles en plein jour."
                    checked={preferences.highContrast}
                    onCheckedChange={setHighContrast}
                  />
                  <SettingSwitchRow
                    title="Réduire les animations"
                    description="Navigation plus directe et plus fluide."
                    checked={preferences.reducedMotion}
                    onCheckedChange={setReducedMotion}
                  />
                  <SettingSwitchRow
                    title="Effet d'aperçu sur les cartes"
                    description="Ajoute une légère animation tactile et visuelle."
                    checked={preferences.hoverPreview}
                    onCheckedChange={setHoverPreview}
                  />
                  <SettingSwitchRow
                    title="Grain cinéma"
                    description="Texture cinéma subtile sur l'écran."
                    checked={preferences.filmGrain}
                    onCheckedChange={setFilmGrain}
                  />
                  <SettingSwitchRow
                    title="Ouverture cinéma au lancement"
                    description="Animation d'arrivée à l'ouverture du site."
                    checked={preferences.introAnimation}
                    onCheckedChange={setIntroAnimation}
                  />
                  <SettingSwitchRow
                    title="Barre de progression de lecture"
                    description="Fine ligne en haut de l'écran pendant le défilement."
                    checked={preferences.scrollProgressBar}
                    onCheckedChange={setScrollProgressBar}
                  />
                  <SettingSwitchRow
                    title="Bouton retour en haut"
                    description="Remonte en haut de la page en un toucher."
                    checked={preferences.showBackToTop}
                    onCheckedChange={setShowBackToTop}
                  />
                  <SettingSwitchRow
                    title="Récemment consultés"
                    description="Affiche tes dernières fiches visitées."
                    checked={preferences.showRecentlyViewed}
                    onCheckedChange={setShowRecentlyViewed}
                  />
                  <SettingSwitchRow
                    title="Confettis & célébrations"
                    description="Effets festifs lors de tes victoires aux jeux."
                    checked={preferences.confettiEnabled}
                    onCheckedChange={setConfettiEnabled}
                  />
                </div>

                <button
                  type="button"
                  onClick={triggerCinemaIntroReplay}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] text-xs font-semibold text-foreground active:scale-95"
                >
                  <Film className="h-4 w-4 text-primary" />
                  Rejouer l'intro cinéma
                </button>
              </div>
            ) : null}

            {section === "navigation" ? (
              <div className="space-y-5 rounded-3xl border border-white/[0.09] bg-surface p-4">
                <SegmentedChoice<NavbarStyle>
                  label="Style de la barre"
                  value={preferences.navbarStyle}
                  onChange={setNavbarStyle}
                  options={[
                    { value: "pleine", label: "Pleine largeur" },
                    { value: "flottante", label: "Flottante" },
                  ]}
                />
                <NavbarCustomizer compact />
              </div>
            ) : null}

            {section === "fonctions" ? (
              <div className="space-y-4">
                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="mb-1 text-sm font-semibold text-foreground">
                    Ambiance et découvertes
                  </p>
                  <div className="divide-y divide-white/[0.06]">
                    <SettingSwitchRow
                      title="Musique de fond calme"
                      description="Lecteur audio d'ambiance discret en bas de l'écran."
                      checked={preferences.showAmbientMusic}
                      onCheckedChange={setShowAmbientMusic}
                    />
                    <SettingSwitchRow
                      title="Suggestions de l'assistant"
                      description="Carte de recommandation discrète en bas de page."
                      checked={preferences.showAiCompanion}
                      onCheckedChange={setShowAiCompanion}
                    />
                    <SettingSwitchRow
                      title="Citations en bas de page"
                      description="Citation d'animé dans le pied de page."
                      checked={preferences.showFooterQuotes}
                      onCheckedChange={setShowFooterQuotes}
                    />
                    <SettingSwitchRow
                      title="Bandeau d'informations"
                      description="Annonces temporaires en bas de l'écran."
                      checked={preferences.showInfoBanner}
                      onCheckedChange={setShowInfoBanner}
                    />
                    <SettingSwitchRow
                      title="Raccourcis Atelier dans la recherche"
                      description="Outils rapides (Scène, Musiques, Roue…) dans la recherche."
                      checked={preferences.showAtelierShortcuts}
                      onCheckedChange={setShowAtelierShortcuts}
                    />
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="mb-1 text-sm font-semibold text-foreground">
                    Lecteur vidéo et outils avancés
                  </p>
                  <div className="divide-y divide-white/[0.06]">
                    <SettingSwitchRow
                      title="Barre d'outils du lecteur"
                      description="Boutons Éclairage, Lumières, Focus, Sommeil et Studio."
                      checked={preferences.playerToolbarVisible}
                      onCheckedChange={setPlayerToolbarVisible}
                    />
                    <SettingSwitchRow
                      title="Chronomètre de séance"
                      description="Durée de la séance en cours au-dessus du lecteur."
                      checked={preferences.showPlayerSessionTimer}
                      onCheckedChange={setShowPlayerSessionTimer}
                    />
                    <SettingSwitchRow
                      title="Onglet Musiques & Infos"
                      description="Génériques, thèmes et infos avancées sur chaque fiche."
                      checked={preferences.showAnimeIntel}
                      onCheckedChange={setShowAnimeIntel}
                    />
                    <SettingSwitchRow
                      title="Comparateur 1 contre 1"
                      description="Épingle et compare deux animés côte à côte."
                      checked={preferences.enableComparator}
                      onCheckedChange={setEnableComparator}
                    />
                    <SettingSwitchRow
                      title="Objectif de séance"
                      description="Suivi du nombre d'épisodes regardés sur ta séance."
                      checked={preferences.enableSessionGoal}
                      onCheckedChange={setEnableSessionGoal}
                    />
                  </div>
                </section>
              </div>
            ) : null}

            {section === "accueil" ? (
              <div className="space-y-2.5">
                <p className="px-1 text-xs text-muted-foreground">
                  Choisis les sections affichées et ajuste leur ordre sur la page d'accueil.
                </p>
                {preferences.homeBlocks.map((block, index) => (
                  <div
                    key={block.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-2xl border bg-surface px-3.5 py-3",
                      block.visible ? "border-white/[0.09]" : "border-white/[0.05] opacity-55",
                    )}
                  >
                    <span className="min-w-0 truncate text-sm font-semibold text-foreground">
                      {HOME_BLOCK_LABELS[block.id]}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveHomeBlock(block.id, "up")}
                        disabled={index === 0}
                        aria-label={`Monter ${HOME_BLOCK_LABELS[block.id]}`}
                        className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveHomeBlock(block.id, "down")}
                        disabled={index === preferences.homeBlocks.length - 1}
                        aria-label={`Descendre ${HOME_BLOCK_LABELS[block.id]}`}
                        className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <Switch
                        checked={block.visible}
                        onCheckedChange={() => toggleHomeBlock(block.id)}
                        aria-label={`${block.visible ? "Masquer" : "Afficher"} ${HOME_BLOCK_LABELS[block.id]}`}
                        className="ml-1"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {section === "lecture" ? (
              <div className="space-y-5 rounded-3xl border border-white/[0.09] bg-surface p-4">
                <SegmentedChoice<DefaultLanguage>
                  label="Langue par défaut"
                  value={preferences.defaultLanguage}
                  onChange={setDefaultLanguage}
                  options={[
                    { value: "VOSTFR", label: "VOSTFR" },
                    { value: "VF", label: "VF" },
                  ]}
                />

                <SegmentedChoice<SessionReminderMinutes>
                  label="Rappel de pause"
                  hint="Un rappel doux pour reposer tes yeux."
                  value={preferences.sessionReminderMinutes}
                  onChange={setSessionReminderMinutes}
                  options={[
                    { value: 0, label: "Off" },
                    { value: 45, label: "45m" },
                    { value: 90, label: "1h30" },
                    { value: 120, label: "2h" },
                  ]}
                />

                <SegmentedChoice<AmbientIntensity>
                  label="Intensité de l'éclairage cinéma"
                  value={preferences.ambientIntensity}
                  onChange={setAmbientIntensity}
                  options={[
                    { value: "doux", label: "Doux" },
                    { value: "normal", label: "Normal" },
                    { value: "intense", label: "Intense" },
                  ]}
                />

                <div className="divide-y divide-white/[0.06]">
                  <SettingSwitchRow
                    title="Barre d'outils du lecteur"
                    description="Boutons Éclairage, Lumières, Focus, Sommeil et Studio."
                    checked={preferences.playerToolbarVisible}
                    onCheckedChange={setPlayerToolbarVisible}
                  />
                  <SettingSwitchRow
                    title="Chronomètre de séance"
                    description="Durée de la séance en cours au-dessus du lecteur."
                    checked={preferences.showPlayerSessionTimer}
                    onCheckedChange={setShowPlayerSessionTimer}
                  />
                  <SettingSwitchRow
                    title="Éclairage cinéma autour du lecteur"
                    description="Halo lumineux ambiant autour de la vidéo."
                    checked={preferences.playerAmbientGlow}
                    onCheckedChange={setPlayerAmbientGlow}
                  />
                  <SettingSwitchRow
                    title="Mode Focus lecteur"
                    description="Masque les détails sous la vidéo."
                    checked={preferences.playerFocusMode}
                    onCheckedChange={setPlayerFocusMode}
                  />
                  <SettingSwitchRow
                    title="Lumières tamisées par défaut"
                    description="Assombrit la page autour du lecteur vidéo."
                    checked={preferences.playerLightsOff}
                    onCheckedChange={setPlayerLightsOff}
                  />
                  <SettingSwitchRow
                    title="Mode économie de données"
                    description="Coupe les trailers vidéo et économise la 4G."
                    checked={preferences.dataSaver}
                    onCheckedChange={setDataSaver}
                  />
                  <SettingSwitchRow
                    title="Mode Anti-Spoiler"
                    description="Floute les synopsis jusqu'au toucher."
                    checked={preferences.spoilerFree}
                    onCheckedChange={setSpoilerFree}
                  />
                  <SettingSwitchRow
                    title="Bandes-annonces en fond"
                    description="Joue les extraits sur les fiches d'animés."
                    checked={preferences.backgroundTrailers}
                    onCheckedChange={setBackgroundTrailers}
                  />
                  <SettingSwitchRow
                    title="Son coupé par défaut"
                    description="Les extraits démarrent sans son."
                    checked={preferences.mutedByDefault}
                    onCheckedChange={setMutedByDefault}
                  />
                </div>
              </div>
            ) : null}

            {section === "outils" ? (
              <div className="space-y-4">
                <section className="rounded-3xl border border-white/[0.09] bg-surface px-4 py-2">
                  <SettingSwitchRow
                    title="Mode Discret"
                    description="Floute ton historique et tes animés en cours."
                    checked={preferences.privacyMode}
                    onCheckedChange={setPrivacyMode}
                  />
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="text-sm font-semibold text-foreground">
                    Sauvegarder mes préférences
                  </p>
                  <p className="mt-1 mb-4 text-xs text-muted-foreground">
                    Copie ou importe tes réglages pour les retrouver sur un autre appareil.
                  </p>
                  <BackupControls />
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="text-sm font-semibold text-foreground">Données sur ce téléphone</p>
                  <p className="mt-1 mb-4 text-xs text-muted-foreground">
                    Efface tes recherches récentes ou tes notes locales.
                  </p>
                  <LocalDataControls />
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-4">
                  <p className="text-sm font-semibold text-foreground">Tout remettre par défaut</p>
                  <p className="mt-1 mb-4 text-xs text-muted-foreground">
                    Restaure le thème violet et les réglages d'origine.
                  </p>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] text-xs font-semibold text-foreground active:scale-95"
                  >
                    {resetDone ? (
                      <Check className="h-4 w-4 text-primary" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    {resetDone ? "Réglages réinitialisés" : "Réinitialiser tout"}
                  </button>
                </section>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
