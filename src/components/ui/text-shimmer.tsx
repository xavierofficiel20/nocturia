import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface TextShimmerProps {
  children: string;
  className?: string;
  duration?: number;
  spread?: number;
}

/**
 * Effet TextShimmer (style 21st.dev / motion-primitives) pour les états
 * de réflexion et de recherche de l'assistant IA.
 */
export function TextShimmer({ children, className, duration = 2, spread = 2 }: TextShimmerProps) {
  const dynamicSpread = React.useMemo(
    () => Math.min(Math.max(children.length * spread, 24), 120),
    [children, spread],
  );

  return (
    <motion.span
      className={cn(
        "relative inline-block bg-[length:250%_100%,auto] bg-clip-text text-transparent",
        "[--base-color:var(--muted-foreground)] [--base-gradient-color:var(--foreground)]",
        "[background-repeat:no-repeat,padding-box]",
        className,
      )}
      initial={{ backgroundPosition: "100% center" }}
      animate={{ backgroundPosition: "0% center" }}
      transition={{
        repeat: Infinity,
        duration,
        ease: "linear",
      }}
      style={{
        backgroundImage: `linear-gradient(90deg, transparent calc(50% - ${dynamicSpread}px), var(--base-gradient-color), transparent calc(50% + ${dynamicSpread}px)), linear-gradient(var(--base-color), var(--base-color))`,
      }}
    >
      {children}
    </motion.span>
  );
}
