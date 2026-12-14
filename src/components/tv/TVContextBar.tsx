import { useEffect, useState } from "react";
import { SlidersHorizontal, WifiOff } from "lucide-react";
import { useTV } from "@/lib/tv-context";
import { cn } from "@/lib/utils";

export function TVTopStatusCluster() {
  const { settings, isOffline, setQuickMenuOpen } = useTV();
  const [timeStr, setTimeStr] = useState("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    };
    update();
    const id = window.setInterval(update, 15_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      className="pointer-events-none fixed right-0 top-0 z-40 flex items-center gap-3"
      style={{
        paddingTop: `calc(var(--tv-overscan, 16px) + 1.15rem)`,
        paddingRight: `calc(var(--tv-overscan, 16px) + 1.5rem)`,
      }}
    >
      {isOffline ? (
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-950/85 px-3.5 py-2 text-xs font-semibold text-amber-200"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Hors ligne — vérifie ta connexion</span>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setQuickMenuOpen(true)}
        aria-label="Ouvrir le menu rapide TV"
        className={cn(
          "pointer-events-auto flex items-center gap-2 rounded-xl border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground",
          settings.performanceMode ? "bg-[#12121a]" : "bg-[#0d0d14]/80 backdrop-blur-md",
        )}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
        <span className="font-mono text-[11px] text-foreground">M</span>
        <span className="hidden sm:inline">Menu rapide</span>
      </button>

      {settings.showClock && timeStr ? (
        <time
          aria-label="Heure actuelle"
          className={cn(
            "rounded-xl border border-white/[0.09] px-3.5 py-1.5 font-mono text-base font-semibold tracking-tight text-foreground/95 tabular-nums",
            settings.performanceMode ? "bg-[#12121a]" : "bg-[#0d0d14]/80 backdrop-blur-md",
          )}
        >
          {timeStr}
        </time>
      ) : null}
    </div>
  );
}

export function TVContextBar() {
  const { contextHints, settings } = useTV();

  return (
    <div
      aria-label="Aide télécommande"
      className="pointer-events-none fixed bottom-0 left-[82px] right-0 z-40 flex justify-center"
      style={{
        paddingBottom: `calc(var(--tv-overscan, 16px) + 0.65rem)`,
        paddingLeft: "1.5rem",
        paddingRight: "1.5rem",
      }}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border border-white/[0.09] px-5 py-2 text-xs text-muted-foreground shadow-xl",
          settings.performanceMode ? "bg-[#0e0e15]" : "bg-[#0c0c12]/86 backdrop-blur-xl",
        )}
      >
        {contextHints.map((hint, idx) => (
          <span key={`${hint.key}-${hint.label}`} className="inline-flex items-center gap-2">
            {idx > 0 ? (
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
            ) : null}
            <kbd className="rounded-md border border-white/[0.16] bg-white/[0.08] px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
              {hint.key}
            </kbd>
            <span className="font-medium text-foreground/85">{hint.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
