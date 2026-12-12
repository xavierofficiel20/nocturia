import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const CINEMA_EASE = [0.16, 1, 0.3, 1] as const;

const INTRO_SESSION_KEY = "nocturia.cinema_intro_seen";

export function triggerCinemaIntroReplay() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("nocturia:replay-intro"));
  }
}

/**
 * Ouverture cinéma au premier chargement de la session :
 * deux volets 2.39:1 s'écartent doucement avec une mise au point optique (flou -> net),
 * puis laissent place au contenu sans jamais bloquer l'accès ni réapparaître au clic.
 */
export function CinemaIntro() {
  const { preferences } = useThemePreferences();
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [playId, setPlayId] = useState(0);

  useEffect(() => {
    let timer: number | undefined;
    try {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const seen = sessionStorage.getItem(INTRO_SESSION_KEY) === "1";
      if (reduced || seen || !preferences.introAnimation || preferences.cinemaMode) {
        setPhase("done");
        return undefined;
      }
      sessionStorage.setItem(INTRO_SESSION_KEY, "1");
      setPhase("playing");
      timer = window.setTimeout(() => setPhase("done"), 1050);
    } catch {
      setPhase("done");
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [preferences.introAnimation, preferences.cinemaMode]);

  useEffect(() => {
    let timer: number | undefined;
    const onReplay = () => {
      if (timer) window.clearTimeout(timer);
      setPlayId((n) => n + 1);
      setPhase("playing");
      timer = window.setTimeout(() => setPhase("done"), 1050);
    };
    window.addEventListener("nocturia:replay-intro", onReplay);
    return () => {
      window.removeEventListener("nocturia:replay-intro", onReplay);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return (
    <AnimatePresence>
      {phase === "playing" ? (
        <motion.div
          key={`cinema-intro-${playId}`}
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: CINEMA_EASE }}
          className="pointer-events-none fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden"
        >
          {/* Volet supérieur 2.39:1 */}
          <motion.div
            initial={{ y: "0%" }}
            animate={{ y: "-100%" }}
            transition={{ duration: 0.78, delay: 0.24, ease: CINEMA_EASE }}
            className="h-1/2 w-full bg-[#060608]"
          />
          {/* Volet inférieur 2.39:1 */}
          <motion.div
            initial={{ y: "0%" }}
            animate={{ y: "100%" }}
            transition={{ duration: 0.78, delay: 0.24, ease: CINEMA_EASE }}
            className="h-1/2 w-full bg-[#060608]"
          />
          {/* Titre mis au point au centre puis fondu */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, filter: "blur(10px)" }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [0.96, 1, 1, 1.03],
              filter: ["blur(10px)", "blur(0px)", "blur(0px)", "blur(6px)"],
            }}
            transition={{ duration: 0.95, times: [0, 0.28, 0.65, 1], ease: CINEMA_EASE }}
            className="absolute inset-0 grid place-items-center"
          >
            <div className="text-center">
              <p className="font-serif text-3xl font-medium tracking-tight text-[#f4f1ea] sm:text-5xl">
                Nocturia
              </p>
              <span className="mt-2 block h-px w-12 mx-auto bg-primary/80" />
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Apparition cinéma par mise au point optique (léger flou -> netteté + montée douce).
 */
export function CinemaReveal({
  children,
  className,
  delay = 0,
  y = 18,
  immediate = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  immediate?: boolean;
}) {
  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 0, y, filter: "blur(6px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 0.65, delay, ease: CINEMA_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y, filter: "blur(5px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.6, delay, ease: CINEMA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Ambiance optique floutée issue d'une affiche d'animé (effet salle de projection).
 */
export function CinemaAmbientBlur({
  src,
  className,
  intensity = "normal",
}: {
  src: string | null | undefined;
  className?: string;
  intensity?: "subtle" | "normal" | "rich";
}) {
  if (!src) return null;
  const opacityClass =
    intensity === "subtle" ? "opacity-20" : intensity === "rich" ? "opacity-45" : "opacity-30";
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden select-none", className)}
    >
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        decoding="async"
        className={cn(
          "h-full w-full scale-125 object-cover blur-[72px] saturate-125 transition-opacity duration-700",
          opacityClass,
        )}
      />
    </div>
  );
}
