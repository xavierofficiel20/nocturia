import { useId } from "react";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function GeminiLogoMark({ className }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn(
        "h-[18px] w-[18px] shrink-0 drop-shadow-[0_0_8px_rgba(155,114,203,0.45)]",
        className,
      )}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="2"
          y1="2"
          x2="22"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="45%" stopColor="#9B72CB" />
          <stop offset="80%" stopColor="#D96570" />
          <stop offset="100%" stopColor="#F2A774" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gradientId})`}
        d="M12 1.5C12.35 7.45 16.55 11.65 22.5 12C16.55 12.35 12.35 16.55 12 22.5C11.65 16.55 7.45 12.35 1.5 12C7.45 11.65 11.65 7.45 12 1.5Z"
      />
    </svg>
  );
}

export function GeminiSiteGlow() {
  const { preferences } = useThemePreferences();

  if (!preferences.geminiGlow) return null;

  return (
    <div aria-hidden="true" data-testid="gemini-site-glow" className="nx-gemini-site-glow">
      <span
        className="absolute inset-x-0 top-0 h-[2px] opacity-85"
        style={{
          background:
            "linear-gradient(90deg, rgba(66,133,244,0.85) 0%, rgba(155,114,203,0.85) 50%, rgba(217,101,112,0.85) 100%)",
        }}
      />
      <span
        className="absolute inset-x-0 bottom-0 h-[2px] opacity-80"
        style={{
          background:
            "linear-gradient(90deg, rgba(242,167,116,0.75) 0%, rgba(217,101,112,0.82) 50%, rgba(66,133,244,0.82) 100%)",
        }}
      />
      <span
        className="absolute inset-y-0 left-0 w-[2px] opacity-75"
        style={{
          background:
            "linear-gradient(180deg, rgba(66,133,244,0.85) 0%, rgba(155,114,203,0.7) 55%, rgba(242,167,116,0.75) 100%)",
        }}
      />
      <span
        className="absolute inset-y-0 right-0 w-[2px] opacity-75"
        style={{
          background:
            "linear-gradient(180deg, rgba(217,101,112,0.85) 0%, rgba(155,114,203,0.7) 55%, rgba(66,133,244,0.8) 100%)",
        }}
      />
    </div>
  );
}
