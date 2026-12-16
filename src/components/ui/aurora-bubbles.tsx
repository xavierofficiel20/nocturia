"use client";

/**
 * PrequelUI Animate — MIT — https://prequeluianimate.terravidhal.me
 * Version GPU-optimisée en CSS pur (zéro Framer Motion, zéro filtre blur plein écran par frame)
 * avec suivi pointeur rAF auto-stoppant et pause automatique hors onglet.
 */

import * as React from "react";

type ClassValue = string | number | null | false | undefined;

function cn(...inputs: ClassValue[]): string {
  return inputs.filter(Boolean).join(" ");
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  return reduced;
}

const DEFAULT_COLORS = ["#6366f1", "#a855f7", "#22d3ee", "#f472b6", "#f59e0b", "#34d399"];

type Blob = {
  left: string;
  top: string;
  size: string;
  duration: number;
  opacity: number;
  animName: string;
};

const BLOBS: Blob[] = [
  {
    left: "18%",
    top: "22%",
    size: "78%",
    duration: 26,
    opacity: 0.72,
    animName: "nx-aurora-drift-0",
  },
  {
    left: "72%",
    top: "30%",
    size: "70%",
    duration: 32,
    opacity: 0.66,
    animName: "nx-aurora-drift-1",
  },
  {
    left: "34%",
    top: "76%",
    size: "82%",
    duration: 36,
    opacity: 0.62,
    animName: "nx-aurora-drift-2",
  },
  {
    left: "82%",
    top: "82%",
    size: "62%",
    duration: 29,
    opacity: 0.68,
    animName: "nx-aurora-drift-3",
  },
  {
    left: "10%",
    top: "86%",
    size: "58%",
    duration: 40,
    opacity: 0.56,
    animName: "nx-aurora-drift-4",
  },
];

export type AuroraBubblesProps = React.ComponentProps<"div"> & {
  colors?: string[];
  speed?: number;
  paused?: boolean;
  interactive?: boolean;
  blur?: number;
  layerOpacity?: number;
  baseColor?: string;
  dotOpacity?: number;
  lightSurface?: boolean;
  trackWindowPointer?: boolean;
};

