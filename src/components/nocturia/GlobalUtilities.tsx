import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  BedDouble,
  Coffee,
  Keyboard,
  Moon,
  Plus,
  RotateCcw,
  Scale,
  Shuffle,
  Target,
  Timer,
  X,
} from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import { AnimeComparatorModal } from "./AnimeComparatorModal";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { pickSurpriseAnime } from "@/lib/surprise";
import {
  COMPARE_OPEN_EVENT,
  GEMINI_THEME_UNLOCKED_EVENT,
  SECRET_BADGE_UNLOCKED_EVENT,
  SLEEP_TIMER_EVENT,
  setGlobalSleepTimer,
  touchDailyStreak,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import { computeGoalProgress } from "@/lib/nocturia-wave2";

const SHORTCUTS = [
  { keys: ["⌘ / Ctrl", "K"], label: "Recherche rapide et commandes (/)" },
  { keys: ["Shift", "R"], label: "Lancer un animé surprise" },
  { keys: ["Shift", "A"], label: "Ouvrir le catalogue" },
  { keys: ["Shift", "V"], label: "Ouvrir la saison en cours" },
  { keys: ["Shift", "J"], label: "Ouvrir les mini-jeux" },
  { keys: ["Shift", "O"], label: "Ouvrir l'Atelier" },
  { keys: ["Shift", "L"], label: "Ouvrir Ma Liste" },
  { keys: ["Shift", "D"], label: "Comparer deux animés" },
  { keys: ["Shift", "T"], label: "Objectif de la séance" },
  { keys: ["Shift", "C"], label: "Activer / couper le mode cinéma" },
  { keys: ["Shift", "W"], label: "Activer / couper le filtre nuit chaude" },
  { keys: ["Shift", "P"], label: "Activer / couper le mode discret" },
  { keys: ["Shift", "F"], label: "Activer / couper l'anti-spoiler" },
  { keys: ["Shift", "S"], label: "Ouvrir les paramètres" },
  { keys: ["Shift", "H"], label: "Retourner à l'accueil" },
  { keys: ["?"], label: "Afficher cette aide" },
] as const;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function GlobalUtilities() {
  const { preferences, setCinemaMode, setWarmFilter, setPrivacyMode, setSpoilerFree } =
    useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const extras = useNocturiaExtras();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [showTop, setShowTop] = useState(false);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const lastShowTopRef = useRef(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [sessionGoalTarget, setSessionGoalTarget] = useState(3);
  const [sessionGoalWatched, setSessionGoalWatched] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [breakReminderOpen, setBreakReminderOpen] = useState(false);
  const [snoozeCount, setSnoozeCount] = useState(0);

  // Minuteur de sommeil global
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);
  const [sleepRemainingMs, setSleepRemainingMs] = useState<number>(0);
  const [sleepOverlayOpen, setSleepOverlayOpen] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  // Enregistre la série quotidienne de visite
  useEffect(() => {
    touchDailyStreak();
  }, []);

  // Événement ouverture du comparateur
  useEffect(() => {
    const onOpenCompare = () => {
      if (preferences.enableComparator) setCompareOpen(true);
    };
    window.addEventListener(COMPARE_OPEN_EVENT, onOpenCompare);
    return () => window.removeEventListener(COMPARE_OPEN_EVENT, onOpenCompare);
  }, [preferences.enableComparator]);

  // Événement minuteur de sommeil
  useEffect(() => {
    const onSleepEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ endsAt: number | null; minutes: number }>).detail;
      if (!detail || !detail.endsAt) {
        setSleepEndsAt(null);
        setSleepRemainingMs(0);
        setSleepOverlayOpen(false);
        showToast("Minuteur de sommeil désactivé");
        return;
      }
      setSleepEndsAt(detail.endsAt);
      setSleepRemainingMs(Math.max(0, detail.endsAt - Date.now()));
      setSleepOverlayOpen(false);
      showToast(`Minuteur de sommeil : ${detail.minutes} min`);
    };
    window.addEventListener(SLEEP_TIMER_EVENT, onSleepEvent);
    return () => window.removeEventListener(SLEEP_TIMER_EVENT, onSleepEvent);
  }, [showToast]);

  // Notification lorsqu'un badge secret ou le thème Gemini est débloqué
  useEffect(() => {
    const onSecretUnlocked = (e: Event) => {
      const detail = (e as CustomEvent<{ title?: string }>).detail;
      const label = detail?.title || "Badge Secret";
      showToast(`✨ Badge secret débloqué : ${label} !`);
    };
    const onGeminiThemeUnlocked = () => {
      showToast("✨ Thème spécial Gemini & Effet Glow débloqués dans les Paramètres !");
    };
    window.addEventListener(SECRET_BADGE_UNLOCKED_EVENT, onSecretUnlocked);
    window.addEventListener(GEMINI_THEME_UNLOCKED_EVENT, onGeminiThemeUnlocked);
    return () => {
      window.removeEventListener(SECRET_BADGE_UNLOCKED_EVENT, onSecretUnlocked);
      window.removeEventListener(GEMINI_THEME_UNLOCKED_EVENT, onGeminiThemeUnlocked);
    };
  }, [showToast]);

  useEffect(() => {
    if (!sleepEndsAt) return;
    const tick = () => {
      const diff = sleepEndsAt - Date.now();
      if (diff <= 0) {
        setSleepEndsAt(null);
        setSleepRemainingMs(0);
        setSleepOverlayOpen(true);
        return;
      }
      setSleepRemainingMs(diff);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepEndsAt]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Bouton retour en haut + barre de progression de lecture (GPU scaleX, zéro re-render)
  useEffect(() => {
    let rafId: number | null = null;
    const updateScroll = () => {
      rafId = null;
      const y = window.scrollY;
      const shouldShowTop = y > 560;
      if (shouldShowTop !== lastShowTopRef.current) {
        lastShowTopRef.current = shouldShowTop;
        setShowTop(shouldShowTop);
      }
      const bar = progressBarRef.current;
      if (bar) {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = maxScroll > 40 ? Math.min(1, Math.max(0, y / maxScroll)) : 0;
        bar.style.transform = `scaleX(${ratio})`;
        bar.style.opacity = ratio > 0.01 ? "1" : "0";
      }
    };
    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };
    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [preferences.scrollProgressBar]);

  // Minuteur de pause (confort de séance)
  useEffect(() => {
    setBreakReminderOpen(false);
    const minutes = preferences.sessionReminderMinutes;
    if (!minutes || minutes <= 0) return;
    const delayMs = (snoozeCount > 0 ? 30 : minutes) * 60 * 1000;
    const timer = window.setTimeout(() => {
      setBreakReminderOpen(true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [preferences.sessionReminderMinutes, snoozeCount]);

  const openSurprise = useCallback(async () => {
    showToast("On choisit un animé au hasard…");
    const media = await pickSurpriseAnime(queryClient);
    if (!media) {
      showToast("Impossible de trouver un animé pour le moment.");
      return;
    }
    void navigate({
      to: "/anime/$id",
      params: { id: String(media.id) },
      search: { season: undefined, episode: undefined },
    });
  }, [navigate, queryClient, showToast]);

  // Raccourcis clavier globaux PC
  useEffect(() => {
    if (!preferences.keyboardShortcuts || !siteConfig.enableGlobalShortcuts) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;

      if (e.key === "Escape") {
        if (helpOpen) setHelpOpen(false);
        if (compareOpen) setCompareOpen(false);
        if (goalOpen) setGoalOpen(false);
        return;
      }

      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === "c") {
          e.preventDefault();
          const next = !preferences.cinemaMode;
          setCinemaMode(next);
          showToast(next ? "Mode cinéma activé" : "Mode cinéma désactivé");
        } else if (key === "w") {
          e.preventDefault();
          const next = !preferences.warmFilter;
          setWarmFilter(next);
          showToast(next ? "Filtre nuit chaude activé" : "Filtre nuit chaude désactivé");
        } else if (key === "p") {
          e.preventDefault();
          const next = !preferences.privacyMode;
          setPrivacyMode(next);
          showToast(next ? "Mode discret activé" : "Mode discret désactivé");
        } else if (key === "f") {
          e.preventDefault();
          const next = !preferences.spoilerFree;
          setSpoilerFree(next);
          showToast(next ? "Mode anti-spoiler activé" : "Mode anti-spoiler désactivé");
        } else if (key === "t" && preferences.enableSessionGoal) {
          e.preventDefault();
          setGoalOpen((o) => !o);
        } else if (key === "r") {
          e.preventDefault();
          void openSurprise();
        } else if (key === "s") {
          e.preventDefault();
          void navigate({ to: "/parametres" });
        } else if (key === "h") {
          e.preventDefault();
          void navigate({ to: "/" });
        } else if (key === "a") {
          e.preventDefault();
          void navigate({ to: "/catalogue" });
        } else if (key === "v") {
          e.preventDefault();
          void navigate({ to: "/saison" });
        } else if (key === "j") {
          e.preventDefault();
          void navigate({ to: "/jeux" });
        } else if (key === "o") {
          e.preventDefault();
          void navigate({ to: "/outils", search: { tab: undefined } });
        } else if (key === "l") {
          e.preventDefault();
          void navigate({ to: "/ma-liste" });
        } else if (key === "d" && preferences.enableComparator) {
          e.preventDefault();
          setCompareOpen((o) => !o);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    compareOpen,
    goalOpen,
    helpOpen,
    navigate,
    openSurprise,
    preferences.cinemaMode,
    preferences.enableComparator,
    preferences.enableSessionGoal,
    preferences.keyboardShortcuts,
    preferences.privacyMode,
    preferences.spoilerFree,
    preferences.warmFilter,
    setCinemaMode,
    setPrivacyMode,
    setSpoilerFree,
    setWarmFilter,
    showToast,
    siteConfig.enableGlobalShortcuts,
  ]);

  const goalStats = computeGoalProgress(sessionGoalWatched, sessionGoalTarget);

  return (
    <>
      {/* Fine barre de progression de lecture en haut d'écran (GPU-only) */}
      {preferences.scrollProgressBar ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 right-0 top-0 z-[96] h-[2px] bg-transparent"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-primary opacity-0 transition-opacity duration-150 will-change-transform"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      ) : null}

      {/* Filtre lumière bleue / nuit chaude subtil */}
      {preferences.warmFilter ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[95] bg-amber-500/[0.07]"
        />
      ) : null}

      {/* Pilule discrète du Comparateur 1v1 quand au moins 1 animé est épinglé */}
      <AnimatePresence>
        {preferences.enableComparator && extras.compareItems.length > 0 ? (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.22, ease: CINEMA_EASE }}
            onClick={() => setCompareOpen(true)}
            className="fixed bottom-[84px] left-4 z-40 inline-flex h-10 items-center gap-2 rounded-full border border-primary/40 bg-[#12121a]/94 px-4 text-xs font-semibold text-foreground shadow-[0_14px_32px_-12px_rgba(0,0,0,0.85)] backdrop-blur-md transition-colors hover:bg-primary/20 active:scale-95 lg:bottom-6 lg:left-6"
          >
            <Scale className="h-3.5 w-3.5 text-primary" />
            <span>Comparer ({extras.compareItems.length}/2)</span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      {/* Pilule minuteur de sommeil actif */}
      <AnimatePresence>
        {sleepEndsAt && sleepRemainingMs > 0 ? (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            onClick={() => setGlobalSleepTimer(0)}
            title="Cliquer pour annuler le minuteur de sommeil"
            className="fixed right-4 top-20 z-40 inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/35 bg-[#12121a]/92 px-3 font-mono text-[11px] font-medium text-foreground shadow-lg backdrop-blur-md hover:border-destructive/50 lg:right-6"
          >
            <Timer className="h-3.5 w-3.5 text-primary" />
            <span className="tabular-nums">{formatRemaining(sleepRemainingMs)}</span>
            <X className="h-3 w-3 text-muted-foreground" />
          </motion.button>
        ) : null}
      </AnimatePresence>

      {/* Bouton Retour en haut arrondi discret */}
      <AnimatePresence>
        {preferences.showBackToTop && showTop ? (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.92 }}
            transition={{ duration: 0.2, ease: CINEMA_EASE }}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Remonter en haut de la page"
            className="fixed bottom-[134px] right-4 z-40 grid h-10 w-10 place-items-center rounded-full border border-white/[0.14] bg-[#12121a]/92 text-foreground shadow-[0_14px_32px_-12px_rgba(0,0,0,0.85)] backdrop-blur-md transition-colors hover:border-primary/45 hover:bg-primary/20 active:scale-95 lg:bottom-[72px] lg:right-6"
          >
            <ArrowUp className="h-4 w-4" />
          </motion.button>
        ) : null}
      </AnimatePresence>

      {/* Notification discrète d'action rapide */}
      <AnimatePresence>
        {toast ? (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2, ease: CINEMA_EASE }}
            role="status"
            className="pointer-events-none fixed bottom-24 left-1/2 z-[70] -translate-x-1/2 lg:bottom-8"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#111118]/94 px-4 py-2 text-xs font-medium text-foreground shadow-[0_18px_40px_-14px_rgba(0,0,0,0.9)] backdrop-blur-md">
              {toast.includes("cinéma") ? (
                <Moon className="h-3.5 w-3.5 text-primary" />
              ) : toast.includes("Minuteur") ? (
                <Timer className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Shuffle className="h-3.5 w-3.5 text-primary" />
              )}
              <span>{toast}</span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Écran calme Fin du Minuteur de Sommeil */}
      <AnimatePresence>
        {sleepOverlayOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[92] flex items-center justify-center bg-black/92 p-6 backdrop-blur-md"
          >
            <div className="w-full max-w-sm rounded-3xl border border-white/[0.12] bg-[#12121a] p-7 text-center shadow-2xl">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/18 text-primary">
                <BedDouble className="h-6 w-6" />
              </span>
              <h2 className="mt-4 font-serif text-2xl font-medium text-foreground">Bonne nuit !</h2>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Ton minuteur de sommeil est terminé. Il est temps de reposer tes yeux jusqu'à la
                prochaine séance.
              </p>
              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setGlobalSleepTimer(15)}
                  className="h-10 flex-1 rounded-full border border-white/[0.12] bg-white/[0.05] text-xs font-semibold text-foreground hover:bg-white/[0.1]"
                >
                  + 15 min
                </button>
                <button
                  type="button"
                  onClick={() => setSleepOverlayOpen(false)}
                  className="nx-gradient-btn h-10 flex-1 rounded-full text-xs font-semibold"
                >
                  Fermer
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Rappel de pause séance */}
      <AnimatePresence>
        {breakReminderOpen ? (
          <motion.aside
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.28, ease: CINEMA_EASE }}
            aria-label="Rappel de pause"
            className="fixed bottom-24 left-4 right-4 z-[65] mx-auto max-w-sm rounded-3xl border border-white/[0.12] bg-[#12121a]/96 p-5 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.9)] backdrop-blur-md lg:bottom-6 lg:left-6 lg:right-auto lg:mx-0"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/18 text-primary">
                  <Coffee className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">Petite pause conseillée</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Ta séance dure depuis {preferences.sessionReminderMinutes} min. Pense à reposer
                    tes yeux.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBreakReminderOpen(false)}
                aria-label="Fermer"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBreakReminderOpen(false);
                  setSnoozeCount((c) => c + 1);
                }}
                className="h-9 flex-1 rounded-full border border-white/[0.12] bg-white/[0.05] text-xs font-medium text-foreground transition-colors hover:bg-white/[0.1]"
              >
                Rappeler dans 30 min
              </button>
              <button
                type="button"
                onClick={() => setBreakReminderOpen(false)}
                className="nx-gradient-btn h-9 flex-1 rounded-full text-xs font-semibold"
              >
                Compris
              </button>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      {/* Modale Objectif de séance (Shift+T) */}
      <AnimatePresence>
        {preferences.enableSessionGoal && goalOpen ? (
          <motion.aside
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.24, ease: CINEMA_EASE }}
            aria-label="Objectif de séance"
            className="fixed bottom-24 left-4 right-4 z-[66] mx-auto max-w-sm rounded-3xl border border-white/[0.12] bg-[#12121a]/96 p-5 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.9)] backdrop-blur-md lg:bottom-6 lg:left-6 lg:right-auto lg:mx-0"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/18 text-primary">
                  <Target className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">Objectif de séance</p>
                  <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {sessionGoalWatched} / {sessionGoalTarget} ép. ({goalStats.pct}%)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGoalOpen(false)}
                aria-label="Fermer l'objectif"
                className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${goalStats.pct}%` }}
              />
            </div>

            <div className="mt-3.5 flex items-center gap-1.5">
              {[1, 2, 3, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setSessionGoalTarget(count)}
                  className={
                    sessionGoalTarget === count
                      ? "h-8 flex-1 rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                      : "h-8 flex-1 rounded-full border border-white/[0.1] bg-white/[0.04] text-xs font-medium text-muted-foreground hover:text-foreground"
                  }
                >
                  {count} ép.
                </button>
              ))}
            </div>

            <div className="mt-3.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSessionGoalWatched((v) => v + 1)}
                className="nx-gradient-btn inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                {goalStats.completed ? "Objectif atteint !" : "+1 épisode vu"}
              </button>
              <button
                type="button"
                onClick={() => setSessionGoalWatched(0)}
                aria-label="Réinitialiser le compteur"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      {/* Modale du Comparateur 1v1 */}
      <AnimeComparatorModal
        open={preferences.enableComparator && compareOpen}
        onClose={() => setCompareOpen(false)}
        items={extras.compareItems}
      />

      {/* Modale des raccourcis clavier PC */}
      <AnimatePresence>
        {helpOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Raccourcis clavier"
            className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          >
            <motion.button
              type="button"
              aria-label="Fermer les raccourcis"
              onClick={() => setHelpOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: CINEMA_EASE }}
              className="relative z-10 max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/[0.12] bg-[#12121a] p-6 shadow-[0_32px_80px_-16px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/18 text-primary">
                    <Keyboard className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-foreground">Raccourcis clavier</h2>
                    <p className="text-xs text-muted-foreground">
                      Navigation rapide sur ordinateur
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label="Fermer"
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.05] text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 divide-y divide-white/[0.06]">
                {SHORTCUTS.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-4 py-2.5">
                    <span className="text-sm text-foreground/90">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((key) => (
                        <kbd
                          key={key}
                          className="rounded-full border border-white/[0.12] bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-foreground"
                        >
                          {key}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
