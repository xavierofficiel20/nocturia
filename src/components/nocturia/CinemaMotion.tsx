import { useEffect, useRef, useState, type ReactNode } from "react";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const CINEMA_EASE = [0.16, 1, 0.3, 1] as const;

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