export function AuroraBubbles({
  colors = DEFAULT_COLORS,
  speed = 1,
  paused = false,
  interactive = true,
  blur: _blur = 60,
  layerOpacity = 1,
  baseColor,
  dotOpacity = 0.16,
  lightSurface = false,
  trackWindowPointer = false,
  className,
  style,
  children,
  onPointerMove,
  onPointerLeave,
  ...props
}: AuroraBubblesProps) {
  const reduce = usePrefersReducedMotion();
  const ref = React.useRef<HTMLDivElement>(null);
  const followerRef = React.useRef<HTMLDivElement>(null);
  const [tabHidden, setTabHidden] = React.useState(false);

  const rate = Math.max(0.1, speed);
  const playing = !reduce && !paused && !tabHidden;

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setTabHidden(document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const palette = React.useMemo(
    () =>
      colors.length > 0
        ? BLOBS.map((blob, index) => ({
            ...blob,
            color: colors[index % colors.length] ?? DEFAULT_COLORS[0]!,
          }))
        : BLOBS.map((blob, index) => ({
            ...blob,
            color: DEFAULT_COLORS[index % DEFAULT_COLORS.length]!,
          })),
    [colors],
  );

  const targetRef = React.useRef({ x: 0, y: 0 });
  const currentRef = React.useRef({ x: 0, y: 0 });
  const rafRef = React.useRef<number | null>(null);

  const scheduleFollow = React.useCallback(() => {
    if (rafRef.current !== null) return;
    const tick = () => {
      const cur = currentRef.current;
      const tgt = targetRef.current;
      cur.x += (tgt.x - cur.x) * 0.1;
      cur.y += (tgt.y - cur.y) * 0.1;

      const node = followerRef.current;
      if (node) {
        node.style.transform = `translate3d(calc(-50% + ${cur.x.toFixed(1)}px), calc(-50% + ${cur.y.toFixed(1)}px), 0)`;
      }

      if (Math.abs(tgt.x - cur.x) > 0.35 || Math.abs(tgt.y - cur.y) > 0.35) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!trackWindowPointer || !interactive || !playing) return;
    const onWinPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetRef.current.x = (event.clientX / w - 0.5) * 90;
      targetRef.current.y = (event.clientY / h - 0.5) * 90;
      scheduleFollow();
    };
    const onWinPointerLeave = () => {
      targetRef.current.x = 0;
      targetRef.current.y = 0;
      scheduleFollow();
    };
    window.addEventListener("pointermove", onWinPointerMove, { passive: true });
    window.addEventListener("pointerleave", onWinPointerLeave, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onWinPointerMove);
      window.removeEventListener("pointerleave", onWinPointerLeave);
    };
  }, [trackWindowPointer, interactive, playing, scheduleFollow]);

  const handleMove = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (trackWindowPointer || !interactive || !playing || event.pointerType === "touch") {
      return;
    }
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    targetRef.current.x = ((event.clientX - rect.left) / rect.width - 0.5) * 90;
    targetRef.current.y = ((event.clientY - rect.top) / rect.height - 0.5) * 90;
    scheduleFollow();
  };

  const handleLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event);
    if (trackWindowPointer) return;
    targetRef.current.x = 0;
    targetRef.current.y = 0;
    scheduleFollow();
  };

  const blendClass = lightSurface ? "mix-blend-multiply" : "mix-blend-screen";

  return (
    <div
      ref={ref}
      data-slot="aurora-bubbles"
      className={cn(
        "relative isolate size-full overflow-hidden bg-[#07070d] [contain:strict]",
        className,
      )}
      style={{
        ...(baseColor ? { backgroundColor: baseColor } : {}),
        ...style,
      }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...props}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[12%] transition-opacity duration-500"
        style={{
          opacity: layerOpacity,
        }}
      >
        {palette.map((blob, index) => (
          <div
            key={index}
            className={cn(
              "nx-aurora-blob absolute rounded-full",
              playing && "will-change-transform",
              blendClass,
            )}
            style={{
              left: blob.left,
              top: blob.top,
              width: blob.size,
              aspectRatio: "1 / 1",
              opacity: blob.opacity,
              background: `radial-gradient(circle at 50% 50%, ${blob.color} 0%, color-mix(in srgb, ${blob.color} 46%, transparent) 30%, color-mix(in srgb, ${blob.color} 12%, transparent) 54%, transparent 72%)`,
              transform: "translate3d(-50%, -50%, 0)",
              animationName: playing ? blob.animName : "none",
              animationDuration: `${(blob.duration / rate).toFixed(2)}s`,
              animationTimingFunction: "ease-in-out",
              animationIterationCount: "infinite",
              animationDirection: "alternate",
              animationPlayState: playing ? "running" : "paused",
            }}
          />
        ))}
        {interactive && playing ? (
          <div
            ref={followerRef}
            className={cn(
              "nx-aurora-blob absolute left-1/2 top-1/2 aspect-square w-[54%] rounded-full opacity-50 will-change-transform",
              blendClass,
            )}
            style={{
              transform: "translate3d(-50%, -50%, 0)",
              background: `radial-gradient(circle at 50% 50%, ${
                palette[palette.length - 1]?.color ?? DEFAULT_COLORS[5]
              } 0%, color-mix(in srgb, ${
                palette[palette.length - 1]?.color ?? DEFAULT_COLORS[5]
              } 35%, transparent) 34%, transparent 70%)`,
            }}
          />
        ) : null}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: lightSurface
            ? "radial-gradient(ellipse at center, transparent 32%, rgba(246,241,231,0.72))"
            : "radial-gradient(ellipse at center, transparent 28%, rgba(4,4,10,0.72))",
        }}
      />
      {dotOpacity > 0 ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [background-size:22px_22px]"
          style={{
            opacity: dotOpacity,
            backgroundImage: lightSurface
              ? "radial-gradient(rgba(30,41,59,0.55) 1px, transparent 1px)"
              : "radial-gradient(rgba(255,255,255,0.8) 1px, transparent 1px)",
          }}
        />
      ) : null}
      {children}
    </div>
  );
}

export default AuroraBubbles;
