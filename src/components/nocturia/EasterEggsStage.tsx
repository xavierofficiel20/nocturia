import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { BookOpen, Film, Flower2, Moon, X } from "lucide-react";
import { CINEMA_EASE } from "./CinemaMotion";
import { SakuraPetals } from "./SakuraPetals";
import { UniverseCinematicOverlay } from "./UniverseCinematics";
import { useThemePreferences } from "@/lib/theme";
import {
  ASTRAL_SECRET_ID,
  DOMAIN_SECRET_ID,
  ECLIPSE_SECRET_ID,
  MANGA_SECRET_ID,
  NIGHT_OWL_SECRET_ID,
  OVER9000_SECRET_ID,
  SAKURA_SECRET_ID,
  UNIVERSE_SECRET_MAP,
  VHS_SECRET_ID,
  readExtras,
  unlockSecretBadge,
} from "@/lib/nocturia-extras";
import {
  AKIRA_SEQUENCE,
  ARCADE_SEQUENCE,
  ASTRAL_UNLOCK_THRESHOLD,
  EASTER_EGG_TRIGGER_EVENT,
  KONAMI_SEQUENCE,
  MANGA_SEQUENCE,
  PIXEL_SEQUENCE,
  advanceKeySequence,
  hasEnoughSecretsForAstral,
  isNightOwlWindow,
  isUniverseTheme,
  type EasterEggEventType,
  type EasterEggTriggerDetail,
  type UniverseThemeId,
} from "@/lib/easter-eggs";
import { playUniverseChime } from "@/lib/easter-eggs-audio";

const NIGHT_OWL_SESSION_KEY = "nocturia.night_owl_greeted";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function formatVhsTimecode(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function EclipseCinematicOverlay() {
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;
    const timer = window.setTimeout(() => {
      try {
        void confetti({
          particleCount: 34,
          spread: 70,
          startVelocity: 30,
          scalar: 0.78,
          origin: { x: 0.5, y: 0.48 },
          colors: ["#dc2626", "#f97316", "#fecaca", "#fb7185"],
          disableForReducedMotion: true,
        });
      } catch {
        // ignore confetti error in headless environments
      }
    }, 520);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <motion.div
      key="eclipse-cinematic"
      data-testid="eclipse-cinematic-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: CINEMA_EASE }}
      className="pointer-events-none fixed inset-0 z-[105] flex flex-col items-center justify-center overflow-hidden bg-[#060204]/92 backdrop-blur-md"
      aria-live="polite"
    >
      {/* Radial crimson horizon halo */}
      <motion.div
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: [0, 0.95, 0.65], scale: [0.6, 1.15, 1.35] }}
        transition={{ duration: 2.1, ease: CINEMA_EASE }}
        className="absolute h-[420px] w-[420px] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(220,38,38,0.48) 0%, rgba(153,27,27,0.22) 45%, transparent 72%)",
        }}
      />

      {/* Precision animated SVG orbital corona */}
      <svg
        aria-hidden="true"
        viewBox="0 0 280 280"
        className="pointer-events-none absolute h-[260px] w-[260px] sm:h-[300px] sm:w-[300px]"
        fill="none"
      >
        <motion.circle
          cx="140"
          cy="140"
          r="122"
          stroke="#fca5a5"
          strokeOpacity="0.4"
          strokeWidth="1"
          strokeDasharray="6 10"
          initial={{ rotate: -20, opacity: 0 }}
          animate={{ rotate: 35, opacity: 0.85 }}
          transition={{ duration: 2.6, ease: CINEMA_EASE }}
          style={{ transformOrigin: "140px 140px" }}
        />
        <motion.circle
          cx="140"
          cy="140"
          r="102"
          stroke="#ef4444"
          strokeOpacity="0.7"
          strokeWidth="1.4"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.05, ease: CINEMA_EASE }}
        />
      </svg>

      {/* Celestial Eclipse Disc */}
      <div className="relative flex h-44 w-44 items-center justify-center">
        {/* Outer corona ring */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: [0, 1, 0.9], scale: [0.85, 1.06, 1] }}
          transition={{ duration: 1.5, ease: CINEMA_EASE }}
          className="absolute inset-0 rounded-full"
          style={{
            boxShadow:
              "0 0 65px 12px rgba(220, 38, 38, 0.62), inset 0 0 24px rgba(251, 146, 60, 0.55)",
            border: "2px solid rgba(252, 165, 165, 0.75)",
          }}
        />
        {/* Sun / Moon radiant core */}
        <div
          className="h-36 w-36 rounded-full"
          style={{
            background: "radial-gradient(circle at 38% 35%, #fecaca 0%, #ef4444 42%, #7f1d1d 100%)",
          }}
        />
        {/* Sliding umbral shadow creating totality */}
        <motion.div
          initial={{ x: -58, y: -12, opacity: 0.92 }}
          animate={{ x: 0, y: 0, opacity: 1 }}
          transition={{ duration: 1.15, ease: CINEMA_EASE }}
          className="absolute h-[138px] w-[138px] rounded-full bg-[#060204]"
          style={{
            boxShadow: "inset 0 0 18px rgba(220, 38, 38, 0.45)",
          }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.55, ease: CINEMA_EASE }}
        className="relative z-10 mt-8 text-center"
      >
        <p className="font-mono text-[11px] tracking-[0.3em] text-red-300/90 uppercase">
          Phénomène Céleste · Nocturia
        </p>
        <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-red-50 sm:text-4xl">
          Éclipse de Lune de Sang
        </h2>
        <p className="mt-2 text-xs text-red-200/75">
          Palette de couleurs cramoisie débloquée et appliquée sur Nocturia
        </p>
      </motion.div>
    </motion.div>
  );
}

