import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Compass,
  Cpu,
  Film,
  GripVertical,
  Home,
  Keyboard,
  Layers,
  LayoutGrid,
  Lock,
  MonitorPlay,
  Palette,
  Play,
  RotateCcw,
  Search,
  Shield,
  Shuffle,
  Sliders,
  Sparkles,
  Tv,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { CinemaReveal, triggerCinemaIntroReplay } from "@/components/nocturia/CinemaMotion";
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
import { pickSurpriseAnime } from "@/lib/surprise";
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
  type AuroraIntensity,
  type AuroraSpeed,
  type DefaultLanguage,
  type FontStyle,
  type GlassBlur,
  type GridDensity,
  type HardwareAccelerationMode,
  type HomeBlockId,
  type HomeInterfaceMode,
  type NavbarStyle,
  type PlayerWidth,
  type SessionReminderMinutes,
  type TextScale,
  type TitleFormat,
} from "@/lib/theme";
import { useTV } from "@/lib/tv-context";
import {
  DEFAULT_TV_SETTINGS,
  type TVOverscanPadding,
  type TVPanelExpandMode,
  type TVSubtitleSize,
  type TVUiScale,
} from "@/lib/tv-utils";
import { cn } from "@/lib/utils";

type DesktopCategory =
  "ambiance" | "affichage" | "navigation" | "fonctions" | "accueil" | "lecture" | "tv" | "outils";

const CATEGORIES: {
  id: DesktopCategory;
  label: string;
  desc: string;
  icon: LucideIcon;
  keywords: string;
}[] = [
  {
    id: "ambiance",
    label: "Ambiance",
    desc: "Couleurs, fond, nuit chaude et thèmes",
    icon: Palette,
    keywords:
      "couleur theme violet fond aurora bulles anime degrade oled minuit ardoise cinema neige ambiance preset lumiere bleue nuit chaude filtre gemini glow aura secret",
  },
  {
    id: "affichage",
    label: "Affichage",
    desc: "Interface, titres, texte et performances",
    icon: Sliders,
    keywords:
      "interface accueil classique ancienne nouvelle vitrine moderne police texte taille flou arrondi grille densite notes survol grain intro romaji japonais titre contraste animation reduire liste rapide carrousel acceleration materielle gpu cpu performance fluidite",
  },
  {
    id: "navigation",
    label: "Barre de navigation",
    desc: "Choisir et trier tes raccourcis du haut",
    icon: Compass,
    keywords:
      "navbar barre navigation raccourcis menu liens haut ordre flottante assistant musiques atelier roue tier list dossiers scene",
  },
  {
    id: "fonctions",
    label: "Fonctionnalités",
    desc: "Activer ou masquer chaque module du site",
    icon: Layers,
    keywords:
      "fonctionnalites modules musique ambiance fond assistant compagnon citations pied page lecteur outils chrono seance comparateur objectif atelier recherche bandeau info musiques infos desactiver activer",
  },
  {
    id: "accueil",
    label: "Page d'accueil",
    desc: "Interface classique/vitrine et ordre des sections",
    icon: Home,
    keywords:
      "accueil interface classique ancienne nouvelle vitrine moderne blocs sections ordre vedette reprendre tendances saison populaires",
  },
  {
    id: "lecture",
    label: "Lecture & Confort",
    desc: "VOSTFR/VF, lecteur, éco et anti-spoiler",
    icon: MonitorPlay,
    keywords:
      "lecture langue vostfr vf bande annonce trailer son spoiler pause minuteur largeur cinema lumieres tamiser eco donnees batterie outils barre lecteur chrono",
  },
  {
    id: "tv",
    label: "Mode TV",
    desc: "Interface salon 10-Foot, télécommande & overscan",
    icon: Tv,
    keywords:
      "tv television smart tv telecommande 10-foot overscan salon clavier fleches dpad veille performance grand ecran",
  },
  {
    id: "outils",
    label: "Outils & Données",
    desc: "Performances, discret, raccourcis, sauvegarde",
    icon: Wrench,
    keywords:
      "raccourcis clavier export import json sauvegarde reinitialiser reset discret confidentialite historique recherches notes avis nettoyer acceleration materielle gpu cpu performance",
  },
];

