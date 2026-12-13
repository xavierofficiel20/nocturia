import * as React from "react";
import { Square } from "lucide-react";
import type { AiToolStep } from "@/components/ui/ai-tool-steps";
import { cn } from "@/lib/utils";

export interface AiThinkingCardProps {
  activeStep?: AiToolStep | null;
  onStop: () => void;
  className?: string;
}

const SCRAMBLE_CHARS = "abcdeghkmnpqrstuvxyz0123456789#%&=*";

function buildScrambleLine(length: number, seed: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    const idx = (seed * 7 + i * 13 + (i % 5) * 3) % SCRAMBLE_CHARS.length;
    out += SCRAMBLE_CHARS[idx];
  }
  return out;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * Carte d'attente animée affichée pendant que l'assistant rassemble ses outils
 * et prépare la réponse complète.
 */
export function AiThinkingCard({ activeStep, onStop, className }: AiThinkingCardProps) {
  const reduced = usePrefersReducedMotion();
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % 64);
    }, 95);
    return () => window.clearInterval(id);
  }, [reduced]);

  const waiting = activeStep?.status === "waiting";
  const toolRunning = Boolean(
    activeStep && activeStep.status === "running" && activeStep.name !== "analyze",
  );

  const headlinePrefix = waiting
    ? "Courte pause technique avant l'étape suivante"
    : toolRunning && activeStep
      ? `${activeStep.label} dans le catalogue et les sources`
      : "Je rassemble vos informations pour vous répondre";

  const scrambleTail = reduced ? "…" : buildScrambleLine(9, tick);
  const matrixTop = reduced ? "nocturia · préparation" : buildScrambleLine(18, tick + 3);
  const matrixBottom = reduced
    ? "analyse en cours"
    : `(${buildScrambleLine(14, tick + 11)}#${buildScrambleLine(12, tick + 19)}&)`;

  const statusTag = waiting ? "pause 2 s" : toolRunning ? "recherche" : "rédaction";

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/[0.11] bg-[#121218] px-5 py-4 shadow-[0_18px_44px_-24px_rgba(0,0,0,0.85)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] leading-relaxed text-foreground/90">
            <span>{headlinePrefix} </span>
            <span
              aria-hidden="true"
              className="inline-block font-mono text-[13px] tracking-wide text-muted-foreground/75"
            >
              {scrambleTail}
            </span>
          </p>
          {activeStep?.summary ? (
            <p className="mt-1 truncate text-xs text-muted-foreground/80">{activeStep.summary}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="text-xs font-medium text-muted-foreground/80">{statusTag}</span>
          <button
            type="button"
            onClick={onStop}
            aria-label="Arrêter la recherche"
            title="Arrêter la recherche"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.12] bg-white/[0.06] text-foreground/85 transition-colors hover:border-white/25 hover:bg-white/[0.14] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-3 flex flex-col items-center gap-0.5 overflow-hidden font-mono text-[10.5px] leading-tight tracking-wider text-muted-foreground/35 select-none [mask-image:linear-gradient(90deg,transparent,black_18%,black_82%,transparent)]"
      >
        <span className="truncate">{matrixTop}</span>
        <span className="truncate">{matrixBottom}</span>
      </div>
    </div>
  );
}
