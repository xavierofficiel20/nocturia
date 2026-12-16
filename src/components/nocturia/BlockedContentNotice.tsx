import { Link } from "@tanstack/react-router";
import { ArrowLeft, Compass, Info, RotateCcw } from "lucide-react";
import { BLOCKED_CONTENT_COPY } from "@/lib/content-safety";

interface BlockedContentNoticeProps {
  variant?: "page" | "inline";
  query?: string;
  animeId?: number;
  onClear?: () => void;
}

/**
 * Notice sobre en verre dépoli affichée lorsqu'une recherche ou une fiche concerne
 * un titre explicite (+18) absent du catalogue grand public.
 * Aucune suspension ni sanction n'est jamais déclenchée.
 */
export function BlockedContentNotice({
  variant = "page",
  query,
  onClear,
}: BlockedContentNoticeProps) {
  if (variant === "inline") {
    return (
      <div
        role="status"
        data-testid="blocked-content-notice"
        className="nx-liquid-glass-subtle relative mx-auto my-6 max-w-2xl overflow-hidden rounded-3xl px-6 py-8 text-center sm:px-8"
      >
        <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-white/[0.14] bg-white/[0.06] text-foreground">
          <Info className="h-5 w-5 text-primary" />
        </div>
        <p className="mt-4 font-mono text-[11px] tracking-[0.14em] text-primary uppercase">
          {BLOCKED_CONTENT_COPY.eyebrow}
        </p>
        <h3 className="mt-2 font-serif text-xl font-medium tracking-tight text-balance text-foreground sm:text-2xl">
          {BLOCKED_CONTENT_COPY.title}
        </h3>
        <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-muted-foreground">
          {BLOCKED_CONTENT_COPY.message}
        </p>
        {query ? (
          <p className="mt-3 font-mono text-xs text-foreground/75">
            Recherche masquée : « {query} »
          </p>
        ) : null}
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground/85">
          {BLOCKED_CONTENT_COPY.submessage}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onClear ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white px-5 text-xs font-semibold text-[#0b0c10] transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Effacer la recherche
            </button>
          ) : null}
          <Link
            to="/catalogue"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.05] px-5 text-xs font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.1]"
          >
            <Compass className="h-3.5 w-3.5" />
            Parcourir le catalogue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <section
      role="status"
      data-testid="blocked-content-notice"
      className="mx-auto flex min-h-[72vh] max-w-2xl flex-col items-center justify-center px-5 pb-20 pt-32 text-center"
    >
      <div className="nx-liquid-glass relative w-full overflow-hidden rounded-[28px] px-6 py-10 sm:px-10 sm:py-12">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.16] bg-white/[0.07] text-primary">
          <Info className="h-6 w-6" />
        </div>
        <p className="mt-5 font-mono text-[11px] tracking-[0.14em] text-primary uppercase">
          {BLOCKED_CONTENT_COPY.eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-balance text-foreground sm:text-4xl">
          {BLOCKED_CONTENT_COPY.title}
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-foreground/90 sm:text-base">
          {BLOCKED_CONTENT_COPY.message}
        </p>
        <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {BLOCKED_CONTENT_COPY.submessage}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#0b0c10] transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <Compass className="h-4 w-4" />
            Explorer le catalogue
          </Link>
          <Link
            to="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.05] px-6 text-sm font-medium text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.1]"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    </section>
  );
}
