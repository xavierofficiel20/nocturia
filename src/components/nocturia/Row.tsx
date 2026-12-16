import { useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { CardSkeleton } from "./AnimeCard";
import { CinemaReveal } from "./CinemaMotion";

interface Props {
  title: string;
  subtitle?: string | undefined;
  index?: string | undefined;
  action?: ReactNode | undefined;
  to?: "/catalogue" | "/saison" | "/populaires" | "/ma-liste";
  loading?: boolean;
  children: ReactNode;
}

export function Row({ title, subtitle, index, action, to, loading, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.82, behavior: "smooth" });
  };

  return (
    <CinemaReveal className="nx-cv-section mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
      <div className="mb-3.5 flex items-end justify-between gap-4 border-t border-white/[0.08] pt-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-3">
            {index ? (
              <span className="font-mono text-xs text-muted-foreground tabular-nums">{index}</span>
            ) : null}
            <h2 className="font-serif text-xl font-medium tracking-tight text-foreground sm:text-2xl lg:text-[26px]">
              {title}
            </h2>
          </div>
          {subtitle ? (
            <p className="mt-1 truncate text-xs text-muted-foreground sm:text-sm">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {to ? (
            <Link
              to={to}
              className="group inline-flex min-h-[38px] items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:text-foreground sm:text-[13px]"
            >
              <span>Tout voir</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          ) : null}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => scroll(-1)}
              aria-label="Précédent"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              aria-label="Suivant"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={ref}
        className="anime-row no-scrollbar -mx-4 flex scroll-pl-4 snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 pt-1 sm:-mx-2 sm:scroll-pl-2 sm:gap-5 sm:px-2 [&>*]:shrink-0 [&>*]:snap-start"
      >
        {loading ? Array.from({ length: 7 }, (_, i) => <CardSkeleton key={i} />) : children}
      </div>
    </CinemaReveal>
  );
}
