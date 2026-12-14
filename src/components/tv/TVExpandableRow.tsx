import { useCallback, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { Media } from "@/lib/anilist";
import { TVExpandableCard, type TVResumeInfo } from "@/components/tv/TVExpandableCard";
import { useTV } from "@/lib/tv-context";

export interface TVRowItem {
  media: Media;
  rank?: number | undefined;
  resume?: TVResumeInfo | undefined;
}

interface TVExpandableRowProps {
  sectionId: string;
  title?: string | undefined;
  eyebrow?: string | undefined;
  items: readonly TVRowItem[];
  seeAllTo?: string | undefined;
  loading?: boolean | undefined;
  onNavigateAway?: (() => void) | undefined;
}

export function TVExpandableRow({
  sectionId,
  title,
  eyebrow,
  items,
  seeAllTo,
  loading,
  onNavigateAway,
}: TVExpandableRowProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const navigate = useNavigate();
  const { playSound } = useTV();

  const handleBlurSection = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const nextTarget = e.relatedTarget;
    if (nextTarget instanceof Node && e.currentTarget.contains(nextTarget)) {
      return;
    }
    setExpandedId(null);
  }, []);

  if (!loading && items.length === 0) return null;

  return (
    <section data-tv-section={sectionId} onBlur={handleBlurSection} className="relative">
      {title ? (
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            {eyebrow ? <p className="font-mono text-xs text-primary">{eyebrow}</p> : null}
            <h2 className="mt-0.5 font-serif text-3xl font-medium tracking-tight text-foreground">
              {title}
            </h2>
          </div>

          {seeAllTo ? (
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id={`${sectionId}-see-all`}
              onClick={() => {
                playSound("select");
                onNavigateAway?.();
                void navigate({ to: seeAllTo as "/" });
              }}
              className="tv-focusable inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-sm font-semibold text-foreground whitespace-nowrap"
            >
              <span>Tout voir</span>
              <ChevronRight className="h-4 w-4 text-primary" />
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="no-scrollbar -mx-2 flex min-h-[346px] items-stretch gap-5 overflow-x-auto px-2 py-2">
        {loading && items.length === 0
          ? Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="h-[346px] w-[196px] shrink-0 animate-pulse rounded-2xl border border-white/[0.06] bg-surface"
              />
            ))
          : items.map((item) => {
              const isExpanded = expandedId === item.media.id;
              return (
                <TVExpandableCard
                  key={`${sectionId}-${item.media.id}`}
                  media={item.media}
                  sectionId={sectionId}
                  expanded={isExpanded}
                  onRequestExpand={() => setExpandedId(item.media.id)}
                  onRequestCollapse={() => setExpandedId(null)}
                  rank={item.rank}
                  resume={item.resume}
                  onNavigateAway={onNavigateAway}
                />
              );
            })}
      </div>
    </section>
  );
}
