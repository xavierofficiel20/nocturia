import { cn } from "@/lib/utils";
import { useChristmasTheme } from "@/context/ChristmasThemeContext";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-5 w-5 text-primary", className)} aria-hidden="true">
      <path fill="currentColor" d="M14.5 3.2A9 9 0 1 0 20.8 15a7.2 7.2 0 0 1-6.3-11.8Z" />
      <circle cx="19" cy="5" r="1.6" fill="currentColor" />
    </svg>
  );
}

/* Bonnet de Père Noël en SVG, positionné sur l'angle du logo N */
function SantaHat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("h-4 w-4", className)} aria-hidden="true">
      <path
        d="M10 2 C7 2 5 5 5 8 L10 18 L15 8 C15 5 13 2 10 2 Z"
        fill="#dc2626"
        stroke="#ffffff"
        strokeWidth="1"
      />
      <circle cx="5" cy="8" r="1.5" fill="#ffffff" />
      <path
        d="M5 8 Q7 6 10 6 Q13 6 15 8"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({
  className,
  size = "md",
}: {
  className?: string;
  size?: "md" | "lg";
}) {
  const { mode, isOff } = useChristmasTheme();
  const showHat = mode !== "off";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-extrabold tracking-tight",
        size === "lg" ? "text-3xl" : "text-[15px]",
        className,
      )}
    >
      <LogoMark className={size === "lg" ? "h-8 w-8" : "h-5 w-5"} />
      {showHat && (
        <SantaHat
          className={cn(
            "absolute -top-1 -right-1",
            size === "lg" ? "h-5 w-5" : "h-4 w-4",
          )}
        />
      )}
      Nocturia
    </span>
  );
}