function DomainExpansionOverlay({ variant }: { variant: "domain" | "bankai" }) {
  const isBankai = variant === "bankai";
  const romaji = isBankai ? "BANKAI" : "RYŌIKI TENKAI";
  const title = isBankai ? "Libération Bankai" : "Expansion de Territoire";
  const subtitle = isBankai ? "Onde spirituelle libérée" : "Sphère d'énergie déployée";
  const accent = isBankai ? "#f43f5e" : "var(--primary)";

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;
    const timer = window.setTimeout(() => {
      try {
        void confetti({
          particleCount: 36,
          spread: 86,
          startVelocity: 38,
          scalar: 0.78,
          origin: { x: 0.5, y: 0.5 },
          colors: isBankai
            ? ["#f43f5e", "#fda4af", "#be123c", "#fff1f2"]
            : ["#8b5cf6", "#c4b5fd", "#6366f1", "#f5f3ff"],
          disableForReducedMotion: true,
        });
      } catch {
        // ignore confetti error in headless environments
      }
    }, 340);
    return () => window.clearTimeout(timer);
  }, [isBankai]);

  return (
    <motion.div
      key={`domain-${variant}`}
      data-testid="domain-expansion-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: CINEMA_EASE }}
      className="pointer-events-none fixed inset-0 z-[105] flex items-center justify-center overflow-hidden bg-[#050508]/90 backdrop-blur-md"
      aria-live="polite"
    >
      {/* Expanding shockwave rings */}
      {[0, 0.16, 0.34].map((delay, idx) => (
        <motion.div
          key={idx}
          initial={{ scale: 0.14, opacity: 0.85 }}
          animate={{ scale: 3.3, opacity: 0 }}
          transition={{ duration: 2.0, delay, ease: CINEMA_EASE }}
          className="absolute h-64 w-64 rounded-full border"
          style={{
            borderColor: isBankai ? "rgba(244, 63, 94, 0.72)" : "var(--primary)",
            boxShadow: isBankai
              ? "0 0 42px rgba(244, 63, 94, 0.42)"
              : "0 0 42px var(--primary-glow)",
          }}
        />
      ))}

      {/* Precision geometric domain seal crest drawn live with pathLength */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 320 320"
        initial={{ scale: 0.55, rotate: -28, opacity: 0 }}
        animate={{ scale: 1, rotate: 12, opacity: 0.9 }}
        transition={{ duration: 1.5, ease: CINEMA_EASE }}
        className="absolute h-[340px] w-[340px] sm:h-[420px] sm:w-[420px]"
      >
        <circle
          cx="160"
          cy="160"
          r="138"
          fill="none"
          stroke={accent}
          strokeOpacity="0.35"
          strokeWidth="1"
          strokeDasharray="6 8"
        />
        <motion.circle
          cx="160"
          cy="160"
          r="112"
          fill="none"
          stroke={accent}
          strokeOpacity="0.68"
          strokeWidth="1.4"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.85, ease: CINEMA_EASE }}
        />
        <motion.path
          d="M160 34 L269 223 L51 223 Z"
          fill="none"
          stroke={accent}
          strokeOpacity="0.45"
          strokeWidth="1.2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, delay: 0.12, ease: CINEMA_EASE }}
        />
        <motion.path
          d="M160 286 L51 97 L269 97 Z"
          fill="none"
          stroke={accent}
          strokeOpacity="0.45"
          strokeWidth="1.2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, delay: 0.2, ease: CINEMA_EASE }}
        />
        <line
          x1="160"
          y1="12"
          x2="160"
          y2="42"
          stroke={accent}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
        <line
          x1="160"
          y1="278"
          x2="160"
          y2="308"
          stroke={accent}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
        <line
          x1="12"
          y1="160"
          x2="42"
          y2="160"
          stroke={accent}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
        <line
          x1="278"
          y1="160"
          x2="308"
          y2="160"
          stroke={accent}
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
      </motion.svg>

      {/* Core ink & energy halo */}
      <motion.div
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: [0.3, 1.15, 1], opacity: [0, 0.9, 0.72] }}
        transition={{ duration: 1.1, ease: CINEMA_EASE }}
        className="absolute h-80 w-80 rounded-full"
        style={{
          background: isBankai
            ? "radial-gradient(circle, rgba(225,29,72,0.36) 0%, rgba(15,15,22,0.15) 55%, transparent 72%)"
            : "radial-gradient(circle, color-mix(in oklab, var(--primary) 38%, transparent) 0%, rgba(10,10,16,0.15) 55%, transparent 72%)",
        }}
      />

      {/* Editorial cinema lockup */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 1.04 }}
        transition={{ duration: 0.5, delay: 0.15, ease: CINEMA_EASE }}
        className="relative z-10 text-center px-6"
      >
        <p
          className="font-mono text-xs tracking-[0.34em] uppercase"
          style={{ color: isBankai ? "#fda4af" : "var(--accent-light)" }}
        >
          {romaji}
        </p>
        <h2
          className="mt-3 font-serif text-4xl font-medium tracking-tight text-white sm:text-6xl"
          style={{
            textShadow: isBankai ? "0 0 36px rgba(244, 63, 94, 0.65)" : "0 0 36px var(--primary)",
          }}
        >
          {title}
        </h2>
        <p className="mt-3 font-mono text-[11px] tracking-[0.22em] text-muted-foreground uppercase">
          {subtitle}
        </p>
      </motion.div>
    </motion.div>
  );
}

