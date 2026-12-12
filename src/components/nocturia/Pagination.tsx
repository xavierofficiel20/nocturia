import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  lastPage,
  onPage,
}: {
  page: number;
  lastPage: number;
  onPage: (p: number) => void;
}) {
  const last = Math.max(1, Math.min(lastPage, 500));
  if (last <= 1) return null;
  const start = Math.max(1, Math.min(page - 2, last - 4));
  const pages = Array.from({ length: Math.min(5, last) }, (_, i) => start + i);
  const btn =
    "grid h-11 min-w-11 place-items-center rounded-full px-3 text-sm font-semibold tabular-nums transition-all duration-200 active:scale-95";

  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-2 sm:mt-12">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label="Page précédente"
        className={cn(btn, "liquid-glass-pill disabled:opacity-35")}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPage(p)}
          aria-current={p === page ? "page" : undefined}
          className={cn(
            btn,
            p === page
              ? "liquid-accent-btn text-primary-foreground"
              : "liquid-glass-pill text-muted-foreground hover:text-foreground",
          )}
        >
          {p}
        </button>
      ))}
      <button
        type="button"
        disabled={page >= last}
        onClick={() => onPage(page + 1)}
        aria-label="Page suivante"
        className={cn(btn, "liquid-glass-pill disabled:opacity-35")}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
