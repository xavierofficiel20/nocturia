import { memo } from "react";
import { motion } from "motion/react";
import {
  BookOpen,
  Building2,
  CalendarClock,
  Check,
  CircleAlert,
  Clock,
  Dices,
  Globe,
  Layers,
  Loader2,
  Music,
  Newspaper,
  Palette,
  ScanSearch,
  Search,
  Sparkles,
  Swords,
  TrendingUp,
  User,
  Users,
  Wrench,
} from "lucide-react";
import { TextShimmer } from "@/components/ui/text-shimmer";

export interface AiToolStep {
  key: string;
  name: string;
  label: string;
  status: "waiting" | "running" | "done" | "error";
  summary: string;
}

const STEP_ICONS: Record<string, typeof Search> = {
  search_catalogue: Search,
  anime_details: BookOpen,
  trending: TrendingUp,
  web_search: Globe,
  my_account: User,
  identify_anime_scene: ScanSearch,
  search_anime_themes: Music,
  search_characters: Users,
  search_studios: Building2,
  anime_cross_intel: Layers,
  latest_anime_news: Newspaper,
  plan_marathon: CalendarClock,
  compare_animes: Swords,
  spin_anime_roulette: Dices,
  format_colored_text: Palette,
  open_site_tool: Wrench,
};

/**
 * Fil d'actions de l'assistant (style 21st.dev agent timeline) :
 * sobre, lisible et transparent sur les pauses inter-outils.
 */
export const AiToolSteps = memo(function AiToolSteps({ steps }: { steps: AiToolStep[] }) {
  if (steps.length === 0) return null;

  return (
    <div className="mb-3 space-y-1.5 border-b border-white/[0.06] pb-3">
      {steps.map((step) => {
        const Icon = STEP_ICONS[step.name] ?? Sparkles;
        const waiting = step.status === "waiting";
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
            {waiting ? (
              <Clock className="h-3.5 w-3.5 shrink-0 animate-pulse text-amber-300" />
            ) : running ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
            ) : failed ? (
              <CircleAlert className="h-3.5 w-3.5 shrink-0 text-red-400" />
            ) : (
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                <Check className="h-2.5 w-2.5" />
              </span>
            )}

            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />

            {waiting || running ? (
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
              <span
                className={
                  waiting ? "truncate text-amber-200/80" : "truncate text-muted-foreground/65"
                }
              >
                · {step.summary}
              </span>
            ) : null}
          </motion.div>
        );
      })}
    </div>
  );
});