function ScouterOverlay({ onDismiss }: { onDismiss: () => void }) {
  const [power, setPower] = useState(1420);
  const overloaded = power >= 9001;
  const barPct = overloaded ? 100 : Math.min(99, Math.max(8, Math.round((power / 9000) * 100)));

  useEffect(() => {
    const start = performance.now();
    const duration = 1250;
    let frameId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.7 ? t * t * 1.1 : 0.54 + (t - 0.7) * 1.54;
      const nextVal = Math.min(9428, Math.round(1420 + eased * 8008));
      setPower(nextVal);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <motion.div
      key="scouter-hud"
      data-testid="scouter-overlay"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.25, ease: CINEMA_EASE }}
      className="fixed inset-0 z-[105] flex items-center justify-center p-4 pointer-events-none"
      aria-live="polite"
    >
      <div
        className="pointer-events-auto relative w-full max-w-md overflow-hidden rounded-3xl border px-6 py-6 shadow-[0_30px_90px_-16px_rgba(0,0,0,0.92)] backdrop-blur-md"
        style={{
          borderColor: overloaded ? "rgba(248, 113, 113, 0.55)" : "rgba(52, 211, 153, 0.45)",
          background: overloaded
            ? "linear-gradient(145deg, rgba(45,10,14,0.94) 0%, rgba(16,8,12,0.96) 100%)"
            : "linear-gradient(145deg, rgba(8,34,26,0.94) 0%, rgba(7,16,14,0.96) 100%)",
        }}
      >
        {/* Optical reticle & cracked glass SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 220"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {/* Corner viewfinder brackets */}
          <path
            d="M18 32 L18 18 L32 18 M368 18 L382 18 L382 32 M18 188 L18 202 L32 202 M368 202 L382 202 L382 188"
            stroke={overloaded ? "rgba(252,165,165,0.42)" : "rgba(110,231,183,0.42)"}
            strokeWidth="1.5"
            fill="none"
          />
          {/* Subtle targeting ring */}
          <circle
            cx="326"
            cy="88"
            r="34"
            stroke={overloaded ? "rgba(248,113,113,0.28)" : "rgba(52,211,153,0.26)"}
            strokeWidth="1"
            strokeDasharray="4 4"
            fill="none"
          />
          {overloaded ? (
            <path
              d="M210 110 L265 40 M210 110 L330 92 M210 110 L290 175 M210 110 L145 168 M210 110 L118 58 M265 40 L315 22 M145 168 L95 198"
              stroke="rgba(254, 202, 202, 0.72)"
              strokeWidth="1.2"
              fill="none"
            />
          ) : null}
        </svg>

        <div className="relative z-10 flex items-start justify-between gap-4">
          <div>
            <p
              className="font-mono text-[10px] tracking-[0.26em] uppercase"
              style={{ color: overloaded ? "#fca5a5" : "#6ee7b7" }}
            >
              {overloaded ? "Surcharge détecteur · Limite dépassée" : "Analyse cible en cours"}
            </p>
            <p
              className="mt-2 font-mono text-5xl font-semibold tracking-tight tabular-nums"
              style={{ color: overloaded ? "#fef2f2" : "#ecfdf5" }}
            >
              {overloaded ? "9 000+" : power.toLocaleString("fr-FR")}
            </p>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fermer le Scouter"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/15 bg-black/30 text-white/80 transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative z-10 mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
          <div
            className="h-full rounded-full"
            style={{
              width: `${barPct}%`,
              backgroundColor: overloaded ? "#ef4444" : "#34d399",
            }}
          />
        </div>

        <p className="relative z-10 mt-3.5 text-xs text-white/85">
          {overloaded
            ? "« C'est plus de 9 000 ! » — Ton aura d'otaku vient de briser le capteur."
            : "Calibration de l'énergie animée sur Nocturia…"}
        </p>
      </div>
    </motion.div>
  );
}

