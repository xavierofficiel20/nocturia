import { memo } from "react";
import { motion } from "motion/react";
import {
  BookOpen,
  Check,
  CircleAlert,
  Globe,
  Loader2,
  Search,
  Sparkles,
  TrendingUp,
  User,
} from "lucide-react";
import { TextShimmer } from "@/components/ui/text-shimmer";

export interface AiToolStep {
  key: string;
  name: string;
  label: string;
  status: "running" | "done" | "error";
  summary: string;
}

const STEP_ICONS: Record<string, typeof Search> = {
  search_catalogue: Search,
  anime_details: BookOpen,
  trending: TrendingUp,
  web_search: Globe,
  my_account: User,
};

/**
 * Fil d'actions de l'assistant (style 21st.dev agent timeline) :
 * sobre, lisible et sans surcharge de pastilles.
 */
export const AiToolSteps = memo(function AiToolSteps({ steps }: { steps: AiToolStep[] }) {
  if (steps.length === 0) return null;

  return (
    <div className="mb-3 space-y-1.5 border-b border-white/[0.06] pb-3">
      {steps.map((step) => {
        const Icon = STEP_ICONS[step.name] ?? Sparkles;
        const running = step.status === "running";
        const failed = step.status === "error";

        return (
          <motion.div
            key={step.key}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex items-center gap-2 text-[12px]"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
            ) : failed ? (
              <CircleAlert className="h-3.5 w-3.5 shrink-0 text-red-400" />
            ) : (
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                <Check className="h-2.5 w-2.5" />
              </span>
            )}

            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />

            {running ? (
              <TextShimmer className="font-medium">{step.label}</TextShimmer>
            ) : (
              <span
                className={
                  failed ? "font-medium text-red-300" : "font-medium text-muted-foreground"
                }
              >
                {step.label}
              </span>
            )}

            {step.summary ? (
              <span className="truncate text-muted-foreground/65">· {step.summary}</span>
            ) : null}
          </motion.div>
        );
      })}
    </div>
  );
});
