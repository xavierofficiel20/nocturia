import { useEffect, useRef, useState, type ReactNode } from "react";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

export const CINEMA_EASE = [0.16, 1, 0.3, 1] as const;

const INTRO_SESSION_KEY = "nocturia.cinema_intro_seen";

export function triggerCinemaIntroReplay() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("nocturia:replay-intro"));
  }
}

export function CinemaIntro() {
  const { preferences, effectiveHardwareAcceleration } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("done");
  const [playId, setPlayId] = useState(0);

  useEffect(() => {
    let timer: number | undefined;
    try {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const seen = sessionStorage.getItem(INTRO_SESSION_KEY) === "1";
      if (
        reduced ||
        seen ||
        !siteConfig.enableCinemaIntro ||
        !preferences.introAnimation ||
        preferences.cinemaMode ||
        preferences.reducedMotion ||
        effectiveHardwareAcceleration === "off"
      ) {
        setPhase("done");
        return undefined;
      }
      sessionStorage.setItem(INTRO_SESSION_KEY, "1");
      setPhase("playing");
      timer = window.setTimeout(() => setPhase("done"), 1150);
    } catch {
      setPhase("done");
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [
    preferences.introAnimation,
    preferences.cinemaMode,
    preferences.reducedMotion,
    siteConfig.enableCinemaIntro,
    effectiveHardwareAcceleration,
  ]);

  useEffect(() => {
    let timer: number | undefined;
    const onReplay = () => {
      if (timer) window.clearTimeout(timer);
      setPlayId((n) => n + 1);
      setPhase("playing");
      timer = window.setTimeout(() => setPhase("done"), 1150);
    };
    window.addEventListener("nocturia:replay-intro", onReplay);
    return () => {
      window.removeEventListener("nocturia:replay-intro", onReplay);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (phase !== "playing") return null;

  return (
    <div
      key={`cinema-intro-${playId}`}
      aria-hidden="true"
      className="nx-intro-overlay pointer-events-none fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden"
    >
      <div className="nx-intro-shutter-top h-1/2 w-full bg-[#060608]" />
      <div className="nx-intro-shutter-bottom h-1/2 w-full bg-[#060608]" />
      <div className="nx-intro-title absolute inset-0 grid place-items-center">
        <div className="text-center">
          <p className="font-serif text-3xl font-medium tracking-tight text-[#f4f1ea] sm:text-5xl">
            Nocturia
          </p>
          <span className="mx-auto mt-2 block h-px w-12 bg-primary/80" />
        </div>
      </div>
    </div>
  );
}

export function CinemaReveal({
  children,
  className,
  delay = 0,
  y = 10,
  immediate = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  immediate?: boolean;
}) {
  const { preferences, effectiveHardwareAcceleration } = useThemePreferences();
  const ref = useRef<HTMLDivElement>(null);
  const disabled =
    immediate ||
    preferences.reducedMotion ||
    preferences.cinemaMode ||
    effectiveHardwareAcceleration === "off";
  const [visible, setVisible] = useState(disabled);

  useEffect(() => {
    if (disabled) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 40) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "40px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [disabled]);

  if (disabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      className={className}
      style={{
        transform: visible ? "translate3d(0, 0, 0)" : `translate3d(0, ${y}px, 0)`,
        transition: visible
          ? `transform 320ms cubic-bezier(0.16, 1, 0.3, 1) ${Math.round(delay * 1000)}ms`
          : undefined,
      }}
    >
      {children}
    </div>
  );
}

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
    intensity === "subtle" ? "opacity-20" : intensity === "rich" ? "opacity-42" : "opacity-28";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden select-none [contain:strict]",
        className,
      )}
    >
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        className={cn(
          "h-full w-full scale-125 transform-gpu object-cover blur-[42px] saturate-125",
          opacityClass,
        )}
      />
    </div>
  );
}
