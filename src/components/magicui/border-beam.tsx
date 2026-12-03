"use client";

import { motion, type MotionStyle, type Transition } from "motion/react";

import { cn } from "@/lib/utils";

interface BorderBeamProps {
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  transition?: Transition;
  className?: string;
  style?: React.CSSProperties;
  reverse?: boolean;
  initialOffset?: number;
  borderWidth?: number;
}

export const BorderBeam = ({
  className,
  size = 50,
  delay = 0,
  duration = 6,
  colorFrom = "#ffaa40",
  colorTo = "#9c40ff",
  transition,
  style,
  reverse = false,
  initialOffset = 0,
  borderWidth = 1,
}: BorderBeamProps) => {
  return (
    <motion.div
      className={cn(
        "pointer-events-none absolute inset-0 rounded-[inherit] border-(length:--border-beam-width) border-transparent mask-[linear-gradient(transparent,transparent),linear-gradient(#000,#000)] mask-intersect [mask-clip:padding-box,border-box]",
        className
      )}
      style={
        {
          "--border-beam-width": `${borderWidth}px`,
          ...(style as any),
        } as any
      }
      animate={{
        offset: [initialOffset, initialOffset + 100],
      }}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        repeatType: "reverse",
        ease: "linear",
        times: [0, 0.5, 1],
        ...transition,
      }}
    >
      <linearGradient
        id="border-beam-gradient"
        x1="0%"
        y1="0%"
        x2="100%"
        y2="0%"
      >
        <stop offset="0%" stopColor="transparent" />
        <stop offset="50%" stopColor={colorFrom} />
        <stop offset="100%" stopColor="transparent" />
      </linearGradient>
      <use
        href="#border-beam-gradient"
        style={{ stroke: `url(#border-beam-gradient)` }}
      />
    </motion.div>
  );
};
