import * as React from "react";
import { cn } from "@/lib/utils";

export type BorderBeamSize = "sm" | "md" | "lg";
export type BorderBeamTheme = "dark" | "light";
export type BorderBeamColorVariant = "colorful" | "primary" | "mono" | "ocean" | "sunset";

export interface BorderBeamProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Ring thickness and halo intensity. */
  size?: BorderBeamSize;
  /** Surface the beam is drawn on — tunes halo opacity. */
  theme?: BorderBeamTheme;
  /** Colour preset of the travelling beam. */
  colorVariant?: BorderBeamColorVariant;
  /** Corner radius in px, inherited by the beam ring. */
  radius?: number;
  /** Seconds for a full revolution. */
  duration?: number;
  children?: React.ReactNode;
}

const SIZE_STYLES: Record<BorderBeamSize, { ring: number; halo: number }> = {
  sm: { ring: 1, halo: 8 },
  md: { ring: 1.5, halo: 12 },
  lg: { ring: 2, halo: 20 },
};

/** Each preset is a three-stop sweep around the ring. */
const VARIANTS: Record<BorderBeamColorVariant, [string, string, string]> = {
  colorful: ["#f0abfc", "#818cf8", "#22d3ee"],
  primary: [
    "var(--accent-light, #f0abfc)",
    "var(--primary, #818cf8)",
    "var(--accent-deep, #22d3ee)",
  ],
  mono: ["#e5e7eb", "#9ca3af", "#4b5563"],
  ocean: ["#38bdf8", "#0ea5e9", "#6366f1"],
  sunset: ["#fbbf24", "#fb7185", "#a855f7"],
};

const BorderBeam = React.forwardRef<HTMLDivElement, BorderBeamProps>(function BorderBeam(
  {
    size = "md",
    theme = "dark",
    colorVariant = "colorful",
    radius = 20,
    duration = 6,
    className,
    style,
    children,
    ...props
  },
  ref,
) {
  const dims = SIZE_STYLES[size];
  const [c1, c2, c3] = VARIANTS[colorVariant];

  return (
    <div
      ref={ref}
      data-size={size}
      data-theme={theme}
      data-color-variant={colorVariant}
      className={cn("nx-beam", theme === "light" && "nx-beam-light", className)}
      style={
        {
          borderRadius: radius,
          "--nx-beam-ring": `${dims.ring}px`,
          "--nx-beam-glow": `${dims.halo}px`,
          "--nx-beam-duration": `${duration}s`,
          "--nx-beam-c1": c1,
          "--nx-beam-c2": c2,
          "--nx-beam-c3": c3,
          ...style,
        } as React.CSSProperties
      }
      {...props}
    >
      <span aria-hidden="true" className="nx-beam-halo" />
      <span aria-hidden="true" className="nx-beam-ring" />
      <div className="nx-beam-content">{children}</div>
    </div>
  );
});

export { BorderBeam };
export default BorderBeam;
