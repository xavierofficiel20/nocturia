import type { ReactNode } from "react";
import { CinemaReveal } from "./CinemaMotion";

export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="relative mx-auto max-w-[1440px] px-4 pb-6 pt-20 sm:px-8 sm:pb-7 sm:pt-24 lg:px-10 lg:pt-28">
      <CinemaReveal immediate y={12}>
        <p className="nx-eyebrow text-primary">{eyebrow}</p>
        <h1 className="nx-title-rule mt-2 text-3xl font-medium tracking-tight text-balance sm:text-4xl lg:text-[46px] lg:leading-[1.06]">
          {title}
        </h1>
        {children ? (
          <div className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            {children}
          </div>
        ) : null}
      </CinemaReveal>
    </header>
  );
}

export function ErrorNote({ message }: { message?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.09] bg-surface p-6 text-center text-sm text-muted-foreground sm:p-8">
      Impossible de charger les données AniList pour le moment{message ? ` (${message})` : ""}.
      Réessayez dans un instant.
    </div>
  );
}
