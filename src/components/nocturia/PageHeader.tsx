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
    <header className="relative mx-auto max-w-[1440px] px-4 pb-7 pt-20 sm:px-8 sm:pb-9 sm:pt-28 lg:px-10 lg:pt-32">
      <CinemaReveal immediate y={14}>
        <p className="nx-eyebrow text-primary">{eyebrow}</p>
        <h1 className="nx-title-rule mt-2.5 text-3xl font-medium tracking-tight text-balance sm:text-5xl lg:text-[54px] lg:leading-[1.04]">
          {title}
        </h1>
        {children ? <div className="nx-lede mt-4 max-w-2xl">{children}</div> : null}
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
