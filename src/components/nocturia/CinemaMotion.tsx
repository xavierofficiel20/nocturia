import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import {
  INTRO_MAX_WAIT_MS,
  INTRO_SESSION_KEY,
  INTRO_SPECTRUM_STRIPES,
  INTRO_TOTAL_DURATION_MS,
  shouldPlayCinemaIntro,
  waitForSiteReady,
} from "@/lib/intro-motion";
import { cn } from "@/lib/utils";

export const CINEMA_EASE = [0.16, 1, 0.3, 1] as const;

type IntroPhase = "waiting" | "playing" | "done";

export function triggerCinemaIntroReplay() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("nocturia:replay-intro"));
  }
}

function collectLoadedPosterUrls(limit = 6): string[] {
  if (typeof document === "undefined") return [];
  const urls: string[] = [];
  const seen = new Set<string>();
  const imgs = Array.from(document.querySelectorAll("img"));
  for (const img of imgs) {
    if (!img.complete || img.naturalWidth < 120 || img.naturalHeight < 120) continue;
    const rect = img.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 80) continue;
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith("data:") || seen.has(src)) continue;
    seen.add(src);
    urls.push(src);
    if (urls.length >= limit) break;
  }
  return urls;
}

export function CinemaIntro() {
  const { preferences, effectiveHardwareAcceleration } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const [phase, setPhase] = useState<IntroPhase>("done");
  const [playId, setPlayId] = useState(0);
  const [posterUrls, setPosterUrls] = useState<string[]>([]);
  const initEvaluatedRef = useRef(false);
  const endTimerRef = useRef<number | undefined>(undefined);
  const cancelWaitRef = useRef<(() => void) | undefined>(undefined);

  const clearTimers = useCallback(() => {
    if (endTimerRef.current !== undefined) {
      window.clearTimeout(endTimerRef.current);
      endTimerRef.current = undefined;
    }
    if (cancelWaitRef.current) {
      cancelWaitRef.current();
      cancelWaitRef.current = undefined;
    }
  }, []);

  const startPlayback = useCallback(
    (markSeen = false) => {
      clearTimers();
      if (markSeen) {
        try {
          sessionStorage.setItem(INTRO_SESSION_KEY, "1");
        } catch {
          // Ignore storage errors in private mode
        }
      }
      setPosterUrls(collectLoadedPosterUrls(6));
      setPlayId((n) => n + 1);
      setPhase("playing");
      endTimerRef.current = window.setTimeout(() => {
        endTimerRef.current = undefined;
        setPhase("done");
      }, INTRO_TOTAL_DURATION_MS);
    },
    [clearTimers],
  );

  const dismissIntro = useCallback(() => {
    clearTimers();
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    } catch {
      // Ignore storage errors in private mode
    }
    setPhase("done");
  }, [clearTimers]);

  useEffect(() => {
    if (initEvaluatedRef.current) return undefined;

    let cancelled = false;
    try {
      const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const seen = sessionStorage.getItem(INTRO_SESSION_KEY) === "1";
      const canPlay = shouldPlayCinemaIntro({
        reducedMedia,
        seen,
        enabledBySite: siteConfig.enableCinemaIntro,
        enabledByUser: preferences.introAnimation,
        cinemaMode: preferences.cinemaMode,
        reducedMotion: preferences.reducedMotion,
        effectiveHardwareAcceleration,
      });

      if (!canPlay) {
        initEvaluatedRef.current = true;
        setPhase("done");
        return undefined;
      }

      setPhase("waiting");
      cancelWaitRef.current = waitForSiteReady(() => {
        cancelWaitRef.current = undefined;
        if (cancelled) return;
        initEvaluatedRef.current = true;
        startPlayback(true);
      }, INTRO_MAX_WAIT_MS);
    } catch {
      initEvaluatedRef.current = true;
      setPhase("done");
    }

    return () => {
      cancelled = true;
      if (cancelWaitRef.current) {
        cancelWaitRef.current();
        cancelWaitRef.current = undefined;
      }
    };
  }, [
    effectiveHardwareAcceleration,
    preferences.cinemaMode,
    preferences.introAnimation,
    preferences.reducedMotion,
    siteConfig.enableCinemaIntro,
    startPlayback,
  ]);

  useEffect(() => {
    const onReplay = () => {
      startPlayback();
    };
    window.addEventListener("nocturia:replay-intro", onReplay);
    return () => {
      window.removeEventListener("nocturia:replay-intro", onReplay);
      clearTimers();
    };
  }, [clearTimers, startPlayback]);

  useEffect(() => {
    if (phase === "done") return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissIntro();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dismissIntro, phase]);

  if (phase === "done") return null;

  return (
    <div
      key={`cinema-intro-${phase === "waiting" ? "wait" : playId}`}
      data-testid="nocturia-cinema-intro"
      data-intro-phase={phase}
      role="presentation"
      onClick={dismissIntro}
      className={cn(
        "fixed inset-0 z-[100] cursor-pointer overflow-hidden bg-[#05040a] select-none",
        phase === "playing" && "nx-intro-stage",
      )}
    >
      {phase === "waiting" ? (
        <div className="relative flex h-full w-full items-center justify-center">
          <div
            aria-hidden="true"
            className="nx-intro-wait-aura pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(168,85,247,0.28)_0%,rgba(124,58,237,0.1)_42%,transparent_72%)] blur-3xl"
          />
          <div className="nx-intro-wait-ring relative grid h-20 w-20 place-items-center rounded-2xl border border-violet-400/20 bg-violet-500/[0.06] shadow-[0_0_50px_-10px_rgba(139,92,246,0.45)] backdrop-blur-md">
            <svg viewBox="0 0 120 140" className="h-10 w-10" aria-hidden="true">
              <defs>
                <linearGradient id="nx-wait-n-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#c084fc" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
              </defs>
              <path d="M18 14 H40 V126 H18 Z" fill="url(#nx-wait-n-grad)" opacity="0.55" />
              <path d="M80 14 H102 V126 H80 Z" fill="url(#nx-wait-n-grad)" opacity="0.55" />
              <path d="M18 14 H40 L102 126 H80 Z" fill="url(#nx-wait-n-grad)" />
            </svg>
          </div>
          <span className="sr-only">Chargement de Nocturia…</span>
        </div>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="nx-intro-n-glow pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(192,132,252,0.45)_0%,rgba(124,58,237,0.22)_38%,transparent_72%)] blur-3xl"
          />

          <div
            aria-hidden="true"
            className="nx-intro-poster-strip pointer-events-none absolute inset-0 flex overflow-hidden opacity-0"
          >
            {posterUrls.map((url, index) => (
              <div key={`${url}-${index}`} className="relative h-full flex-1 overflow-hidden">
                <img
                  src={url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full scale-x-[2.6] scale-y-110 object-cover blur-[10px] saturate-[1.8] brightness-[0.85]"
                />
              </div>
            ))}
          </div>

          <div
            aria-hidden="true"
            className="nx-intro-spectrum-wrap pointer-events-none absolute inset-0 overflow-hidden"
          >
            {INTRO_SPECTRUM_STRIPES.map((stripe) => {
              const stripeStyle = {
                left: `${stripe.leftPct}%`,
                width: `${stripe.widthPct}%`,
                transformOrigin:
                  stripe.scaleOriginY === "top"
                    ? "50% 0%"
                    : stripe.scaleOriginY === "bottom"
                      ? "50% 100%"
                      : "50% 50%",
                backgroundImage: `linear-gradient(180deg, ${stripe.color} 0%, ${stripe.secondaryColor} 52%, ${stripe.color} 100%)`,
                boxShadow: `0 0 28px ${stripe.color}66`,
                "--nx-delay": `${stripe.delayMs}ms`,
                "--nx-drift": `${stripe.driftPx}px`,
                "--nx-stripe-opacity": `${stripe.opacity}`,
              } as CSSProperties;
              return (
                <div
                  key={stripe.id}
                  className="nx-intro-stripe absolute -inset-y-6 will-change-transform"
                  style={stripeStyle}
                />
              );
            })}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_38%,rgba(5,4,10,0.48)_100%)]" />
          </div>

          <div
            aria-hidden="true"
            className="nx-intro-flash pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(245,240,230,0.75)_0%,rgba(192,132,252,0.45)_34%,transparent_68%)]"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <div className="nx-intro-n-wrap flex items-center justify-center">
              <svg
                viewBox="0 0 180 220"
                className="h-[190px] w-[156px] overflow-visible drop-shadow-[0_0_48px_rgba(168,85,247,0.55)] sm:h-[260px] sm:w-[212px]"
              >
                <defs>
                  <linearGradient id="nx-ribbon-left" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stopColor="#3b0764" />
                    <stop offset="48%" stopColor="#6d28d9" />
                    <stop offset="100%" stopColor="#9333ea" />
                  </linearGradient>
                  <linearGradient id="nx-ribbon-right" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" />
                    <stop offset="52%" stopColor="#6d28d9" />
                    <stop offset="100%" stopColor="#2e1065" />
                  </linearGradient>
                  <linearGradient id="nx-ribbon-diag" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#e879f9" />
                    <stop offset="32%" stopColor="#c084fc" />
                    <stop offset="68%" stopColor="#a855f7" />
                    <stop offset="100%" stopColor="#7c3aed" />
                  </linearGradient>
                  <filter id="nx-diag-shadow" x="-30%" y="-15%" width="160%" height="130%">
                    <feDropShadow
                      dx="0"
                      dy="0"
                      stdDeviation="10"
                      floodColor="#05040a"
                      floodOpacity="0.82"
                    />
                  </filter>
                  <clipPath id="nx-n-arc-clip">
                    <path d="M18 14 Q90 22 162 14 L162 206 Q90 194 18 206 Z" />
                  </clipPath>
                </defs>
                <g clipPath="url(#nx-n-arc-clip)">
                  <path
                    className="nx-intro-n-left"
                    d="M22 10 H62 V210 H22 Z"
                    fill="url(#nx-ribbon-left)"
                  />
                  <path
                    className="nx-intro-n-right"
                    d="M118 10 H158 V210 H118 Z"
                    fill="url(#nx-ribbon-right)"
                  />
                  <path
                    className="nx-intro-n-diag"
                    d="M22 10 H64 L158 210 H116 Z"
                    fill="url(#nx-ribbon-diag)"
                    filter="url(#nx-diag-shadow)"
                  />
                </g>
              </svg>
            </div>
          </div>
        </>
      )}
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
