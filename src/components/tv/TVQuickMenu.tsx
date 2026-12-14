import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Clock,
  Cpu,
  Expand,
  LogOut,
  Moon,
  Monitor,
  Settings,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useTV } from "@/lib/tv-context";
import type { TVNightDimmer, TVOverscanPadding, TVUiScale } from "@/lib/tv-utils";
import { cn } from "@/lib/utils";

const OVERSCAN_OPTIONS: TVOverscanPadding[] = [0, 16, 32, 48];
const SCALE_OPTIONS: { value: TVUiScale; label: string }[] = [
  { value: "standard", label: "Standard" },
  { value: "large", label: "Grand" },
  { value: "xlarge", label: "Très grand" },
];
const DIMMER_OPTIONS: TVNightDimmer[] = [0, 15, 30, 45];

export function TVQuickMenu() {
  const {
    quickMenuOpen,
    setQuickMenuOpen,
    settings,
    updateSettings,
    setScreensaverActive,
    disableTVMode,
    pushFocusTrap,
    popFocusTrap,
    playSound,
  } = useTV();
  const navigate = useNavigate();
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!quickMenuOpen) return;
    pushFocusTrap("tv-quick-menu");
    const timer = window.setTimeout(() => {
      firstRef.current?.focus({ preventScroll: true });
    }, 30);
    return () => {
      window.clearTimeout(timer);
      popFocusTrap("tv-quick-menu");
    };
  }, [popFocusTrap, pushFocusTrap, quickMenuOpen]);

  if (!quickMenuOpen) return null;

  return (
    <div
      data-tv-trap="tv-quick-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Menu rapide TV"
      className="fixed inset-0 z-[80] flex justify-end bg-black/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) setQuickMenuOpen(false);
      }}
    >
      <div
        className={cn(
          "flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-white/[0.12] p-7 shadow-2xl",
          settings.performanceMode ? "bg-[#0e0e15]" : "bg-[#0d0d14]/96 backdrop-blur-2xl",
        )}
      >
        <div>
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
            <div>
              <p className="font-mono text-xs text-primary">Contrôle rapide</p>
              <h2 className="mt-1 font-serif text-3xl font-medium text-foreground">Menu TV</h2>
            </div>
            <button
              ref={firstRef}
              type="button"
              data-tv-focusable="true"
              data-tv-autofocus="true"
              onClick={() => {
                playSound("back");
                setQuickMenuOpen(false);
              }}
              aria-label="Fermer le menu rapide"
              className="tv-focusable grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.14] bg-white/[0.06] text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-6 space-y-5">
            {/* Performance Mode */}
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                playSound("select");
                updateSettings({ performanceMode: !settings.performanceMode });
              }}
              aria-pressed={settings.performanceMode}
              className={cn(
                "tv-focusable flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-colors",
                settings.performanceMode
                  ? "border-primary/60 bg-primary/18 text-foreground"
                  : "border-white/[0.1] bg-white/[0.03] text-foreground",
              )}
            >
              <span className="flex items-center gap-3.5">
                <Cpu className="h-5 w-5 text-primary" />
                <span>
                  <span className="block text-base font-semibold">Mode Performance TV</span>
                  <span className="block text-xs text-muted-foreground">
                    Réduit les flous et animations pour téléviseurs modestes
                  </span>
                </span>
              </span>
              <span className="font-mono text-xs font-semibold text-primary">
                {settings.performanceMode ? "ACTIF" : "OFF"}
              </span>
            </button>

            {/* Sound Effects */}
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                updateSettings({ soundEffects: !settings.soundEffects });
              }}
              aria-pressed={settings.soundEffects}
              className={cn(
                "tv-focusable flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-colors",
                settings.soundEffects
                  ? "border-primary/60 bg-primary/18 text-foreground"
                  : "border-white/[0.1] bg-white/[0.03] text-foreground",
              )}
            >
              <span className="flex items-center gap-3.5">
                {settings.soundEffects ? (
                  <Volume2 className="h-5 w-5 text-primary" />
                ) : (
                  <VolumeX className="h-5 w-5 text-muted-foreground" />
                )}
                <span>
                  <span className="block text-base font-semibold">Sons de navigation</span>
                  <span className="block text-xs text-muted-foreground">
                    Retour sonore discret au déplacement et à la validation
                  </span>
                </span>
              </span>
              <span className="font-mono text-xs font-semibold text-primary">
                {settings.soundEffects ? "ON" : "OFF"}
              </span>
            </button>

            {/* Clock */}
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                playSound("select");
                updateSettings({ showClock: !settings.showClock });
              }}
              aria-pressed={settings.showClock}
              className={cn(
                "tv-focusable flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-colors",
                settings.showClock
                  ? "border-primary/60 bg-primary/18 text-foreground"
                  : "border-white/[0.1] bg-white/[0.03] text-foreground",
              )}
            >
              <span className="flex items-center gap-3.5">
                <Clock className="h-5 w-5 text-primary" />
                <span>
                  <span className="block text-base font-semibold">Horloge en haut à droite</span>
                  <span className="block text-xs text-muted-foreground">
                    Affichage discret de l'heure actuelle
                  </span>
                </span>
              </span>
              <span className="font-mono text-xs font-semibold text-primary">
                {settings.showClock ? "ON" : "OFF"}
              </span>
            </button>

            {/* Night Dimmer */}
            <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
                <Moon className="h-4 w-4 text-primary" />
                <span>Mode Nuit / Luminosité</span>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {DIMMER_OPTIONS.map((pct) => {
                  const active = settings.nightDimmer === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        updateSettings({ nightDimmer: pct });
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border font-mono text-xs font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-muted-foreground",
                      )}
                    >
                      {pct === 0 ? "Normal" : `-${pct}%`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Overscan Safe Area */}
            <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
                <Expand className="h-4 w-4 text-primary" />
                <span>Marge TV (Overscan)</span>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {OVERSCAN_OPTIONS.map((px) => {
                  const active = settings.overscanPadding === px;
                  return (
                    <button
                      key={px}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        updateSettings({ overscanPadding: px });
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border font-mono text-xs font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-muted-foreground",
                      )}
                    >
                      {px}px
                    </button>
                  );
                })}
              </div>
            </div>

            {/* UI Scale */}
            <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
                <Type className="h-4 w-4 text-primary" />
                <span>Taille de l'interface</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {SCALE_OPTIONS.map((opt) => {
                  const active = settings.uiScale === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        updateSettings({ uiScale: opt.value });
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border text-xs font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-muted-foreground",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-2.5 border-t border-white/[0.08] pt-5">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              playSound("select");
              setQuickMenuOpen(false);
              setScreensaverActive(true);
            }}
            className="tv-focusable flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-white/[0.12] bg-white/[0.05] text-sm font-semibold text-foreground"
          >
            <Sparkles className="h-4 w-4 text-primary" />
            <span>Lancer l'écran de veille</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              playSound("select");
              setQuickMenuOpen(false);
              void navigate({ to: "/parametres" });
            }}
            className="tv-focusable flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-white/[0.12] bg-white/[0.05] text-sm font-semibold text-foreground"
          >
            <Settings className="h-4 w-4 text-primary" />
            <span>Tous les paramètres TV</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              playSound("back");
              disableTVMode();
            }}
            className="tv-focusable flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-rose-400/35 bg-rose-500/15 text-sm font-semibold text-rose-100"
          >
            <LogOut className="h-4 w-4" />
            <span>Quitter le Mode TV (retour PC)</span>
          </button>

          <p className="pt-1 text-center font-mono text-[11px] text-muted-foreground">
            <Monitor className="mr-1 inline h-3 w-3" />
            Raccourci PC : Ctrl + Shift + T
          </p>
        </div>
      </div>
    </div>
  );
}
