import { useEffect, useState } from "react";
import {
  Clock,
  Eye,
  Gauge,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Subtitles,
  Tv,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { useTV } from "@/lib/tv-context";
import { THEMES, useThemePreferences, type DefaultLanguage, type TitleFormat } from "@/lib/theme";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import {
  DEFAULT_TV_SETTINGS,
  type TVNightDimmer,
  type TVOverscanPadding,
  type TVPanelExpandMode,
  type TVScreensaverTimeoutMin,
  type TVSubtitleSize,
  type TVSubtitleStyle,
  type TVUiScale,
} from "@/lib/tv-utils";
import { cn } from "@/lib/utils";

type TVSettingsCategory = "display" | "comfort" | "playback" | "theme";

const CATEGORIES: { id: TVSettingsCategory; label: string; desc: string; icon: LucideIcon }[] = [
  {
    id: "display",
    label: "Écran & Interface TV",
    desc: "Overscan, taille 10-Foot, ouverture des cartes",
    icon: Monitor,
  },
  {
    id: "comfort",
    label: "Performance & Confort",
    desc: "Mode Performance, sons, horloge, mode nuit, veille",
    icon: Gauge,
  },
  {
    id: "playback",
    label: "Lecture & Sous-titres",
    desc: "VOSTFR/VF, taille et style des sous-titres",
    icon: Subtitles,
  },
  {
    id: "theme",
    label: "Thème & Identité",
    desc: "Couleur d'accent et format des titres",
    icon: Palette,
  },
];

export function TVSettingsView() {
  const {
    settings,
    device,
    updateSettings,
    disableTVMode,
    setScreensaverActive,
    playSound,
    setContextHints,
  } = useTV();
  const { preferences, setTheme, setDefaultLanguage, setTitleFormat, setDiscordRichPresence } =
    useThemePreferences();
  const [category, setCategory] = useState<TVSettingsCategory>("display");

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Modifier" },
      { key: "▲ ▼ ◄ ►", label: "Naviguer" },
      { key: "Retour", label: "Sidebar" },
      { key: "Ctrl+Shift+T", label: "Basculer Mode TV" },
    ]);
  }, [setContextHints]);

  return (
    <div className="space-y-8 px-10 pt-8 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            Configuration Grand Écran
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-foreground xl:text-5xl">
            Paramètres Mode TV
          </h1>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            Appareil détecté : {device.detectedTvPlatform ?? "PC / Grand écran"}
          </p>
        </div>

        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="tv-settings-exit-mode"
          onClick={() => {
            playSound("back");
            disableTVMode();
          }}
          className="tv-focusable inline-flex h-13 items-center gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-6 text-base font-semibold text-rose-100"
        >
          <LogOut className="h-5 w-5" />
          Quitter le Mode TV
        </button>
      </header>

      {/* 2-Column TV Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[310px_minmax(0,1fr)]">
        {/* Left Navigation Column */}
        <nav
          data-tv-section="tv-settings-nav"
          aria-label="Catégories des paramètres TV"
          className="space-y-2.5"
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-tv-focusable="true"
                data-tv-id={`tv-settings-cat-${cat.id}`}
                onClick={() => {
                  playSound("select");
                  setCategory(cat.id);
                }}
                className={cn(
                  "tv-focusable flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/18 text-foreground"
                    : "border-white/[0.08] bg-surface/85 text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-xl",
                    active ? "bg-primary text-primary-foreground" : "bg-white/[0.05] text-primary",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-foreground">{cat.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{cat.desc}</p>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-settings-reset"
            onClick={() => {
              playSound("back");
              updateSettings({ ...DEFAULT_TV_SETTINGS, tvMode: true });
            }}
            className="tv-focusable mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-4 py-3.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-4 w-4" />
            Réinitialiser les réglages TV
          </button>
        </nav>

        {/* Right Controls Panel */}
        <section
          data-tv-section={`tv-settings-panel-${category}`}
          className="space-y-6 rounded-[2rem] border border-white/[0.1] bg-surface/90 p-8"
        >
          {category === "display" ? (
            <>
              <div>
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Marges de sécurité TV (Overscan)
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Évite que les bords de votre téléviseur rognent l&apos;interface.
                </p>
                <div className="mt-4 grid grid-cols-4 gap-3">
                  {([0, 16, 32, 48] as TVOverscanPadding[]).map((px) => (
                    <button
                      key={px}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-overscan-${px}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ overscanPadding: px });
                      }}
                      className={cn(
                        "tv-focusable h-13 rounded-2xl border font-mono text-sm font-semibold",
                        settings.overscanPadding === px
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {px === 0 ? "0 px (Plein)" : `${px} px`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Taille de l&apos;interface (Lisibilité à 3m)
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {(
                    [
                      ["standard", "Standard (100%)"],
                      ["large", "Grande (106%)"],
                      ["xlarge", "Très grande (112%)"],
                    ] as [TVUiScale, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-scale-${val}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ uiScale: val });
                      }}
                      className={cn(
                        "tv-focusable h-13 rounded-2xl border text-sm font-semibold",
                        settings.uiScale === val
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Ouverture des cartes Push-Expand
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choisissez si la carte d&apos;animé se déploie automatiquement quand vous
                  maintenez le focus ou uniquement en appuyant sur OK.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {(
                    [
                      ["focus-delay", "Automatique sur focus (recommandé)"],
                      ["manual", "Manuel sur appui OK"],
                    ] as [TVPanelExpandMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-expand-mode-${mode}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ panelExpandMode: mode });
                      }}
                      className={cn(
                        "tv-focusable h-13 rounded-2xl border px-4 text-sm font-semibold",
                        settings.panelExpandMode === mode
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {settings.panelExpandMode === "focus-delay" ? (
                  <div className="mt-4 flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">Délai d&apos;ouverture :</span>
                    {([350, 600, 900] as const).map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id={`tv-set-expand-delay-${ms}`}
                        onClick={() => {
                          playSound("select");
                          updateSettings({ panelExpandDelayMs: ms });
                        }}
                        className={cn(
                          "tv-focusable h-11 rounded-xl border px-4 font-mono text-xs font-semibold",
                          settings.panelExpandDelayMs === ms
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/[0.1] bg-background/70 text-foreground",
                        )}
                      >
                        {ms} ms
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {category === "comfort" ? (
            <>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-id="tv-set-perf"
                  onClick={() => {
                    playSound("select");
                    updateSettings({ performanceMode: !settings.performanceMode });
                  }}
                  className={cn(
                    "tv-focusable flex items-center justify-between gap-4 rounded-2xl border p-5 text-left",
                    settings.performanceMode
                      ? "border-primary bg-primary/18"
                      : "border-white/[0.1] bg-background/60",
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <Gauge className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-base font-semibold text-foreground">Mode Performance TV</p>
                      <p className="text-xs text-muted-foreground">
                        Désactive les flous lourds pour box TV / anciennes TV
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-primary">
                    {settings.performanceMode ? "ACTIF" : "INACTIF"}
                  </span>
                </button>

                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-id="tv-set-sounds"
                  onClick={() => {
                    updateSettings({ soundEffects: !settings.soundEffects });
                  }}
                  className={cn(
                    "tv-focusable flex items-center justify-between gap-4 rounded-2xl border p-5 text-left",
                    settings.soundEffects
                      ? "border-primary bg-primary/18"
                      : "border-white/[0.1] bg-background/60",
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <Volume2 className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-base font-semibold text-foreground">
                        Sons de navigation TV
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Retour sonore subtil façon console / Smart TV
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-primary">
                    {settings.soundEffects ? "ACTIF" : "MUET"}
                  </span>
                </button>

                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-id="tv-set-clock"
                  onClick={() => {
                    playSound("select");
                    updateSettings({ showClock: !settings.showClock });
                  }}
                  className={cn(
                    "tv-focusable flex items-center justify-between gap-4 rounded-2xl border p-5 text-left",
                    settings.showClock
                      ? "border-primary bg-primary/18"
                      : "border-white/[0.1] bg-background/60",
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <Clock className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-base font-semibold text-foreground">Horloge discrète</p>
                      <p className="text-xs text-muted-foreground">
                        Affiche l&apos;heure en haut à droite
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-primary">
                    {settings.showClock ? "VISIBLE" : "MASQUÉE"}
                  </span>
                </button>

                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-id="tv-set-launch-screensaver"
                  onClick={() => {
                    playSound("select");
                    setScreensaverActive(true);
                  }}
                  className="tv-focusable flex items-center justify-between gap-4 rounded-2xl border border-white/[0.1] bg-background/60 p-5 text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <Sparkles className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-base font-semibold text-foreground">
                        Tester l&apos;écran de veille
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Diaporama cinématique des animés du moment
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-primary">LANCER →</span>
                </button>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <div className="flex items-center gap-2">
                  <Moon className="h-5 w-5 text-primary" />
                  <h2 className="font-serif text-xl font-medium text-foreground">
                    Mode Nuit / Atténuation salon sombre
                  </h2>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-3">
                  {([0, 15, 30, 45] as TVNightDimmer[]).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-dimmer-${pct}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ nightDimmer: pct });
                      }}
                      className={cn(
                        "tv-focusable h-12 rounded-2xl border font-mono text-sm font-semibold",
                        settings.nightDimmer === pct
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {pct === 0 ? "Désactivé" : `-${pct}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <div className="flex items-center gap-2">
                  <Eye className="h-5 w-5 text-primary" />
                  <h2 className="font-serif text-xl font-medium text-foreground">
                    Délai avant écran de veille ambiant
                  </h2>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-3">
                  {([0, 2, 5, 10] as TVScreensaverTimeoutMin[]).map((min) => (
                    <button
                      key={min}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-ss-min-${min}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ screensaverTimeoutMin: min });
                      }}
                      className={cn(
                        "tv-focusable h-12 rounded-2xl border font-mono text-sm font-semibold",
                        settings.screensaverTimeoutMin === min
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {min === 0 ? "Désactivé" : `${min} min`}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {category === "playback" ? (
            <>
              <div>
                <div className="flex items-center gap-2">
                  <Languages className="h-5 w-5 text-primary" />
                  <h2 className="font-serif text-2xl font-medium text-foreground">
                    Langue par défaut
                  </h2>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {(["VOSTFR", "VF"] as DefaultLanguage[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-lang-${lang}`}
                      onClick={() => {
                        playSound("select");
                        setDefaultLanguage(lang);
                      }}
                      className={cn(
                        "tv-focusable h-13 rounded-2xl border font-mono text-base font-semibold",
                        preferences.defaultLanguage === lang
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {lang === "VOSTFR"
                        ? "VOSTFR (Japonais sous-titré)"
                        : "VF (Version Française)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Taille des sous-titres TV
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {(
                    [
                      ["normal", "Normal"],
                      ["large", "Grand"],
                      ["xlarge", "Très grand"],
                    ] as [TVSubtitleSize, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-sub-size-${val}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ subtitleSize: val });
                      }}
                      className={cn(
                        "tv-focusable h-12 rounded-2xl border text-sm font-semibold",
                        settings.subtitleSize === val
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Style des sous-titres
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {(
                    [
                      ["classic", "Classique blanc"],
                      ["cinema", "Cinéma ombré"],
                      ["high-contrast", "Haut contraste"],
                    ] as [TVSubtitleStyle, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-sub-style-${val}`}
                      onClick={() => {
                        playSound("select");
                        updateSettings({ subtitleStyle: val });
                      }}
                      className={cn(
                        "tv-focusable h-12 rounded-2xl border text-sm font-semibold",
                        settings.subtitleStyle === val
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-id="tv-set-discord-presence"
                  onClick={() => {
                    playSound("select");
                    setDiscordRichPresence(!preferences.discordRichPresence);
                  }}
                  className={cn(
                    "tv-focusable flex w-full items-center justify-between gap-4 rounded-2xl border p-5 text-left",
                    preferences.discordRichPresence
                      ? "border-[#5865f2]/60 bg-[#5865f2]/18"
                      : "border-white/[0.1] bg-background/60",
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <DiscordIcon className="h-5 w-5 text-[#9aa5ff]" />
                    <div>
                      <p className="text-base font-semibold text-foreground">
                        Discord Rich Presence
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Affiche l&apos;animé en cours sur ton profil Discord connecté
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-primary">
                    {preferences.discordRichPresence ? "ACTIF" : "DÉSACTIVÉ"}
                  </span>
                </button>
              </div>
            </>
          ) : null}

          {category === "theme" ? (
            <>
              <div>
                <div className="flex items-center gap-2">
                  <Tv className="h-5 w-5 text-primary" />
                  <h2 className="font-serif text-2xl font-medium text-foreground">
                    Palette d&apos;accent Nocturia
                  </h2>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-3">
                  {THEMES.map((t) => {
                    const active = preferences.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id={`tv-set-theme-${t.id}`}
                        onClick={() => {
                          playSound("select");
                          setTheme(t.id);
                        }}
                        className={cn(
                          "tv-focusable flex h-14 items-center gap-3 rounded-2xl border px-4 text-sm font-semibold",
                          active
                            ? "border-primary bg-primary/20 text-foreground"
                            : "border-white/[0.1] bg-background/70 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-full"
                          style={{ backgroundColor: t.hex }}
                        />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-6">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Format des titres d&apos;animés
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {(
                    [
                      ["romaji", "Romaji"],
                      ["english", "Anglais"],
                      ["native", "Japonais (Natif)"],
                    ] as [TitleFormat, string][]
                  ).map(([fmt, label]) => (
                    <button
                      key={fmt}
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id={`tv-set-titlefmt-${fmt}`}
                      onClick={() => {
                        playSound("select");
                        setTitleFormat(fmt);
                      }}
                      className={cn(
                        "tv-focusable h-12 rounded-2xl border text-sm font-semibold",
                        preferences.titleFormat === fmt
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/70 text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
