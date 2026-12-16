"use client";

/**
 * PrequelUI Animate — MIT — https://prequeluianimate.terravidhal.me
 * Adapted for Nocturia theme synchronization and window-level ambient tracking.
 */

import * as React from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";

type ClassValue = string | number | null | false | undefined;

function cn(...inputs: ClassValue[]): string {
  return inputs.filter(Boolean).join(" ");
}

const subscribe = () => () => {};

function useHydratedReducedMotion() {
  const reduce = useReducedMotion() ?? false;
  const mounted = React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return mounted ? reduce : false;
}

const DEFAULT_COLORS = ["#6366f1", "#a855f7", "#22d3ee", "#f472b6", "#f59e0b", "#34d399"];

type Blob = {
  left: string;
  top: string;
  size: string;
  color: string;
  x: number[];
  y: number[];
  scale: number[];
  duration: number;
  opacity: number;
};

const BLOBS: Omit<Blob, "color">[] = [
  {
    left: "18%",
    top: "22%",
    size: "78%",
    x: [-26, 26, -26],
    y: [-38, 32, -38],
    scale: [1, 1.12, 1],
    duration: 26,
    opacity: 0.9,
  },
  {
    left: "72%",
    top: "30%",
    size: "70%",
    x: [30, -30, 30],
    y: [24, -30, 24],
    scale: [1.05, 0.9, 1.05],
    duration: 32,
    opacity: 0.82,
  },
  {
    left: "34%",
    top: "76%",
    size: "82%",
    x: [-34, 38, -34],
    y: [20, -24, 20],
    scale: [0.92, 1.14, 0.92],
    duration: 36,
    opacity: 0.78,
  },
  {
    left: "82%",
    top: "82%",
    size: "62%",
    x: [24, -24, 24],
    y: [-20, 26, -20],
    scale: [1.08, 0.94, 1.08],
    duration: 29,
    opacity: 0.86,
  },
  {
    left: "10%",
    top: "86%",
    size: "58%",
    x: [-20, 28, -20],
    y: [-24, 18, -24],
    scale: [1, 1.2, 1],
    duration: 40,
    opacity: 0.72,
  },
];

export type AuroraBubblesProps = React.ComponentProps<"div"> & {
  /** Ordered colours used by the ambient blobs. @default indigo, violet, cyan, pink, amber, emerald */
  colors?: string[];
  /** Multiplier applied to every motion duration. @default 1 */
  speed?: number;
  /** Freeze the blobs in place while keeping the gradient visible. @default false */
  paused?: boolean;
  /** Let one extra blob follow the pointer. @default true */
  interactive?: boolean;
  /** Blur radius in pixels applied to the blob layer. @default 60 */
  blur?: number;
  /** Overall opacity of the blurred aurora layer (0..1). @default 1 */
  layerOpacity?: number;
  /** Optional base canvas color behind the blobs. @default "#07070d" */
  baseColor?: string;
  /** Opacity of the subtle dot grid overlay (0..1). @default 0.16 */
  dotOpacity?: number;
  /** Light surface mode switches blend mode so colors stay soft on cream paper themes. @default false */
  lightSurface?: boolean;
  /** Track pointer passively on window (useful when AuroraBubbles is fixed behind content with pointer-events-none). @default false */
  trackWindowPointer?: boolean;
};

/**
 * A full-bleed ambient background made of slowly drifting, heavily blurred
 * colour fields. The result reads as an aurora or a soft mesh gradient while
 * remaining a lightweight DOM composition.
 */
export function AuroraBubbles({
  colors = DEFAULT_COLORS,
  speed = 1,
  paused = false,
  interactive = true,
  blur = 60,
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
  const reduce = useHydratedReducedMotion();
  const ref = React.useRef<HTMLDivElement>(null);
  const rate = Math.max(0.1, speed);
  const playing = !reduce && !paused;

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const followX = useSpring(mouseX, { stiffness: 70, damping: 20, mass: 0.6 });
  const followY = useSpring(mouseY, { stiffness: 70, damping: 20, mass: 0.6 });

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

  React.useEffect(() => {
    if (!trackWindowPointer || !interactive || reduce || paused) return;
    const onWinPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      mouseX.set((event.clientX / w - 0.5) * 90);
      mouseY.set((event.clientY / h - 0.5) * 90);
    };
    const onWinPointerLeave = () => {
      mouseX.set(0);
      mouseY.set(0);
    };
    window.addEventListener("pointermove", onWinPointerMove, { passive: true });
    window.addEventListener("pointerleave", onWinPointerLeave, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onWinPointerMove);
      window.removeEventListener("pointerleave", onWinPointerLeave);
    };
  }, [trackWindowPointer, interactive, reduce, paused, mouseX, mouseY]);

  const handleMove = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (trackWindowPointer || !interactive || reduce || paused || event.pointerType === "touch") {
      return;
    }
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    mouseX.set(((event.clientX - rect.left) / rect.width - 0.5) * 90);
    mouseY.set(((event.clientY - rect.top) / rect.height - 0.5) * 90);
  };

  const handleLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event);
    if (trackWindowPointer) return;
    mouseX.set(0);
    mouseY.set(0);
  };

  const blendClass = lightSurface ? "mix-blend-multiply" : "mix-blend-screen";

  return (
    <div
      ref={ref}
      data-slot="aurora-bubbles"
      className={cn("relative isolate size-full overflow-hidden bg-[#07070d]", className)}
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
          filter: `blur(${Math.max(0, blur)}px) saturate(145%)`,
        }}
      >
        {palette.map((blob, index) => (
          <motion.div
            key={index}
            className={cn(
              "absolute -translate-x-1/2 -translate-y-1/2 rounded-full will-change-transform",
              blendClass,
            )}
            style={{
              left: blob.left,
              top: blob.top,
              width: blob.size,
              aspectRatio: "1 / 1",
              opacity: blob.opacity,
              background: `radial-gradient(circle at 50% 50%, ${blob.color} 0%, transparent 66%)`,
            }}
            animate={
              playing
                ? {
                    x: blob.x,
                    y: blob.y,
                    scale: blob.scale,
                  }
                : undefined
            }
            transition={
              playing
                ? {
                    duration: blob.duration / rate,
                    ease: "easeInOut",
                    repeat: Infinity,
                    repeatType: "mirror",
                  }
                : undefined
            }
          />
        ))}
        {interactive ? (
          <motion.div
            className={cn(
              "absolute left-1/2 top-1/2 aspect-square w-[54%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 will-change-transform",
              blendClass,
            )}
            style={{
              x: followX,
              y: followY,
              background: `radial-gradient(circle at 50% 50%, ${
                palette[palette.length - 1]?.color ?? DEFAULT_COLORS[5]
              } 0%, transparent 64%)`,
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
