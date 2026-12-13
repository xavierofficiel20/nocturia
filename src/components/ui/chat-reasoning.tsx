import * as React from "react";
import { Check, CircleAlert, Clock, Loader2 } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { AiToolStep } from "@/components/ui/ai-tool-steps";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { cn } from "@/lib/utils";

export interface ChatReasoningProps {
  partsInAccordion: AiToolStep[];
  isRunning?: boolean;
  defaultValue?: string;
  className?: string;
}

function renderStepPart(step: AiToolStep, key: string) {
  if (step.name === "analyze") {
    return (
      <p key={key} className="py-1 text-sm leading-relaxed text-muted-foreground">
        {step.status === "done" && step.summary
          ? `${step.label} — ${step.summary}.`
          : step.status === "error" && step.summary
            ? `${step.label} : ${step.summary}`
            : `${step.label}…`}
      </p>
    );
  }

  return (
    <div
      key={key}
      className="flex flex-wrap items-center gap-1.5 py-1 text-sm text-muted-foreground"
    >
      {step.status === "waiting" ? (
        <Clock className="size-3.5 shrink-0 text-amber-300" />
      ) : step.status === "running" ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
      ) : step.status === "error" ? (
        <CircleAlert className="size-3.5 shrink-0 text-red-400" />
      ) : (
        <Check className="size-3.5 shrink-0 text-emerald-400" />
      )}
      <span className={cn(step.status === "error" ? "text-red-300" : "text-foreground/85")}>
        {step.label}
      </span>
      {step.summary ? (
        <span className="text-xs text-muted-foreground/75">· {step.summary}</span>
      ) : null}
    </div>
  );
}

/**
 * Accordéon dépliable affichant le raisonnement et les outils sollicités par l'assistant
 * avec une ligne chronologique verticale inspirée de ChatReasoning.
 */
export const ChatReasoning = React.memo(function ChatReasoning({
  partsInAccordion,
  isRunning = false,
  defaultValue,
  className,
}: ChatReasoningProps) {
  const initialValue = defaultValue ?? (isRunning ? "reasoning" : "");
  const [value, setValue] = React.useState<string>(initialValue);
  const wasRunningRef = React.useRef(isRunning);

  React.useEffect(() => {
    if (defaultValue !== undefined) {
      setValue(defaultValue);
      return;
    }
    if (isRunning && !wasRunningRef.current) {
      setValue("reasoning");
    } else if (!isRunning && wasRunningRef.current) {
      setValue("");
    }
    wasRunningRef.current = isRunning;
  }, [defaultValue, isRunning]);

  if (partsInAccordion.length === 0) return null;

  const hasError = partsInAccordion.some((step) => step.status === "error");
  const toolCount = partsInAccordion.filter((step) => step.name !== "analyze").length;

  return (
    <Accordion
      type="single"
      collapsible
      value={value}
      onValueChange={setValue}
      className={cn("w-full", className)}
    >
      <AccordionItem value="reasoning" className="w-full border-white/[0.08]">
        <AccordionTrigger className="w-full py-2 text-sm font-medium text-muted-foreground hover:no-underline hover:text-foreground/90">
          {isRunning ? (
            <TextShimmer className="text-sm font-medium">Réflexion en cours…</TextShimmer>
          ) : hasError ? (
            <span>Étapes de recherche (interrompues)</span>
          ) : (
            <span>
              Réflexion terminée
              {toolCount > 0
                ? ` · ${toolCount} outil${toolCount > 1 ? "s" : ""} utilisé${toolCount > 1 ? "s" : ""}`
                : ""}
            </span>
          )}
        </AccordionTrigger>
        <AccordionContent className="-mt-1 pb-2 pt-0">
          <div className="flex flex-col gap-0">
            {partsInAccordion.map((part, index) => (
              <div key={part.key} className="flex gap-2.5 pl-1.5">
                <div className="flex flex-col items-center gap-1 pt-2.5 -mb-1">
                  <div
                    className={cn(
                      "h-2 w-2 rounded-full",
                      part.status === "error"
                        ? "bg-red-400/75"
                        : part.status === "waiting"
                          ? "bg-amber-300/75"
                          : part.status === "running"
                            ? "bg-primary"
                            : "bg-muted-foreground/50",
                    )}
                  />
                  <div
                    className={cn(
                      "min-h-0 w-0.5 flex-1 rounded-full bg-white/[0.12]",
                      index === partsInAccordion.length - 1 &&
                        "bg-gradient-to-b from-white/[0.14] to-transparent",
                    )}
                  />
                </div>
                <div className="min-w-0 flex-1">{renderStepPart(part, `step-${part.key}`)}</div>
              </div>
            ))}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
});
