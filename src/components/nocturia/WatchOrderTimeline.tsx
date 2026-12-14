import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, Film, GitBranch, Tv } from "lucide-react";
import { FORMAT_LABELS, type MediaDetail } from "@/lib/anilist";
import { buildFranchiseWatchOrder } from "@/lib/nocturia-pro";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface WatchOrderTimelineProps {
  media: MediaDetail;
}

export function WatchOrderTimeline({ media }: WatchOrderTimelineProps) {
  const { watchList } = useProfile();
  const steps = buildFranchiseWatchOrder(media, watchList);

  if (steps.length <= 1) return null;

  const completedCount = steps.filter((s) => s.userStatus === "Terminés").length;

  return (
    <section
      aria-label="Ordre de visionnage de la franchise"
      className="mx-auto mt-8 max-w-[1440px] px-4 sm:px-8 lg:px-10"
    >
      <div className="rounded-2xl border border-white/[0.09] bg-surface/75 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GitBranch className="h-4 w-4 text-primary" />
            <h2 className="font-serif text-lg font-medium text-foreground">Ordre de visionnage</h2>
          </div>
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {steps.length} entrées · {completedCount}/{steps.length} terminées
          </p>
        </div>

        <ol className="no-scrollbar mt-4 flex items-stretch gap-3 overflow-x-auto pb-1">
          {steps.map((step, index) => {
            const isDone = step.userStatus === "Terminés";
            const isWatching = step.userStatus === "En cours";
            return (
              <li key={step.id} className="flex shrink-0 items-center gap-2">
                <Link
                  to="/anime/$id"
                  params={{ id: buildAnimeSlugParam(step.id, step.title) }}
                  search={{ season: undefined, episode: undefined }}
                  aria-current={step.isCurrent ? "page" : undefined}
                  className={cn(
                    "group flex w-60 flex-col justify-between rounded-xl border p-3.5 transition-colors",
                    step.isCurrent
                      ? "border-primary/60 bg-primary/14 text-foreground"
                      : "border-white/[0.08] bg-background/60 text-foreground/90 hover:border-white/25 hover:bg-background/90",
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={cn(
                            "font-semibold",
                            step.isCurrent ? "text-primary" : "text-foreground/75",
                          )}
                        >
                          {String(index + 1).padStart(2, "0")}.
                        </span>
                        <span>{step.relationLabel}</span>
                      </span>
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <Check className="h-3 w-3" />
                          Vu
                        </span>
                      ) : isWatching ? (
                        <span className="text-primary">Ép. {step.userEpisode}</span>
                      ) : null}
                    </div>

                    <p
                      className={cn(
                        "mt-2 line-clamp-2 text-sm font-semibold leading-snug",
                        step.isCurrent ? "text-foreground" : "group-hover:text-primary",
                      )}
                    >
                      {step.title}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                    {step.format === "MOVIE" ? (
                      <Film className="h-3 w-3 shrink-0" />
                    ) : (
                      <Tv className="h-3 w-3 shrink-0" />
                    )}
                    <span>{FORMAT_LABELS[step.format] ?? step.format}</span>
                    {step.year ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{step.year}</span>
                      </>
                    ) : null}
                    {step.episodes ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{step.episodes} ép.</span>
                      </>
                    ) : null}
                  </div>
                </Link>
                {index < steps.length - 1 ? (
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
