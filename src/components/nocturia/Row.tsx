import { useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CardSkeleton } from "./AnimeCard";

interface Props {
  title: string;
  subtitle?: string | undefined;
  action?: ReactNode | undefined;
  to?: "/catalogue" | "/saison" | "/populaires" | "/ma-liste";
  loading?: boolean;
  children: ReactNode;
}

export function Row({ title, subtitle, action, to, loading, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };
  return (
    <section className="mx-auto max-w-[1400px] px-5 sm:px-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="nx-section-title text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
          {subtitle ? (
            <p className="mt-1 truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {to ? (
            <Link
              to={to}
              className="mr-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
            >
              Tout voir →
            </Link>
          ) : null}
          <button
            onClick={() => scroll(-1)}
            aria-label="Précédent"
            className="glass grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => scroll(1)}
            aria-label="Suivant"
            className="glass grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:text-foreground"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        ref={ref}
        className="anime-row no-scrollbar -mx-2 flex snap-x snap-mandatory gap-4 overflow-x-auto px-2 pb-2 pt-1 [&>*]:shrink-0 [&>*]:snap-start"
      >
        {loading ? Array.from({ length: 7 }, (_, i) => <CardSkeleton key={i} />) : children}
      </div>
    </section>
  );
}