export function DesktopSettings() {
  const {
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
    setIntroAnimation,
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
    effectiveHardwareAcceleration,
    hardwareAccelerationReason,
    toggleHomeBlock,
    moveHomeBlock,
    reorderHomeBlock,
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
  const [category, setCategory] = useState<DesktopCategory>("ambiance");
  const [query, setQuery] = useState("");
  const [draggedBlock, setDraggedBlock] = useState<HomeBlockId | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    canUseTvMode,
    isTVMode,
    device: tvDevice,
    settings: tvSettings,
    enableTVMode,
    disableTVMode,
    toggleTVMode,
    updateSettings: updateTvSettings,
  } = useTV();

  const availableCategories = useMemo(
    () => (canUseTvMode ? CATEGORIES : CATEGORIES.filter((c) => c.id !== "tv")),
    [canUseTvMode],
  );

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableCategories;
    return availableCategories.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.desc.toLowerCase().includes(q) ||
        c.keywords.includes(q),
    );
  }, [availableCategories, query]);

  const activeCategory: DesktopCategory = filteredCategories.some((c) => c.id === category)
    ? category
    : (filteredCategories[0]?.id ?? "ambiance");

  const handleReset = () => {
    resetAll();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2200);
  };

  const handleSurprise = async () => {
    const media = await pickSurpriseAnime(queryClient);
    if (media) {
      void navigate({
        to: "/anime/$id",
        params: { id: String(media.id) },
        search: { season: undefined, episode: undefined },
      });
    }
  };

  return (
    <div className="hidden pb-20 pt-28 lg:block">
      <div className="mx-auto max-w-[1440px] px-10">
        {/* En-tête simple et accueillant */}
        <CinemaReveal immediate className="mb-10 flex items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-primary uppercase">
              Personnalisation Nocturia
            </p>
            <h1 className="mt-2 font-serif text-5xl font-medium tracking-tight text-foreground">
              Paramètres
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Adapte tout le site à ton goût : couleurs, langue des titres, lecteur cinéma, confort
              visuel et confidentialité. Chaque réglage s'enregistre instantanément.
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-sm font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08]"
          >
            Retour à l'accueil
          </Link>
        </CinemaReveal>

        {/* Studio 3 colonnes PC : Navigation gauche | Réglages centre | Aperçu direct droite */}
        <div className="grid grid-cols-[250px_minmax(0,1fr)_330px] items-start gap-8">
          {/* Colonne 1 : Sidebar catégories + recherche */}
          <aside className="sticky top-24 space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Chercher un réglage…"
                aria-label="Chercher un réglage"
                className="h-11 w-full rounded-full border border-white/[0.1] bg-surface pl-10 pr-4 text-sm text-foreground outline-hidden transition-colors placeholder:text-muted-foreground/75 focus:border-primary/50"
              />
            </div>

            <nav aria-label="Catégories de paramètres" className="space-y-1.5">
              {filteredCategories.map((item) => {
                const Icon = item.icon;
                const active = activeCategory === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-all duration-150",
                      active
                        ? "bg-primary/18 text-foreground ring-1 ring-primary/35"
                        : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-full",
                        active ? "bg-primary text-primary-foreground" : "bg-white/[0.06]",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{item.label}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {item.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={handleReset}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 text-xs font-semibold text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
              >
                {resetDone ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                {resetDone ? "Tout est réinitialisé" : "Réinitialiser par défaut"}
              </button>
            </div>
          </aside>

          {/* Colonne 2 : Panneau principal simple et lisible */}
          <div className="space-y-6">
            {activeCategory === "ambiance" ? (
              <>
                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">
                    Ambiances prêtes en 1 clic
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Change toute l'atmosphère de Nocturia instantanément.
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.id)}
                        className="group flex items-center gap-3.5 rounded-2xl border border-white/[0.09] bg-background/55 p-4 text-left transition-all hover:border-primary/45 hover:bg-white/[0.04]"
                      >
                        <span
                          className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15"
                          style={{ backgroundColor: preset.surfaceHex }}
                        >
                          <span
                            className="h-4 w-4 rounded-full"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-foreground">
                            {preset.name}
                          </span>
                          <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {preset.description}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">Couleur principale</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Utilisée pour les boutons, les sélections actives et les barres de progression.
                  </p>

                  <div className="mt-5 grid grid-cols-4 gap-2.5">
                    {THEMES.map((theme) => {
                      const active = preferences.theme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setTheme(theme.id)}
                          aria-pressed={active}
                          className={cn(
                            "flex items-center gap-2.5 rounded-full border px-3 py-2 text-left transition-all",
                            active
                              ? "border-primary bg-primary/14 text-foreground"
                              : "border-white/[0.09] bg-background/50 text-foreground/85 hover:border-white/25",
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

                  <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-full border border-white/[0.09] bg-background/50 py-2 pl-2.5 pr-4 transition-colors hover:border-white/25">
                    <span className="flex items-center gap-3">
                      <input
                        type="color"
                        value={preferences.customAccent}
                        onChange={(e) => setCustomAccent(e.target.value)}
                        aria-label="Choisir une couleur personnalisée"
                        className="h-8 w-8 cursor-pointer overflow-hidden rounded-full border-0 bg-transparent"
                      />
                      <span className="text-sm font-semibold text-foreground">
                        Couleur libre sur mesure
                      </span>
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-3 py-1 font-mono text-xs",
                        preferences.theme === "custom"
                          ? "bg-primary text-primary-foreground"
                          : "bg-white/[0.06] text-muted-foreground",
                      )}
                    >
                      {preferences.customAccent.toUpperCase()}
                    </span>
                  </label>
                </section>

                <section
                  aria-label="Édition Spéciale Gemini"
                  className={cn(
                    "rounded-3xl border p-7 transition-colors",
                    geminiUnlocked
                      ? "border-sky-400/35 bg-gradient-to-br from-[#4285F4]/12 via-[#9B72CB]/10 to-[#D96570]/10"
                      : "border-white/[0.08] bg-surface/80",
                  )}
                >
                  {geminiUnlocked ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/15 bg-black/35">
                            <GeminiLogoMark className="h-5 w-5" />
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <h2 className="text-lg font-semibold text-foreground">
                                Thème Spécial {GEMINI_THEME_META.label}
                              </h2>
                              <span className="rounded-full border border-sky-400/35 bg-sky-400/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-sky-200 uppercase">
                                Débloqué
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-muted-foreground">
                              Couleurs signature Gemini et aura lumineuse tout autour du site.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setTheme("gemini")}
                          aria-pressed={preferences.theme === "gemini"}
                          className={cn(
                            "inline-flex h-10 shrink-0 items-center gap-2.5 rounded-full border px-4 text-xs font-semibold transition-all",
                            preferences.theme === "gemini"
                              ? "border-sky-300/70 bg-white/15 text-white shadow-[0_10px_24px_-12px_rgba(138,180,248,0.65)]"
                              : "border-white/15 bg-black/30 text-foreground hover:border-sky-300/45 hover:bg-white/10",
                          )}
                        >
                          <span
                            className="h-4 w-4 rounded-full ring-1 ring-white/30"
                            style={{
                              background:
                                "linear-gradient(135deg, #4285F4 0%, #9B72CB 50%, #D96570 100%)",
                            }}
                          />
                          <span>
                            {preferences.theme === "gemini"
                              ? "Thème Gemini actif"
                              : "Activer le thème Gemini"}
                          </span>
                          {preferences.theme === "gemini" ? (
                            <Check className="h-3.5 w-3.5 text-sky-300" />
                          ) : null}
                        </button>
                      </div>

                      <div className="mt-5 border-t border-white/[0.08] pt-2">
                        <SettingSwitchRow
                          title="Effet Glow autour du site"
                          description="Diffuse un halo lumineux aux couleurs Gemini tout autour de l'écran sur l'ensemble du site."
                          checked={preferences.geminiGlow}
                          onCheckedChange={setGeminiGlow}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/[0.1] bg-white/[0.04] text-muted-foreground">
                          <Lock className="h-4 w-4" />
                        </span>
                        <div>
                          <h2 className="text-base font-semibold text-foreground">
                            ??? — Thème &amp; Effet Glow Secrets
                          </h2>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Un thème spécial et une aura lumineuse autour du site attendent d'être
                            découverts quelque part sur Nocturia.
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-muted-foreground">
                        ???
                      </span>
                    </div>
                  )}
                </section>

                {unlockedSecretModesCount > 0 ? (
                  <section
                    aria-label="Découvertes secrètes"
                    className="rounded-3xl border border-red-400/25 bg-gradient-to-br from-red-950/25 via-surface to-surface p-7"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-semibold text-foreground">
                            Collection Secrète
                          </h2>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {unlockedSecretModesCount} / 9 découverts
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Univers Ultra Mythiques, thèmes et effets visuels cachés que tu as
                          débloqués en explorant Nocturia.
                        </p>
                      </div>
                      {eclipseUnlocked ? (
                        <button
                          type="button"
                          onClick={() => setTheme("eclipse")}
                          aria-pressed={preferences.theme === "eclipse"}
                          className={cn(
                            "inline-flex h-10 shrink-0 items-center gap-2.5 rounded-full border px-4 text-xs font-semibold transition-all",
                            preferences.theme === "eclipse"
                              ? "border-red-400/70 bg-red-500/20 text-red-50 shadow-[0_10px_24px_-12px_rgba(220,38,38,0.65)]"
                              : "border-white/15 bg-black/30 text-foreground hover:border-red-400/45 hover:bg-white/10",
                          )}
                        >
                          <span
                            className="h-4 w-4 rounded-full ring-1 ring-red-300/40"
                            style={{
                              background:
                                "linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #f97316 100%)",
                            }}
                          />
                          <span>
                            {preferences.theme === "eclipse"
                              ? `Thème ${ECLIPSE_THEME_META.label} actif`
                              : `Activer ${ECLIPSE_THEME_META.label}`}
                          </span>
                          {preferences.theme === "eclipse" ? (
                            <Check className="h-3.5 w-3.5 text-red-300" />
                          ) : null}
                        </button>
                      ) : null}
                    </div>

                    {unlockedUniverses.length > 0 ? (
                      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {unlockedUniverses.map((u) => {
                          const active = preferences.theme === u.id;
                          return (
                            <div
                              key={u.id}
                              className={cn(
                                "flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all",
                                active
                                  ? "border-amber-300/65 bg-amber-400/12"
                                  : "border-white/[0.1] bg-background/45 hover:border-amber-300/35",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => setTheme(u.id)}
                                aria-pressed={active}
                                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                              >
                                <span
                                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-white/30"
                                  style={{ background: u.swatchGradient }}
                                >
                                  {active ? (
                                    <Check className="h-4 w-4 text-zinc-950" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5 text-white drop-shadow" />
                                  )}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-semibold text-foreground">
                                    {u.label}
                                  </span>
                                  <span className="block truncate text-[11px] text-muted-foreground">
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
                                title="Rejouer la cinématique"
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground transition-colors hover:border-amber-300/45 hover:text-amber-200"
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    {vhsUnlocked || sakuraUnlocked || mangaUnlocked ? (
                      <div className="mt-5 divide-y divide-white/[0.06] border-t border-white/[0.08] pt-2">
                        {vhsUnlocked ? (
                          <SettingSwitchRow
                            title="Mode VHS / CRT 1998"
                            description="Scanlines rétro, tracking discret et compteur PLAY ▶ SP façon anime 90s."
                            checked={preferences.vhsMode}
                            onCheckedChange={setVhsMode}
                          />
                        ) : null}
                        {sakuraUnlocked ? (
                          <SettingSwitchRow
                            title="Pluie de pétales Sakura"
                            description="Fait dériver doucement des pétales de cerisier roses à travers l'écran."
                            checked={preferences.sakuraPetals}
                            onCheckedChange={setSakuraPetals}
                          />
                        ) : null}
                        {mangaUnlocked ? (
                          <SettingSwitchRow
                            title="Mode Manga Papier (Encre & Trame)"
                            description="Passe l'interface en noir et blanc contrasté avec trame papier subtile."
                            checked={preferences.mangaMode}
                            onCheckedChange={setMangaMode}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </section>
                ) : null}

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">Fond et atmosphère</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Choisis la teinte des arrière-plans et les effets visuels d'ambiance.
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {SURFACE_MOODS.map((mood) => {
                      const active = preferences.surfaceMood === mood.id;
                      return (
                        <button
                          key={mood.id}
                          type="button"
                          onClick={() => setSurfaceMood(mood.id)}
                          aria-pressed={active}
                          className={cn(
                            "flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all",
                            active
                              ? "border-primary bg-primary/14"
                              : "border-white/[0.09] bg-background/50 hover:border-white/25",
                          )}
                        >
                          <span
                            className="h-9 w-9 shrink-0 rounded-full border border-white/15"
                            style={{ backgroundColor: mood.bg }}
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-foreground">
                              {mood.label}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {mood.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 divide-y divide-white/[0.06]">
                    <SettingSwitchRow
                      title="Fond animé Aurora (synchronisé au thème)"
                      description="Diffuse des bulles d'aurore floutées en arrière-plan adaptées automatiquement à ta couleur active."
                      checked={preferences.auroraBackground}
                      onCheckedChange={setAuroraBackground}
                    />
                    {preferences.auroraBackground ? (
                      <div className="space-y-4 py-4">
                        <SegmentedChoice<AuroraIntensity>
                          label="Intensité du fond Aurora"
                          hint="Ajuste la présence lumineuse des bulles derrière le contenu."
                          value={preferences.auroraIntensity}
                          onChange={setAuroraIntensity}
                          options={[
                            { value: "subtil", label: "Subtil" },
                            { value: "equilibre", label: "Équilibré" },
                            { value: "intense", label: "Intense" },
                          ]}
                        />
                        <SegmentedChoice<AuroraSpeed>
                          label="Vitesse d'animation"
                          value={preferences.auroraSpeed}
                          onChange={setAuroraSpeed}
                          options={[
                            { value: "lent", label: "Lent" },
                            { value: "normal", label: "Normal" },
                            { value: "rapide", label: "Fluide +" },
                          ]}
                        />
                        <SettingSwitchRow
                          title="Halo interactif au curseur"
                          description="Une bulle lumineuse supplémentaire suit doucement le mouvement de la souris."
                          checked={preferences.auroraInteractive}
                          onCheckedChange={setAuroraInteractive}
                        />
                      </div>
                    ) : null}
                    <SettingSwitchRow
                      title="Mode Cinéma (soirée)"
                      description="Assombrit le site et coupe les animations pour reposer les yeux la nuit."
                      checked={preferences.cinemaMode}
                      onCheckedChange={setCinemaMode}
                    />
                    <SettingSwitchRow
                      title="Filtre lumière bleue (nuit chaude)"
                      description="Applique un voile ambré ultra doux sur tout l'écran pour les séances nocturnes."
                      checked={preferences.warmFilter}
                      onCheckedChange={setWarmFilter}
                    />
                    <SettingSwitchRow
                      title="Neige d'hiver"
                      description="Ajoute une légère chute de flocons douce en arrière-plan sur tout le site."
                      checked={preferences.winterSnow}
                      onCheckedChange={setWinterSnow}
                    />
                  </div>
                </section>
              </>
            ) : null}

            {activeCategory === "affichage" ? (
              <>
                <section className="space-y-6 rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      Titres, écriture et navigation
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Choisis comment s'affichent les noms d'animés, la barre du haut et le texte.
                    </p>
                  </div>

                  <SegmentedChoice<HomeInterfaceMode>
                    label="Interface de la page d'accueil"
                    hint="L'interface classique reste active par défaut. Tu peux activer la nouvelle interface Vitrine à tout moment."
                    value={preferences.homeInterface}
                    onChange={setHomeInterface}
                    options={[
                      { value: "classique", label: "Classique (par défaut)" },
                      { value: "vitrine", label: "Nouvelle interface" },
                    ]}
                  />

                  <SegmentedChoice<TitleFormat>
                    label="Langue des titres d'animés"
                    hint="Ex. Frieren / Sousou no Frieren / 葬送のフリーレン — appliqué partout instantanément."
                    value={preferences.titleFormat}
                    onChange={setTitleFormat}
                    options={[
                      { value: "english", label: "International" },
                      { value: "romaji", label: "Romaji" },
                      { value: "native", label: "Japonais" },
                    ]}
                  />

                  <SegmentedChoice<NavbarStyle>
                    label="Style de la barre de navigation"
                    hint="Pleine largeur classique ou barre flottante arrondie façon studio."
                    value={preferences.navbarStyle}
                    onChange={setNavbarStyle}
                    options={[
                      { value: "pleine", label: "Pleine largeur" },
                      { value: "flottante", label: "Barre flottante" },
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
                      { value: "compact", label: "Plus petit" },
                      { value: "normal", label: "Standard" },
                      { value: "large", label: "Plus grand" },
                    ]}
                  />
                </section>

                <section className="space-y-6 rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      Flou, formes, cartes et accessibilité
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Ajuste le rendu des menus, des affiches et du confort de lecture.
                    </p>
                  </div>

                  <SegmentedChoice<GlassBlur>
                    label="Flou des menus"
                    value={preferences.glassBlur}
                    onChange={setGlassBlur}
                    options={[
                      { value: "light", label: "Léger" },
                      { value: "normal", label: "Normal" },
                      { value: "intense", label: "Intense" },
                    ]}
                  />

                  <SegmentedChoice
                    label="Arrondi des cartes"
                    value={preferences.cornerRadius}
                    onChange={setCornerRadius}
                    options={[
                      { value: "square", label: "Carré" },
                      { value: "rounded", label: "Arrondi" },
                      { value: "very-rounded", label: "Très arrondi" },
                    ]}
                  />

                  <SegmentedChoice<GridDensity>
                    label="Nombre d'animés par ligne"
                    value={preferences.gridDensity}
                    onChange={setGridDensity}
                    options={[
                      { value: "compact", label: "Beaucoup" },
                      { value: "normal", label: "Équilibré" },
                      { value: "large", label: "Grandes affiches" },
                    ]}
                  />

                  <div className="divide-y divide-white/[0.06] pt-2">
                    <SettingSwitchRow
                      title="Bouton + rapide sur les affiches"
                      description="Ajoute ou retire un animé de Ma Liste en 1 clic directement depuis son affiche."
                      checked={preferences.quickListButton}
                      onCheckedChange={setQuickListButton}
                    />
                    <SettingSwitchRow
                      title="Afficher les notes sur les affiches"
                      description="Montre ou masque la note moyenne directement sous chaque animé."
                      checked={preferences.showCardScores}
                      onCheckedChange={setShowCardScores}
                    />
                    <SettingSwitchRow
                      title="Défilement automatique du bandeau vedette"
                      description="Change automatiquement l'animé mis en avant sur l'accueil toutes les 9 secondes."
                      checked={preferences.heroAutoRotate}
                      onCheckedChange={setHeroAutoRotate}
                    />
                    <SettingSwitchRow
                      title="Animation au survol des cartes"
                      description="Affiche le bouton lecture et le léger zoom quand la souris passe sur une affiche."
                      checked={preferences.hoverPreview}
                      onCheckedChange={setHoverPreview}
                    />
                    <SettingSwitchRow
                      title="Contraste élevé"
                      description="Renforce la lisibilité des textes secondaires et des bordures sur tout le site."
                      checked={preferences.highContrast}
                      onCheckedChange={setHighContrast}
                    />
                    <SettingSwitchRow
                      title="Réduire les animations"
                      description="Rend les transitions quasi instantanées pour une navigation plus calme."
                      checked={preferences.reducedMotion}
                      onCheckedChange={setReducedMotion}
                    />
                    <SettingSwitchRow
                      title="Grain cinéma pellicule"
                      description="Ajoute une texture cinéma ultra discrète sur l'écran."
                      checked={preferences.filmGrain}
                      onCheckedChange={setFilmGrain}
                    />
                    <SettingSwitchRow
                      title="Animation d'ouverture au lancement"
                      description="Joue la courte ouverture cinéma lors de l'arrivée sur Nocturia."
                      checked={preferences.introAnimation}
                      onCheckedChange={setIntroAnimation}
                    />
                    <SettingSwitchRow
                      title="Barre de progression en haut d'écran"
                      description="Affiche une fine ligne violette indiquant ton avancée dans la page."
                      checked={preferences.scrollProgressBar}
                      onCheckedChange={setScrollProgressBar}
                    />
                    <SettingSwitchRow
                      title="Bouton retour en haut"
                      description="Affiche le bouton flottant discret pour remonter en un clic."
                      checked={preferences.showBackToTop}
                      onCheckedChange={setShowBackToTop}
                    />
                    <SettingSwitchRow
                      title="Section Récemment consultés"
                      description="Affiche tes dernières fiches visitées sur l'accueil et dans la recherche."
                      checked={preferences.showRecentlyViewed}
                      onCheckedChange={setShowRecentlyViewed}
                    />
                    <SettingSwitchRow
                      title="Confettis & célébrations"
                      description="Lance des confettis lors de tes victoires aux mini-jeux et au bingo."
                      checked={preferences.confettiEnabled}
                      onCheckedChange={setConfettiEnabled}
                    />
                  </div>
                </section>

                <section className="space-y-4 rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/16 text-primary">
                        <Cpu className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="text-lg font-semibold text-foreground">
                          Performances &amp; Accélération matérielle
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Active le rendu GPU pour les effets fluides, ou passe en mode Éco CPU pour
                          maximiser la réactivité sur PC ancien.
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/[0.1] bg-background/60 px-3 py-1 font-mono text-[11px] text-foreground/85">
                      {effectiveHardwareAcceleration === "gpu" ? "GPU actif" : "Mode Éco CPU"}
                    </span>
                  </div>
                  <SegmentedChoice<HardwareAccelerationMode>
                    label="Mode d'accélération matérielle"
                    value={preferences.hardwareAcceleration}
                    onChange={setHardwareAcceleration}
                    options={[
                      {
                        value: "auto",
                        label: "Automatique",
                        hint: "Adapte au matériel détecté",
                      },
                      {
                        value: "enabled",
                        label: "Activée (GPU)",
                        hint: "Effets de verre et animations GPU",
                      },
                      {
                        value: "disabled",
                        label: "Désactivée (Éco CPU)",
                        hint: "Coupe flous lourds et effets continus",
                      },
                    ]}
                  />
                  <p className="text-xs text-muted-foreground">{hardwareAccelerationReason}</p>
                </section>
              </>
            ) : null}

            {activeCategory === "navigation" ? (
              <>
                <section className="space-y-6 rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      Personnaliser la barre de navigation
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Choisis exactement quels raccourcis apparaissent en haut de Nocturia et dans
                      quel ordre.
                    </p>
                  </div>

                  <SegmentedChoice<NavbarStyle>
                    label="Style de la barre"
                    hint="Pleine largeur classique ou barre flottante arrondie."
                    value={preferences.navbarStyle}
                    onChange={setNavbarStyle}
                    options={[
                      { value: "pleine", label: "Pleine largeur" },
                      { value: "flottante", label: "Barre flottante" },
                    ]}
                  />

                  <NavbarCustomizer />
                </section>
              </>
            ) : null}

            {activeCategory === "fonctions" ? (
              <>
                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">Ambiance et découvertes</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Active ou coupe à tout moment les modules ajoutés sur le site.
                  </p>
                  <div className="mt-4 divide-y divide-white/[0.06]">
                    <SettingSwitchRow
                      title="Musique de fond calme"
                      description="Affiche le lecteur de musique d'ambiance discret en bas de l'écran."
                      checked={preferences.showAmbientMusic}
                      onCheckedChange={setShowAmbientMusic}
                    />
                    <SettingSwitchRow
                      title="Suggestions de l'assistant"
                      description="Affiche la petite carte de recommandation discrète en bas de page."
                      checked={preferences.showAiCompanion}
                      onCheckedChange={setShowAiCompanion}
                    />
                    <SettingSwitchRow
                      title="Citations d'animés en bas de page"
                      description="Affiche une citation aléatoire dans le pied de page du site."
                      checked={preferences.showFooterQuotes}
                      onCheckedChange={setShowFooterQuotes}
                    />
                    <SettingSwitchRow
                      title="Bandeau d'informations"
                      description="Affiche les annonces temporaires en bas de l'écran lorsqu'il y en a."
                      checked={preferences.showInfoBanner}
                      onCheckedChange={setShowInfoBanner}
                    />
                    <SettingSwitchRow
                      title="Raccourcis de l'Atelier dans la recherche"
                      description="Propose un accès direct aux outils (Scène, Musiques, Roue, Tier List) dans la recherche."
                      checked={preferences.showAtelierShortcuts}
                      onCheckedChange={setShowAtelierShortcuts}
                    />
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">
                    Lecteur vidéo et outils avancés
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Contrôle les outils affichés sur le lecteur vidéo et les fiches d'animés.
                  </p>
                  <div className="mt-4 divide-y divide-white/[0.06]">
                    <SettingSwitchRow
                      title="Barre d'outils du lecteur vidéo"
                      description="Affiche les boutons Éclairage, Lumières, Focus, Sommeil, Marquer vu et Studio."
                      checked={preferences.playerToolbarVisible}
                      onCheckedChange={setPlayerToolbarVisible}
                    />
                    <SettingSwitchRow
                      title="Chronomètre de séance du lecteur"
                      description="Affiche le temps passé sur l'épisode en cours (Séance 00:00)."
                      checked={preferences.showPlayerSessionTimer}
                      onCheckedChange={setShowPlayerSessionTimer}
                    />
                    <SettingSwitchRow
                      title="Onglet Musiques & Infos sur les fiches"
                      description="Affiche les génériques, thèmes musicaux et statistiques avancées sur chaque animé."
                      checked={preferences.showAnimeIntel}
                      onCheckedChange={setShowAnimeIntel}
                    />
                    <SettingSwitchRow
                      title="Comparateur d'animés 1 contre 1"
                      description="Permet d'épingler et comparer deux animés côte à côte (Shift + D)."
                      checked={preferences.enableComparator}
                      onCheckedChange={setEnableComparator}
                    />
                    <SettingSwitchRow
                      title="Objectif de séance"
                      description="Permet de suivre ton objectif d'épisodes pour la séance en cours (Shift + T)."
                      checked={preferences.enableSessionGoal}
                      onCheckedChange={setEnableSessionGoal}
                    />
                  </div>
                </section>
              </>
            ) : null}

            {activeCategory === "accueil" ? (
              <div className="space-y-6">
                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      Style de l&apos;interface d&apos;accueil
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Choisis entre l&apos;interface classique d&apos;origine (active par défaut) et
                      la nouvelle interface Vitrine.
                    </p>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setHomeInterface("classique")}
                      aria-pressed={preferences.homeInterface === "classique"}
                      className={cn(
                        "flex flex-col items-start rounded-2xl border p-4 text-left transition-colors",
                        preferences.homeInterface === "classique"
                          ? "border-primary/60 bg-primary/12 text-foreground"
                          : "border-white/[0.09] bg-background/55 text-foreground/85 hover:border-white/20",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          Interface Classique
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                          Par défaut
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        Rangées d&apos;affiches horizontales, Cahier de la semaine éditorial et
                        navigation directe.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setHomeInterface("vitrine")}
                      aria-pressed={preferences.homeInterface === "vitrine"}
                      className={cn(
                        "flex flex-col items-start rounded-2xl border p-4 text-left transition-colors",
                        preferences.homeInterface === "vitrine"
                          ? "border-primary/60 bg-primary/12 text-foreground"
                          : "border-white/[0.09] bg-background/55 text-foreground/85 hover:border-white/20",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          Nouvelle interface Vitrine
                        </span>
                        {preferences.homeInterface === "vitrine" ? (
                          <Check className="h-4 w-4 text-primary" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        Rangées focus au survol, bento de saison, coverflow 3D, aperçu IA et radar
                        en verre liquide.
                      </p>
                    </button>
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">
                        Organiser la page d'accueil
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Active, masque ou change l'ordre des sections. Tu peux aussi glisser-déposer
                        les lignes.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {preferences.homeBlocks.filter((b) => b.visible).length} /{" "}
                      {preferences.homeBlocks.length} actifs
                    </span>
                  </div>

                  <div className="mt-6 space-y-2.5">
                    {preferences.homeBlocks.map((block, index) => (
                      <div
                        key={block.id}
                        draggable
                        onDragStart={() => setDraggedBlock(block.id)}
                        onDragEnd={() => setDraggedBlock(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggedBlock && draggedBlock !== block.id) {
                            reorderHomeBlock(draggedBlock, block.id);
                          }
                          setDraggedBlock(null);
                        }}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-2xl border bg-background/55 px-4 py-3 transition-all",
                          block.visible ? "border-white/[0.09]" : "border-white/[0.05] opacity-55",
                          draggedBlock === block.id && "border-primary",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" />
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/14 font-mono text-xs text-primary tabular-nums">
                            {index + 1}
                          </span>
                          <span className="truncate text-sm font-semibold text-foreground">
                            {HOME_BLOCK_LABELS[block.id]}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveHomeBlock(block.id, "up")}
                            disabled={index === 0}
                            aria-label={`Monter ${HOME_BLOCK_LABELS[block.id]}`}
                            className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-foreground transition-colors hover:bg-white/[0.1] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveHomeBlock(block.id, "down")}
                            disabled={index === preferences.homeBlocks.length - 1}
                            aria-label={`Descendre ${HOME_BLOCK_LABELS[block.id]}`}
                            className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-foreground transition-colors hover:bg-white/[0.1] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <Switch
                            checked={block.visible}
                            onCheckedChange={() => toggleHomeBlock(block.id)}
                            aria-label={`${block.visible ? "Masquer" : "Afficher"} ${HOME_BLOCK_LABELS[block.id]}`}
                            className="ml-2"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ) : null}

            {activeCategory === "lecture" ? (
              <section className="space-y-6 rounded-3xl border border-white/[0.09] bg-surface p-7">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    Lecteur vidéo et confort de séance
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Configure ta langue, la taille du lecteur, le mode salle obscure et les rappels
                    de pause.
                  </p>
                </div>

                <SegmentedChoice<DefaultLanguage>
                  label="Langue par défaut"
                  value={preferences.defaultLanguage}
                  onChange={setDefaultLanguage}
                  options={[
                    { value: "VOSTFR", label: "VOSTFR (Sous-titré)" },
                    { value: "VF", label: "VF (Français)" },
                  ]}
                />

                <SegmentedChoice<PlayerWidth>
                  label="Largeur du lecteur vidéo"
                  hint="Standard centré ou format Cinéma plein écran large."
                  value={preferences.playerWidth}
                  onChange={setPlayerWidth}
                  options={[
                    { value: "normal", label: "Standard" },
                    { value: "cinema", label: "Cinéma large" },
                  ]}
                />

                <SegmentedChoice<SessionReminderMinutes>
                  label="Rappel de pause automatique"
                  hint="Affiche un rappel discret pour reposer tes yeux lors des longues séances."
                  value={preferences.sessionReminderMinutes}
                  onChange={setSessionReminderMinutes}
                  options={[
                    { value: 0, label: "Désactivé" },
                    { value: 45, label: "45 min" },
                    { value: 90, label: "1h30" },
                    { value: 120, label: "2 heures" },
                  ]}
                />

                <SegmentedChoice<AmbientIntensity>
                  label="Intensité de l'éclairage cinéma"
                  hint="Halo lumineux ambiant autour du lecteur vidéo (Ambilight)."
                  value={preferences.ambientIntensity}
                  onChange={setAmbientIntensity}
                  options={[
                    { value: "doux", label: "Doux" },
                    { value: "normal", label: "Équilibré" },
                    { value: "intense", label: "Intense" },
                  ]}
                />

                <div className="divide-y divide-white/[0.06]">
                  <SettingSwitchRow
                    title="Barre d'outils du lecteur vidéo"
                    description="Affiche les boutons Éclairage, Lumières, Focus, Sommeil, Marquer vu et Studio."
                    checked={preferences.playerToolbarVisible}
                    onCheckedChange={setPlayerToolbarVisible}
                  />
                  <SettingSwitchRow
                    title="Chronomètre de séance"
                    description="Affiche la durée de la séance en cours juste au-dessus du lecteur."
                    checked={preferences.showPlayerSessionTimer}
                    onCheckedChange={setShowPlayerSessionTimer}
                  />
                  <SettingSwitchRow
                    title="Éclairage cinéma autour du lecteur"
                    description="Diffuse un halo cinématographique doux autour de la vidéo pendant la lecture."
                    checked={preferences.playerAmbientGlow}
                    onCheckedChange={setPlayerAmbientGlow}
                  />
                  <SettingSwitchRow
                    title="Mode Focus lecteur par défaut"
                    description="Masque le panneau d'informations sous la vidéo pour une immersion totale."
                    checked={preferences.playerFocusMode}
                    onCheckedChange={setPlayerFocusMode}
                  />
                  <SettingSwitchRow
                    title="Tamiser les lumières par défaut"
                    description="Assombrit automatiquement tout ce qui entoure le lecteur dès qu'un épisode se lance."
                    checked={preferences.playerLightsOff}
                    onCheckedChange={setPlayerLightsOff}
                  />
                  <SettingSwitchRow
                    title="Mode Anti-Spoiler"
                    description="Floute automatiquement les synopsis sur les fiches d'animés tant que tu ne cliques pas pour les lire."
                    checked={preferences.spoilerFree}
                    onCheckedChange={setSpoilerFree}
                  />
                  <SettingSwitchRow
                    title="Mode économie de données & batterie"
                    description="Désactive les bandes-annonces vidéo en fond, la neige et les effets lourds pour un site ultra léger."
                    checked={preferences.dataSaver}
                    onCheckedChange={setDataSaver}
                  />
                  <SettingSwitchRow
                    title="Bandes-annonces en arrière-plan"
                    description="Lance automatiquement un aperçu vidéo sur le bandeau d'accueil et les fiches."
                    checked={preferences.backgroundTrailers}
                    onCheckedChange={setBackgroundTrailers}
                  />
                  <SettingSwitchRow
                    title="Son coupé par défaut"
                    description="Démarre les bandes-annonces en sourdine pour éviter les surprises sonores."
                    checked={preferences.mutedByDefault}
                    onCheckedChange={setMutedByDefault}
                  />
                </div>
              </section>
            ) : null}

            {activeCategory === "outils" ? (
              <>
                <section className="space-y-4 rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/16 text-primary">
                        <Cpu className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="text-lg font-semibold text-foreground">
                          Accélération matérielle
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Optimise l&apos;utilisation du processeur et de la carte graphique sur PC.
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/[0.1] bg-background/60 px-3 py-1 font-mono text-[11px] text-foreground/85">
                      {effectiveHardwareAcceleration === "gpu" ? "GPU actif" : "Mode Éco CPU"}
                    </span>
                  </div>
                  <SegmentedChoice<HardwareAccelerationMode>
                    label="Rendu graphique"
                    value={preferences.hardwareAcceleration}
                    onChange={setHardwareAcceleration}
                    options={[
                      { value: "auto", label: "Automatique", hint: "Recommandé" },
                      { value: "enabled", label: "Activée (GPU)", hint: "Fluidité maximale" },
                      { value: "disabled", label: "Désactivée", hint: "Économie CPU / batterie" },
                    ]}
                  />
                  <p className="text-xs text-muted-foreground">{hardwareAccelerationReason}</p>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/16 text-primary">
                      <Shield className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">Confidentialité</h2>
                      <p className="text-xs text-muted-foreground">
                        Garde ton historique privé si quelqu'un regarde ton écran.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <SettingSwitchRow
                      title="Mode Discret"
                      description="Floute automatiquement les affiches de ton historique et de tes animés en cours jusqu'au survol."
                      checked={preferences.privacyMode}
                      onCheckedChange={setPrivacyMode}
                    />
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/16 text-primary">
                      <Keyboard className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">Raccourcis clavier</h2>
                      <p className="text-xs text-muted-foreground">
                        Gagne du temps partout sur Nocturia depuis ton clavier.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <SettingSwitchRow
                      title="Activer les raccourcis clavier"
                      description="Active les raccourcis rapides pour la recherche, le mode cinéma, la nuit chaude et le mode discret."
                      checked={preferences.keyboardShortcuts}
                      onCheckedChange={setKeyboardShortcuts}
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    {[
                      ["⌘ / Ctrl + K", "Recherche & actions"],
                      ["Shift + R", "Animé surprise"],
                      ["Shift + A", "Catalogue"],
                      ["Shift + J", "Mini-Jeux"],
                      ["Shift + D", "Comparateur 1v1"],
                      ["Shift + C", "Mode cinéma"],
                      ["Shift + W", "Filtre nuit chaude"],
                      ["?", "Tous les raccourcis"],
                    ].map(([k, desc]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-background/50 px-3.5 py-2.5"
                      >
                        <span className="text-muted-foreground">{desc}</span>
                        <kbd className="rounded-full border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-foreground">
                          {k}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">
                    Sauvegarder ou transférer mes réglages
                  </h2>
                  <p className="mt-1 mb-5 text-sm text-muted-foreground">
                    Exporte ta personnalisation pour la retrouver en un clic sur un autre navigateur
                    ou appareil.
                  </p>
                  <BackupControls />
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7">
                  <h2 className="text-lg font-semibold text-foreground">
                    Données sur cet appareil
                  </h2>
                  <p className="mt-1 mb-5 text-sm text-muted-foreground">
                    Nettoie tes recherches récentes ou tes notes personnelles en un clic.
                  </p>
                  <LocalDataControls />
                </section>
              </>
            ) : null}

            {activeCategory === "tv" && canUseTvMode ? (
              <>
                <section className="rounded-3xl border border-primary/30 bg-surface p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/18 text-primary">
                        <Tv className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary">
                          Interface 10-Foot · {tvDevice.detectedTvPlatform ?? "PC / Grand écran"}
                        </p>
                        <h2 className="mt-1 font-serif text-2xl font-medium text-foreground">
                          Mode TV (Smart TV &amp; Télécommande)
                        </h2>
                        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
                          Transforme Nocturia en interface grand écran contrôlable intégralement aux
                          flèches directionnelles / télécommande, avec barre latérale déployable,
                          cartes Push-Expand à dégradé dynamique et lecteur vidéo TV.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleTVMode()}
                      data-testid="desktop-toggle-tv-mode"
                      className={cn(
                        "inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors",
                        isTVMode
                          ? "border border-rose-400/40 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30"
                          : "nx-gradient-btn",
                      )}
                    >
                      <Tv className="h-4 w-4" />
                      {isTVMode ? "Quitter le Mode TV" : "Activer le Mode TV"}
                    </button>
                  </div>

                  <div className="mt-5">
                    <SettingSwitchRow
                      title="Activer le Mode TV sur cet appareil"
                      description="Raccourci rapide sur PC : Ctrl + Shift + T pour entrer ou sortir à tout moment."
                      checked={tvSettings.tvMode}
                      onCheckedChange={(checked) => {
                        if (checked) enableTVMode();
                        else disableTVMode();
                      }}
                    />
                  </div>
                </section>

                <section className="rounded-3xl border border-white/[0.09] bg-surface p-7 space-y-6">
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Ergonomie &amp; Affichage Salon
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Prépare tes préférences TV avant ou pendant l&apos;utilisation sur grand
                      écran.
                    </p>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <SegmentedChoice<string>
                      label="Marge de sécurité TV (Overscan)"
                      value={String(tvSettings.overscanPadding)}
                      onChange={(v) =>
                        updateTvSettings({ overscanPadding: Number(v) as TVOverscanPadding })
                      }
                      options={[
                        { value: "0", label: "0 px" },
                        { value: "16", label: "16 px" },
                        { value: "32", label: "32 px" },
                        { value: "48", label: "48 px" },
                      ]}
                    />

                    <SegmentedChoice<TVUiScale>
                      label="Taille de l'interface 10-Foot"
                      value={tvSettings.uiScale}
                      onChange={(v) => updateTvSettings({ uiScale: v })}
                      options={[
                        { value: "standard", label: "Standard" },
                        { value: "large", label: "Grande" },
                        { value: "xlarge", label: "Très grande" },
                      ]}
                    />

                    <SegmentedChoice<TVPanelExpandMode>
                      label="Ouverture des cartes Push-Expand"
                      value={tvSettings.panelExpandMode}
                      onChange={(v) => updateTvSettings({ panelExpandMode: v })}
                      options={[
                        { value: "focus-delay", label: "Focus auto" },
                        { value: "manual", label: "Bouton OK" },
                      ]}
                    />

                    <SegmentedChoice<TVSubtitleSize>
                      label="Taille des sous-titres TV"
                      value={tvSettings.subtitleSize}
                      onChange={(v) => updateTvSettings({ subtitleSize: v })}
                      options={[
                        { value: "normal", label: "Normal" },
                        { value: "large", label: "Grand" },
                        { value: "xlarge", label: "XL" },
                      ]}
                    />
                  </div>

                  <div className="space-y-3 border-t border-white/[0.08] pt-5">
                    <SettingSwitchRow
                      title="Mode Performance TV"
                      description="Désactive les flous d'arrière-plan et animations lourdes pour les téléviseurs et box TV modestes."
                      checked={tvSettings.performanceMode}
                      onCheckedChange={(v) => updateTvSettings({ performanceMode: v })}
                    />
                    <SettingSwitchRow
                      title="Sons subtils de navigation"
                      description="Retour audio discret aux déplacements et validations à la télécommande."
                      checked={tvSettings.soundEffects}
                      onCheckedChange={(v) => updateTvSettings({ soundEffects: v })}
                    />
                    <SettingSwitchRow
                      title="Horloge discrète"
                      description="Affiche l'heure actuelle en haut à droite pendant la navigation TV."
                      checked={tvSettings.showClock}
                      onCheckedChange={(v) => updateTvSettings({ showClock: v })}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
                    <p className="text-xs text-muted-foreground">
                      Commandes clavier test PC : Flèches, Entrée (OK), Échap (Retour), M (Menu
                      rapide), Ctrl+Shift+T (Quitter).
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateTvSettings({ ...DEFAULT_TV_SETTINGS, tvMode: tvSettings.tvMode })
                      }
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Réinitialiser TV
                    </button>
                  </div>
                </section>
              </>
            ) : null}
          </div>

          {/* Colonne 3 : Aperçu en direct sticky + actions fun */}
          <aside className="sticky top-24 space-y-4">
            <LivePreviewCard preferences={preferences} />

            <div className="rounded-3xl border border-white/[0.09] bg-surface p-5">
              <p className="text-xs font-semibold text-foreground">Actions rapides</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Teste tes effets ou lance une découverte immédiate.
              </p>
              <div className="mt-4 space-y-2">
                {canUseTvMode ? (
                  <button
                    type="button"
                    onClick={() => enableTVMode()}
                    className="flex h-10 w-full items-center justify-between rounded-full border border-primary/40 bg-primary/14 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-primary/24"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Tv className="h-3.5 w-3.5 text-primary" />
                      Lancer le Mode TV
                    </span>
                    <span className="font-mono text-[10px] text-primary">Ctrl+Shift+T</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={triggerCinemaIntroReplay}
                  className="flex h-10 w-full items-center justify-between rounded-full border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/14"
                >
                  <span className="inline-flex items-center gap-2">
                    <Film className="h-3.5 w-3.5 text-primary" />
                    Rejouer l'intro cinéma
                  </span>
                  <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSurprise()}
                  className="flex h-10 w-full items-center justify-between rounded-full border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/14"
                >
                  <span className="inline-flex items-center gap-2">
                    <Shuffle className="h-3.5 w-3.5 text-primary" />
                    Lancer un animé surprise
                  </span>
                  <LayoutGrid className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