export function EasterEggsStage() {
  const { preferences, setTheme, setVhsMode, setSakuraPetals, setMangaMode } =
    useThemePreferences();

  const [eclipseCinematic, setEclipseCinematic] = useState(false);
  const [universeCinematic, setUniverseCinematic] = useState<{
    id: UniverseThemeId;
    newlyUnlocked: boolean;
  } | null>(null);
  const [domainOverlay, setDomainOverlay] = useState<"domain" | "bankai" | null>(null);
  const [scouterOpen, setScouterOpen] = useState(false);
  const [eggToast, setEggToast] = useState<string | null>(null);
  const [vhsSeconds, setVhsSeconds] = useState(0);

  const konamiBufferRef = useRef<string[]>([]);
  const mangaBufferRef = useRef<string[]>([]);
  const akiraBufferRef = useRef<string[]>([]);
  const arcadeBufferRef = useRef<string[]>([]);
  const pixelBufferRef = useRef<string[]>([]);
  const timersRef = useRef<number[]>([]);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const showNotice = useCallback(
    (msg: string) => {
      setEggToast(msg);
      scheduleTimeout(() => {
        setEggToast((prev) => (prev === msg ? null : prev));
      }, 3600);
    },
    [scheduleTimeout],
  );

  // Clear timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  // VHS ticking timecode when active
  useEffect(() => {
    if (!preferences.vhsMode) {
      setVhsSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setVhsSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [preferences.vhsMode]);

  const checkAutoUnlockAstral = useCallback(
    (delayMs = 2600) => {
      const secrets = readExtras().discoveredSecrets ?? [];
      if (secrets.includes(ASTRAL_SECRET_ID)) return;
      if (!hasEnoughSecretsForAstral(secrets, ASTRAL_SECRET_ID, ASTRAL_UNLOCK_THRESHOLD)) return;
      scheduleTimeout(() => {
        const freshlyUnlocked = unlockSecretBadge(ASTRAL_SECRET_ID);
        if (!freshlyUnlocked) return;
        setTheme("astral");
        playUniverseChime("astral", preferences.mutedByDefault);
        setUniverseCinematic({ id: "astral", newlyUnlocked: true });
        scheduleTimeout(() => {
          setUniverseCinematic((prev) => (prev?.id === "astral" ? null : prev));
        }, 3200);
      }, delayMs);
    },
    [preferences.mutedByDefault, scheduleTimeout, setTheme],
  );

  const triggerEasterEgg = useCallback(
    (type: EasterEggEventType, replayOnly = false) => {
      if (isUniverseTheme(type)) {
        if (type === "astral" && !replayOnly) {
          const secrets = readExtras().discoveredSecrets ?? [];
          const alreadyHasAstral = secrets.includes(ASTRAL_SECRET_ID);
          if (
            !alreadyHasAstral &&
            !hasEnoughSecretsForAstral(secrets, ASTRAL_SECRET_ID, ASTRAL_UNLOCK_THRESHOLD)
          ) {
            const count = new Set(
              secrets.filter((s) => s !== ASTRAL_SECRET_ID && s !== "gemini_theme"),
            ).size;
            const remaining = Math.max(1, ASTRAL_UNLOCK_THRESHOLD - count);
            showNotice(
              `L'Éveil Astral reste scellé — découvre encore ${remaining} secret${remaining > 1 ? "s" : ""} sur Nocturia.`,
            );
            return;
          }
        }

        const secretId = UNIVERSE_SECRET_MAP[type];
        const newlyUnlocked = replayOnly ? false : unlockSecretBadge(secretId);
        setTheme(type);
        playUniverseChime(type, preferences.mutedByDefault);
        setUniverseCinematic({ id: type, newlyUnlocked });
        scheduleTimeout(() => {
          setUniverseCinematic((prev) => (prev?.id === type ? null : prev));
        }, 3100);

        if (newlyUnlocked && type !== "astral") {
          checkAutoUnlockAstral(3300);
        }
        return;
      }

      if (type === "eclipse") {
        const newlyUnlocked = unlockSecretBadge(ECLIPSE_SECRET_ID);
        setTheme("eclipse");
        setEclipseCinematic(true);
        scheduleTimeout(() => setEclipseCinematic(false), 2800);
        if (newlyUnlocked) checkAutoUnlockAstral(3000);
        return;
      }

      if (type === "vhs") {
        const next = !preferences.vhsMode;
        setVhsMode(next);
        const newlyUnlocked = unlockSecretBadge(VHS_SECRET_ID);
        if (!newlyUnlocked) {
          showNotice(
            next
              ? "Cassette VHS 1998 insérée — réactivable dans Paramètres."
              : "Cassette VHS éjectée.",
          );
        } else {
          checkAutoUnlockAstral(2200);
        }
        return;
      }

      if (type === "sakura") {
        const next = !preferences.sakuraPetals;
        setSakuraPetals(next);
        const newlyUnlocked = unlockSecretBadge(SAKURA_SECRET_ID);
        if (!newlyUnlocked) {
          showNotice(
            next
              ? "Pluie de pétales de sakura activée — réactivable dans Paramètres."
              : "Pluie de sakura arrêtée.",
          );
        } else {
          checkAutoUnlockAstral(2200);
        }
        return;
      }

      if (type === "domain" || type === "bankai") {
        const newlyUnlocked = unlockSecretBadge(DOMAIN_SECRET_ID);
        setDomainOverlay(type);
        scheduleTimeout(() => setDomainOverlay(null), 2600);
        if (newlyUnlocked) checkAutoUnlockAstral(2800);
        return;
      }

      if (type === "over9000") {
        const newlyUnlocked = unlockSecretBadge(OVER9000_SECRET_ID);
        setScouterOpen(true);
        scheduleTimeout(() => setScouterOpen(false), 4500);
        if (newlyUnlocked) checkAutoUnlockAstral(4700);
        return;
      }

      if (type === "manga") {
        const next = !preferences.mangaMode;
        setMangaMode(next);
        const newlyUnlocked = unlockSecretBadge(MANGA_SECRET_ID);
        if (!newlyUnlocked) {
          showNotice(
            next
              ? "Mode Manga Papier activé — encre & trame éditoriale."
              : "Mode Manga Papier désactivé.",
          );
        } else {
          checkAutoUnlockAstral(2200);
        }
        return;
      }

      if (type === "night-owl") {
        const newlyUnlocked = unlockSecretBadge(NIGHT_OWL_SECRET_ID);
        showNotice("Encore un dernier épisode ? Bienvenue au club de 3h du matin.");
        if (newlyUnlocked) checkAutoUnlockAstral(3800);
      }
    },
    [
      checkAutoUnlockAstral,
      preferences.mangaMode,
      preferences.mutedByDefault,
      preferences.sakuraPetals,
      preferences.vhsMode,
      scheduleTimeout,
      setMangaMode,
      setSakuraPetals,
      setTheme,
      setVhsMode,
      showNotice,
    ],
  );

  // Listen for custom easter egg events (from Logo, Footer, SearchModal, Settings)
  useEffect(() => {
    const onTrigger = (e: Event) => {
      const detail = (e as CustomEvent<EasterEggTriggerDetail>).detail;
      if (!detail?.type) return;
      triggerEasterEgg(detail.type, Boolean(detail.replayOnly));
    };
    window.addEventListener(EASTER_EGG_TRIGGER_EVENT, onTrigger);
    return () => window.removeEventListener(EASTER_EGG_TRIGGER_EVENT, onTrigger);
  }, [triggerEasterEgg]);

  // Global keyboard listener for Konami Code (VHS 90s), "manga", "akira", "arcade", and "pixel"
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      const konamiRes = advanceKeySequence(konamiBufferRef.current, e.key, KONAMI_SEQUENCE);
      konamiBufferRef.current = konamiRes.nextBuffer;
      if (konamiRes.matched) {
        triggerEasterEgg("vhs");
        return;
      }

      if (e.key.length === 1 && /^[a-z]$/i.test(e.key)) {
        const mangaRes = advanceKeySequence(mangaBufferRef.current, e.key, MANGA_SEQUENCE);
        mangaBufferRef.current = mangaRes.nextBuffer;
        if (mangaRes.matched) {
          triggerEasterEgg("manga");
          return;
        }

        const akiraRes = advanceKeySequence(akiraBufferRef.current, e.key, AKIRA_SEQUENCE);
        akiraBufferRef.current = akiraRes.nextBuffer;
        if (akiraRes.matched) {
          triggerEasterEgg("neotokyo");
          return;
        }

        const arcadeRes = advanceKeySequence(arcadeBufferRef.current, e.key, ARCADE_SEQUENCE);
        arcadeBufferRef.current = arcadeRes.nextBuffer;
        if (arcadeRes.matched) {
          triggerEasterEgg("arcade");
          return;
        }

        const pixelRes = advanceKeySequence(pixelBufferRef.current, e.key, PIXEL_SEQUENCE);
        pixelBufferRef.current = pixelRes.nextBuffer;
        if (pixelRes.matched) {
          triggerEasterEgg("arcade");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerEasterEgg]);

  // Club de 3h du Matin (02:00 - 03:59 local time)
  useEffect(() => {
    if (!isNightOwlWindow(new Date())) return;
    try {
      if (window.sessionStorage.getItem(NIGHT_OWL_SESSION_KEY) === "1") return;
      window.sessionStorage.setItem(NIGHT_OWL_SESSION_KEY, "1");
    } catch {
      // ignore sessionStorage errors
    }
    const id = window.setTimeout(() => {
      triggerEasterEgg("night-owl");
    }, 1800);
    return () => window.clearTimeout(id);
  }, [triggerEasterEgg]);

  const hasActiveVisualMode =
    preferences.vhsMode || preferences.mangaMode || preferences.sakuraPetals;

  return (
    <>
      {/* Pluie de pétales Sakura */}
      <SakuraPetals />

      {/* Filtre VHS 90s / CRT */}
      {preferences.vhsMode ? (
        <div aria-hidden="true" data-testid="vhs-overlay" className="nx-vhs-scanlines">
          <div className="nx-vhs-tracking-bar" />
        </div>
      ) : null}

      {/* Filtre Manga Papier (Encre & Trame) */}
      {preferences.mangaMode ? (
        <div aria-hidden="true" data-testid="manga-overlay" className="nx-manga-layer" />
      ) : null}

      {/* Contrôles discrets pour quitter les filtres actifs (VHS / Manga / Sakura) */}
      {hasActiveVisualMode ? (
        <div className="fixed right-4 top-[74px] z-[89] flex flex-col items-end gap-2 lg:right-6">
          {preferences.vhsMode ? (
            <div
              data-testid="vhs-hud"
              className="inline-flex items-center gap-2.5 rounded-xl border border-white/15 bg-black/78 px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-emerald-200 shadow-lg backdrop-blur-md"
            >
              <Film className="h-3.5 w-3.5 text-emerald-300" />
              <span className="tabular-nums">
                PLAY ▶ SP · 1998 · {formatVhsTimecode(vhsSeconds)}
              </span>
              <button
                type="button"
                onClick={() => setVhsMode(false)}
                aria-label="Quitter le mode VHS"
                className="ml-0.5 grid h-5 w-5 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : null}

          {preferences.mangaMode ? (
            <div
              data-testid="manga-hud"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-black/85 px-3 py-1.5 font-mono text-[11px] tracking-[0.1em] text-white shadow-lg backdrop-blur-md"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>ÉDITION MANGA</span>
              <button
                type="button"
                onClick={() => setMangaMode(false)}
                aria-label="Quitter le mode Manga"
                className="ml-0.5 grid h-5 w-5 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : null}

          {preferences.sakuraPetals ? (
            <div
              data-testid="sakura-hud"
              className="inline-flex items-center gap-2 rounded-xl border border-pink-300/30 bg-[#180d14]/86 px-3 py-1.5 font-mono text-[11px] tracking-[0.08em] text-pink-100 shadow-lg backdrop-blur-md"
            >
              <Flower2 className="h-3.5 w-3.5 text-pink-300" />
              <span>SAKURA</span>
              <button
                type="button"
                onClick={() => setSakuraPetals(false)}
                aria-label="Arrêter les pétales de sakura"
                className="ml-0.5 grid h-5 w-5 place-items-center rounded-full text-pink-200/75 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Séquence cinématique Éclipse de Lune */}
      <AnimatePresence>{eclipseCinematic ? <EclipseCinematicOverlay /> : null}</AnimatePresence>

      {/* Séquence cinématique d'ouverture des 5 Univers Ultra Mythiques */}
      <AnimatePresence>
        {universeCinematic ? (
          <UniverseCinematicOverlay
            universe={universeCinematic.id}
            newlyUnlocked={universeCinematic.newlyUnlocked}
            onDismiss={() => setUniverseCinematic(null)}
          />
        ) : null}
      </AnimatePresence>

      {/* Séquence cinématique Expansion de Territoire / Bankai */}
      <AnimatePresence>
        {domainOverlay ? <DomainExpansionOverlay variant={domainOverlay} /> : null}
      </AnimatePresence>

      {/* HUD Scouter > 9000 */}
      <AnimatePresence>
        {scouterOpen ? <ScouterOverlay onDismiss={() => setScouterOpen(false)} /> : null}
      </AnimatePresence>

      {/* Toast complice discret pour les easter eggs */}
      <AnimatePresence>
        {eggToast ? (
          <motion.div
            key="easter-egg-toast"
            data-testid="easter-egg-toast"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: CINEMA_EASE }}
            role="status"
            className="pointer-events-none fixed bottom-28 left-1/2 z-[95] -translate-x-1/2 lg:bottom-20"
          >
            <div className="inline-flex items-center gap-2.5 rounded-full border border-border bg-popover/95 px-4 py-2 text-xs font-medium text-foreground shadow-[0_18px_40px_-14px_rgba(0,0,0,0.45)] backdrop-blur-md">
              <Moon className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{eggToast}</span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
