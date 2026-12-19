import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, MessageCircle, Sparkles, X } from "lucide-react";
import { computeOrbGaze, type OrbGazeVector } from "@/lib/ai-orb-math";
import { useThemePreferences } from "@/lib/theme";

export interface ProactiveBubblePayload {
  id: string;
  headline: string;
  message: string;
  ctaLabel?: string;
  animeId?: number | null;
  animeTitle?: string | null;
  animeCover?: string | null;
  prompt?: string;
}

interface OrbCompanionTriggerProps {
  isOpen: boolean;
  isBusy: boolean;
  bubble: ProactiveBubblePayload | null;
  onToggleOpen: () => void;
  onDismissBubble: () => void;
  onOpenAnime?: (animeId: number) => void;
  onAskAboutBubble?: (prompt: string) => void;
}

const DEFAULT_GAZE: OrbGazeVector = {
  eyeX: 0,
  eyeY: 0,
  tiltX: 0,
  tiltY: 0,
  intensity: 0,
  highlightX: 48,
  highlightY: 36,
};

export function OrbCompanionTrigger({
  isOpen,
  isBusy,
  bubble,
  onToggleOpen,
  onDismissBubble,
  onOpenAnime,
  onAskAboutBubble,
}: OrbCompanionTriggerProps) {
  const { preferences } = useThemePreferences();
  const reducedMotion = preferences.reducedMotion === true;

  const buttonRef = useRef<HTMLButtonElement>(null);
  const targetGazeRef = useRef<OrbGazeVector>(DEFAULT_GAZE);
  const currentGazeRef = useRef<OrbGazeVector>(DEFAULT_GAZE);
  const [gaze, setGaze] = useState<OrbGazeVector>(DEFAULT_GAZE);
  const [blinking, setBlinking] = useState(false);
  const [hovered, setHovered] = useState(false);

  // Smooth eye & sphere tracking following mouse pointer across the viewport
  useEffect(() => {
    if (reducedMotion) {
      setGaze(DEFAULT_GAZE);
      return;
    }

    let rafId = 0;
    let running = false;

    const step = () => {
      const cur = currentGazeRef.current;
      const tgt = targetGazeRef.current;
      const lerp = 0.22;

      const next: OrbGazeVector = {
        eyeX: cur.eyeX + (tgt.eyeX - cur.eyeX) * lerp,
        eyeY: cur.eyeY + (tgt.eyeY - cur.eyeY) * lerp,
        tiltX: cur.tiltX + (tgt.tiltX - cur.tiltX) * lerp,
        tiltY: cur.tiltY + (tgt.tiltY - cur.tiltY) * lerp,
        intensity: cur.intensity + (tgt.intensity - cur.intensity) * lerp,
        highlightX: cur.highlightX + (tgt.highlightX - cur.highlightX) * lerp,
        highlightY: cur.highlightY + (tgt.highlightY - cur.highlightY) * lerp,
      };
      currentGazeRef.current = next;
      setGaze(next);

      const delta =
        Math.abs(tgt.eyeX - next.eyeX) +
        Math.abs(tgt.eyeY - next.eyeY) +
        Math.abs(tgt.tiltX - next.tiltX) +
        Math.abs(tgt.tiltY - next.tiltY);

      if (delta > 0.04) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentGazeRef.current = tgt;
        setGaze(tgt);
        running = false;
      }
    };

    const schedule = () => {
      if (!running) {
        running = true;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const el = buttonRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      targetGazeRef.current = computeOrbGaze({
        pointerX: event.clientX,
        pointerY: event.clientY,
        orbCenterX: centerX,
        orbCenterY: centerY,
        maxEyeOffsetPx: 8.5,
        maxTiltDeg: 14,
        influenceRadiusPx: 320,
      });
      schedule();
    };

    const handlePointerLeave = () => {
      targetGazeRef.current = DEFAULT_GAZE;
      schedule();
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handlePointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  // Natural periodic blink
  useEffect(() => {
    if (reducedMotion) return;
    let blinkTimeout = 0;
    let openTimeout = 0;

    const scheduleBlink = () => {
      const delay = 3600 + Math.random() * 4400;
      blinkTimeout = window.setTimeout(() => {
        setBlinking(true);
        openTimeout = window.setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };

    scheduleBlink();
    return () => {
      window.clearTimeout(blinkTimeout);
      window.clearTimeout(openTimeout);
    };
  }, [reducedMotion]);

  const roundedEyeX = Math.round(gaze.eyeX * 100) / 100;
  const roundedEyeY = Math.round(gaze.eyeY * 100) / 100;

  return (
    <div className="fixed bottom-[82px] left-4 z-[55] flex flex-col items-start lg:bottom-6 lg:left-6">
      {/* Bulle proactive de recommandation d'animé */}
      <AnimatePresence>
        {!isOpen && bubble ? (
          <motion.aside
            key={bubble.id}
            data-testid="nocturia-ai-proactive-bubble"
            aria-label="Suggestion de Yume"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="mb-3 w-[min(310px,calc(100vw-2rem))] rounded-[22px] border border-white/18 bg-white/[0.08] p-3.5 text-left text-white/95 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            <div className="flex items-start gap-2.5">
              {bubble.animeCover ? (
                <img
                  src={bubble.animeCover}
                  alt={bubble.animeTitle ?? "Animé conseillé"}
                  className="h-14 w-10 shrink-0 rounded-lg border border-white/15 object-cover shadow-md"
                />
              ) : (
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/[0.08] text-white/80">
                  <Sparkles className="h-4 w-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium text-white/60">{bubble.headline}</p>
                  <button
                    type="button"
                    onClick={onDismissBubble}
                    aria-label="Fermer"
                    className="-mr-1 -mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-white/95">{bubble.message}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {bubble.animeId && onOpenAnime ? (
                    <button
                      type="button"
                      onClick={() => onOpenAnime(bubble.animeId!)}
                      className="inline-flex items-center gap-1 rounded-full border border-white/28 bg-white/[0.22] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/[0.32]"
                    >
                      <span>{bubble.ctaLabel ?? "Voir la fiche"}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      if (bubble.prompt && onAskAboutBubble) {
                        onAskAboutBubble(bubble.prompt);
                      } else {
                        onToggleOpen();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.16] hover:text-white"
                  >
                    <MessageCircle className="h-3 w-3 text-white/70" />
                    <span>En parler</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      {/* Orbe 3D iridescent qui suit la souris + ombre lumineuse violette */}
      <div className="relative flex flex-col items-center">
        <button
          ref={buttonRef}
          type="button"
          data-testid="nocturia-ai-orb-button"
          onClick={onToggleOpen}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Fermer Yume" : "Ouvrir Yume"}
          title="Discuter avec Yume"
          className="group relative grid h-[62px] w-[62px] cursor-pointer place-items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09080f]"
          style={{ perspective: "420px" }}
        >
          {/* Halo extérieur doux */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 rounded-full opacity-75 blur-xl transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background:
                "radial-gradient(circle at 50% 55%, rgba(168,85,247,0.58) 0%, rgba(192,38,211,0.3) 48%, rgba(34,211,238,0.0) 76%)",
            }}
          />

          {/* Sphère 3D principale */}
          <motion.span
            animate={
              reducedMotion
                ? { y: 0, scale: 1 }
                : {
                    y: isOpen ? 0 : [0, -3.5, 0],
                    scale: hovered ? 1.06 : isOpen ? 0.96 : 1,
                  }
            }
            transition={{
              y: { duration: 3.4, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" },
              scale: { type: "spring", stiffness: 360, damping: 24 },
            }}
            className="relative flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-full border border-violet-200/30"
            style={{
              transform: `rotateX(${gaze.tiltX}deg) rotateY(${gaze.tiltY}deg)`,
              transformStyle: "preserve-3d",
              backgroundColor: "#0b0618",
              backgroundImage: `
                radial-gradient(circle at ${gaze.highlightX}% ${gaze.highlightY}%, rgba(56,189,248,0.55) 0%, rgba(139,92,246,0.62) 28%, rgba(91,33,182,0.88) 56%, rgba(20,11,44,0.98) 82%, rgba(9,5,20,1) 100%)
              `,
              boxShadow:
                "inset 0 2px 6px rgba(255,255,255,0.45), inset -7px -10px 18px rgba(217,70,239,0.52), inset 7px 6px 18px rgba(34,211,238,0.34), 0 14px 32px -4px rgba(124,58,237,0.72), 0 4px 16px rgba(0,0,0,0.85)",
            }}
          >
            {/* Reflet irisé magenta bas-droit */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-3 -right-2 h-10 w-10 rounded-full blur-md"
              style={{
                background:
                  "radial-gradient(circle, rgba(232,121,249,0.78) 0%, rgba(139,92,246,0.18) 70%, transparent 100%)",
              }}
            />

            {/* Reflet spéculaire verre haut-gauche */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-1.5 h-4 w-7 -rotate-18 rounded-full opacity-55 blur-[1.5px]"
              style={{
                background:
                  "linear-gradient(180deg, rgba(255,255,255,0.75) 0%, rgba(186,230,253,0.12) 100%)",
              }}
            />

            {/* Anneau d'activité discret quand l'IA réfléchit */}
            {isBusy ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-violet-300/70"
                style={{
                  boxShadow: "inset 0 0 14px rgba(196,181,253,0.6)",
                }}
              />
            ) : null}

            {/* Paire d'yeux lumineux blancs en pilules verticales qui suivent le curseur */}
            <span
              data-testid="nocturia-ai-orb-eyes"
              data-eye-x={String(roundedEyeX)}
              data-eye-y={String(roundedEyeY)}
              className="relative z-10 flex items-center gap-[9px]"
              style={{
                transform: `translate3d(${roundedEyeX}px, ${roundedEyeY}px, 14px)`,
              }}
            >
              {[0, 1].map((eyeIndex) => (
                <span
                  key={eyeIndex}
                  className="block rounded-full bg-white transition-transform duration-100"
                  style={{
                    width: "6.5px",
                    height: isOpen ? "9px" : "15px",
                    transform: blinking ? "scaleY(0.14)" : hovered ? "scaleY(1.08)" : "scaleY(1)",
                    boxShadow: "0 0 10px rgba(255,255,255,0.95), 0 0 18px rgba(196,181,253,0.85)",
                  }}
                />
              ))}
            </span>
          </motion.span>
        </button>

        {/* Ombre elliptique violette au sol sous la sphère */}
        <span
          aria-hidden="true"
          className="pointer-events-none mt-1 h-2.5 w-11 rounded-full blur-[5px]"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(168,85,247,0.72) 0%, rgba(91,33,182,0.28) 60%, transparent 100%)",
          }}
        />
      </div>
    </div>
  );
}
