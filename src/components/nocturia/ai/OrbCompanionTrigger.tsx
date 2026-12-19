import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, MessageCircle, Sparkles, X } from "lucide-react";
import {
  buildOrbPalette,
  computeOrbGaze,
  getOrbEmotionMeta,
  pickNextOrbEmotion,
  type OrbEmotionId,
  type OrbGazeVector,
} from "@/lib/ai-orb-math";
import { getAuroraPaletteForTheme } from "@/lib/aurora-theme";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { useThemePreferences } from "@/lib/theme";

export interface ProactiveBubblePayload {
  id: string;
  headline: string;
  message: string;
  ctaLabel?: string;
  askLabel?: string;
  dismissLabel?: string;
  hideOpenAnimeCta?: boolean;
  autoSend?: boolean;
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
  onAskAboutBubble?: (prompt: string, options?: { autoSend?: boolean }) => void;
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

function OrbEyes({
  emotion,
  blinking,
  hovered,
  isOpen,
  eyeGlow,
  blushBg,
}: {
  emotion: OrbEmotionId;
  blinking: boolean;
  hovered: boolean;
  isOpen: boolean;
  eyeGlow: string;
  blushBg: string;
}) {
  const primaryGlow = eyeGlow.split(",")[0]?.trim() || "0 0 10px rgba(255,255,255,0.9)";
  const glowStyle = { filter: `drop-shadow(${primaryGlow})` };
  const pillBaseShadow = { boxShadow: eyeGlow };
  const blinkScale = blinking ? "scaleY(0.14)" : hovered ? "scaleY(1.06)" : "scaleY(1)";

  // Blink temporarily overrides open eye shapes (keep wink/sleepy/happy/love smooth)
  if (blinking && emotion !== "wink" && emotion !== "happy") {
    return (
      <span className="flex items-center gap-[9px]">
        {[0, 1].map((idx) => (
          <span
            key={idx}
            className="block rounded-full bg-white transition-transform duration-100"
            style={{
              width: "7px",
              height: "2.5px",
              ...pillBaseShadow,
            }}
          />
        ))}
      </span>
    );
  }

  switch (emotion) {
    case "happy":
      return (
        <svg
          width="30"
          height="16"
          viewBox="0 0 30 16"
          fill="none"
          aria-hidden="true"
          style={glowStyle}
        >
          <path
            d="M3 11.5C4.2 5.8 9.8 5.8 11 11.5"
            stroke="white"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M19 11.5C20.2 5.8 25.8 5.8 27 11.5"
            stroke="white"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case "wink":
      return (
        <span className="flex items-center gap-[8px]">
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "6.5px",
              height: isOpen ? "12px" : "15px",
              transform: blinkScale,
              ...pillBaseShadow,
            }}
          />
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
            style={glowStyle}
          >
            <path
              d="M1.8 7.6C3 3.4 9 3.4 10.2 7.6"
              stroke="white"
              strokeWidth="3.1"
              strokeLinecap="round"
            />
          </svg>
        </span>
      );

    case "surprised":
      return (
        <span className="flex items-center gap-[8px]">
          {[0, 1].map((idx) => (
            <span
              key={idx}
              className="block rounded-full bg-white transition-all duration-150"
              style={{
                width: "9.5px",
                height: "9.5px",
                ...pillBaseShadow,
              }}
            />
          ))}
        </span>
      );

    case "curious":
      return (
        <span className="flex items-center gap-[8px]">
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "7.5px",
              height: "15px",
              transform: "translateY(-1.5px)",
              ...pillBaseShadow,
            }}
          />
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "6px",
              height: "9.5px",
              transform: "translateY(1.5px)",
              ...pillBaseShadow,
            }}
          />
        </span>
      );

    case "shy":
      return (
        <span className="relative flex items-center gap-[8px] translate-y-[2px]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-3.5 top-2.5 h-3 w-5 rounded-full blur-[2px]"
            style={{ background: blushBg }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-3.5 top-2.5 h-3 w-5 rounded-full blur-[2px]"
            style={{ background: blushBg }}
          />
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "5.5px",
              height: "10.5px",
              transform: "rotate(-10deg)",
              ...pillBaseShadow,
            }}
          />
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "5.5px",
              height: "10.5px",
              transform: "rotate(10deg)",
              ...pillBaseShadow,
            }}
          />
        </span>
      );

    case "excited":
      return (
        <svg
          width="32"
          height="18"
          viewBox="0 0 32 18"
          fill="none"
          aria-hidden="true"
          style={glowStyle}
        >
          <path
            d="M7.5 1.5L9.1 6.1L13.7 7.7L9.1 9.3L7.5 13.9L5.9 9.3L1.3 7.7L5.9 6.1L7.5 1.5Z"
            fill="white"
          />
          <path
            d="M24.5 2.5L26 6.6L30.1 8.1L26 9.6L24.5 13.7L23 9.6L18.9 8.1L23 6.6L24.5 2.5Z"
            fill="white"
          />
        </svg>
      );

    case "sleepy":
      return (
        <span className="flex items-center gap-[9px] translate-y-[2px]">
          {[0, 1].map((idx) => (
            <span
              key={idx}
              className="block rounded-full bg-white/95 transition-all duration-200"
              style={{
                width: "8px",
                height: "3.5px",
                transform: idx === 0 ? "rotate(4deg)" : "rotate(-4deg)",
                ...pillBaseShadow,
              }}
            />
          ))}
        </span>
      );

    case "mischievous":
      return (
        <span className="flex items-center gap-[9px]">
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "7px",
              height: "11px",
              transform: "rotate(18deg) skewX(-6deg)",
              ...pillBaseShadow,
            }}
          />
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "7px",
              height: "8px",
              transform: "rotate(-18deg) translateY(1px)",
              ...pillBaseShadow,
            }}
          />
        </span>
      );

    case "love":
      return (
        <svg
          width="32"
          height="16"
          viewBox="0 0 32 16"
          fill="none"
          aria-hidden="true"
          style={glowStyle}
        >
          <path
            d="M7.5 14C7.5 14 2 10.3 2 6.1C2 4 3.6 2.5 5.4 2.5C6.4 2.5 7.1 3 7.5 3.8C7.9 3 8.6 2.5 9.6 2.5C11.4 2.5 13 4 13 6.1C13 10.3 7.5 14 7.5 14Z"
            fill="white"
          />
          <path
            d="M24.5 14C24.5 14 19 10.3 19 6.1C19 4 20.6 2.5 22.4 2.5C23.4 2.5 24.1 3 24.5 3.8C24.9 3 25.6 2.5 26.6 2.5C28.4 2.5 30 4 30 6.1C30 10.3 24.5 14 24.5 14Z"
            fill="white"
          />
        </svg>
      );

    case "focused":
      return (
        <span className="flex items-center gap-[9px]">
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "6.5px",
              height: "12.5px",
              transform: "rotate(12deg)",
              ...pillBaseShadow,
            }}
          />
          <span
            className="block rounded-full bg-white transition-all duration-150"
            style={{
              width: "6.5px",
              height: "12.5px",
              transform: "rotate(-12deg)",
              ...pillBaseShadow,
            }}
          />
        </span>
      );

    default:
      return (
        <span className="flex items-center gap-[9px]">
          {[0, 1].map((eyeIndex) => (
            <span
              key={eyeIndex}
              className="block rounded-full bg-white transition-transform duration-100"
              style={{
                width: "6.5px",
                height: isOpen ? "10px" : "15px",
                transform: blinkScale,
                ...pillBaseShadow,
              }}
            />
          ))}
        </span>
      );
  }
}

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

  const palette = useMemo(() => {
    const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
    const auroraColors = getAuroraPaletteForTheme(preferences.theme, preferences.customAccent);
    return buildOrbPalette(accentHex, auroraColors);
  }, [preferences.theme, preferences.customAccent]);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const targetGazeRef = useRef<OrbGazeVector>(DEFAULT_GAZE);
  const currentGazeRef = useRef<OrbGazeVector>(DEFAULT_GAZE);
  const recentEmotionsRef = useRef<OrbEmotionId[]>([]);
  const lastHoverEmotionRef = useRef<OrbEmotionId>("neutral");
  const [gaze, setGaze] = useState<OrbGazeVector>(DEFAULT_GAZE);
  const [blinking, setBlinking] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [emotion, setEmotion] = useState<OrbEmotionId>("neutral");

  const emotionMeta = useMemo(() => getOrbEmotionMeta(emotion), [emotion]);

  const handleOrbMouseEnter = () => {
    setHovered(true);
    const nextEmotion = pickNextOrbEmotion(lastHoverEmotionRef.current, recentEmotionsRef.current);
    recentEmotionsRef.current = [...recentEmotionsRef.current.slice(-5), nextEmotion];
    lastHoverEmotionRef.current = nextEmotion;
    setEmotion(nextEmotion);
  };

  const handleOrbMouseLeave = () => {
    setHovered(false);
    setEmotion("neutral");
  };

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
            className="mb-3 w-[min(316px,calc(100vw-2rem))] rounded-[22px] border border-white/22 bg-[#0c0d14]/55 p-3.5 text-left text-white/95 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.6)] backdrop-blur-xl [text-shadow:0_1px_6px_rgba(0,0,0,0.45)]"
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
                  {!bubble.hideOpenAnimeCta && bubble.animeId && onOpenAnime ? (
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
                    data-testid="nocturia-ai-bubble-ask"
                    onClick={() => {
                      if (bubble.prompt && onAskAboutBubble) {
                        onAskAboutBubble(bubble.prompt, { autoSend: bubble.autoSend === true });
                      } else {
                        onToggleOpen();
                      }
                    }}
                    className={
                      bubble.hideOpenAnimeCta
                        ? "inline-flex items-center gap-1 rounded-full border border-white/28 bg-white/[0.22] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/[0.32]"
                        : "inline-flex items-center gap-1 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/[0.16] hover:text-white"
                    }
                  >
                    <MessageCircle
                      className={
                        bubble.hideOpenAnimeCta ? "h-3 w-3 text-white/90" : "h-3 w-3 text-white/70"
                      }
                    />
                    <span>{bubble.askLabel ?? "En parler"}</span>
                  </button>
                  {bubble.dismissLabel ? (
                    <button
                      type="button"
                      onClick={onDismissBubble}
                      className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-white/75 transition-colors hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
                    >
                      <span>{bubble.dismissLabel}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      {/* Orbe 3D iridescent qui suit la souris et s'adapte à la couleur des paramètres */}
      <div className="relative flex flex-col items-center">
        <button
          ref={buttonRef}
          type="button"
          data-testid="nocturia-ai-orb-button"
          data-emotion={emotion}
          data-accent-hex={palette.accentHex}
          onClick={onToggleOpen}
          onMouseEnter={handleOrbMouseEnter}
          onMouseLeave={handleOrbMouseLeave}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Fermer Yume" : "Ouvrir Yume"}
          title={`Yume · ${emotionMeta.label}`}
          className="group relative grid h-[62px] w-[62px] cursor-pointer place-items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09080f]"
          style={{
            perspective: "420px",
            ["--tw-ring-color" as string]: palette.focusRingColor,
          }}
        >
          {/* Halo extérieur doux adapté à la couleur choisie */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 rounded-full opacity-75 blur-xl transition-all duration-500 group-hover:opacity-100"
            style={{
              background: palette.haloBg,
            }}
          />

          {/* Enveloppe de flottement et rebond doux au survol */}
          <motion.span
            animate={
              reducedMotion
                ? { y: 0, scale: 1 }
                : {
                    y: isOpen ? 0 : [0, -3.5, 0],
                    scale: hovered ? emotionMeta.bounceScale : isOpen ? 0.96 : 1,
                  }
            }
            transition={{
              y: { duration: 3.4, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" },
              scale: { type: "spring", stiffness: 360, damping: 18 },
            }}
            className="relative block h-[58px] w-[58px]"
          >
            {/* Sphère 3D principale inclinée vers le curseur */}
            <span
              className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border transition-[background-color,border-color,box-shadow,transform] duration-300"
              style={{
                borderColor: palette.borderColor,
                transform: `rotateX(${gaze.tiltX}deg) rotateY(${gaze.tiltY}deg) rotateZ(${emotionMeta.headTiltDeg}deg)`,
                transformStyle: "preserve-3d",
                backgroundColor: palette.coreBg,
                boxShadow: palette.boxShadow,
              }}
            >
              {/* Couche 1 : dégradé conique tournant en continu à l'intérieur */}
              <span
                aria-hidden="true"
                data-testid="nocturia-ai-orb-swirl"
                className="nx-orb-swirl pointer-events-none absolute -inset-3 rounded-full opacity-85"
                style={{
                  background: palette.swirlConicBg,
                }}
              />

              {/* Couche 2 : bulle de couleur mouvante A */}
              <span
                aria-hidden="true"
                className="nx-orb-blob-a pointer-events-none absolute -inset-1 rounded-full blur-[6px]"
                style={{
                  background: palette.blobABg,
                }}
              />

              {/* Couche 3 : bulle de couleur mouvante B */}
              <span
                aria-hidden="true"
                className="nx-orb-blob-b pointer-events-none absolute -inset-1 rounded-full blur-[6px]"
                style={{
                  background: palette.blobBBg,
                }}
              />

              {/* Voile d'éclairage directionnel suivant la souris */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  backgroundImage: palette.sphereGradient(gaze.highlightX, gaze.highlightY),
                  mixBlendMode: "screen",
                  opacity: 0.72,
                }}
              />

              {/* Vignette interne pour préserver la profondeur 3D et le contraste des yeux */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle at 50% 48%, rgba(5,4,12,0.12) 0%, rgba(5,4,12,0.28) 62%, rgba(4,3,10,0.68) 100%)",
                }}
              />

              {/* Reflet irisé bas-droit */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-3 -right-2 h-10 w-10 rounded-full blur-md transition-[background] duration-500"
                style={{
                  background: palette.rimBg,
                }}
              />

              {/* Reflet spéculaire verre haut-gauche */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-1.5 h-4 w-7 -rotate-18 rounded-full opacity-55 blur-[1.5px] transition-[background] duration-500"
                style={{
                  background: palette.specularBg,
                }}
              />

              {/* Anneau d'activité discret quand l'IA réfléchit */}
              {isBusy ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border-2 transition-colors duration-500"
                  style={{
                    borderColor: palette.busyBorderColor,
                    boxShadow: palette.busyGlow,
                  }}
                />
              ) : null}

              {/* Yeux expressifs qui suivent le curseur et changent d'émotion à chaque clic */}
              <span
                data-testid="nocturia-ai-orb-eyes"
                data-emotion={emotion}
                data-eye-x={String(roundedEyeX)}
                data-eye-y={String(roundedEyeY)}
                className="relative z-10 flex items-center justify-center"
                style={{
                  transform: `translate3d(${roundedEyeX}px, ${roundedEyeY}px, 14px)`,
                }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={emotion}
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                    transition={{ duration: reducedMotion ? 0.08 : 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-center"
                  >
                    <OrbEyes
                      emotion={emotion}
                      blinking={blinking}
                      hovered={hovered}
                      isOpen={isOpen}
                      eyeGlow={palette.eyeGlow}
                      blushBg={palette.blushBg}
                    />
                  </motion.span>
                </AnimatePresence>
              </span>
            </span>
          </motion.span>
        </button>

        {/* Ombre elliptique au sol adaptée à la couleur choisie */}
        <span
          aria-hidden="true"
          className="pointer-events-none mt-1 h-2.5 w-11 rounded-full blur-[5px] transition-[background] duration-500"
          style={{
            background: palette.floorShadowBg,
          }}
        />
      </div>
    </div>
  );
}
