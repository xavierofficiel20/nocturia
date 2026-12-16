import type { ReactNode } from "react";
import { CinemaReveal } from "./CinemaMotion";

export function PageHeader({
  eyebrow,
  title,
  artwork,
  children,
}: {
  eyebrow: string;
  title: string;
  artwork?: string;
  children?: ReactNode;
}) {
  if (artwork) {
    return (
      <header className="relative mx-auto max-w-[1440px] px-4 pb-6 pt-20 sm:px-8 sm:pb-7 sm:pt-24 lg:px-10 lg:pt-28">
        <CinemaReveal immediate y={12}>
          <div className="nx-liquid-glass relative overflow-hidden rounded-[26px] px-6 py-7 sm:px-9 sm:py-9 lg:px-11 lg:py-10">
            <img
              src={artwork}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080910]/92 via-[#080910]/76 to-[#080910]/38"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080910]/70 via-transparent to-transparent"
            />
            <div className="relative z-10 max-w-2xl">
              <p className="nx-eyebrow text-primary">{eyebrow}</p>
              <h1 className="nx-title-rule mt-2 text-3xl font-medium tracking-tight text-balance text-white sm:text-4xl lg:text-[46px] lg:leading-[1.06]">
                {title}
              </h1>
              {children ? (
                <div className="mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:text-[15px]">
                  {children}
                </div>
              ) : null}
            </div>
          </div>
        </CinemaReveal>
      </header>
    );
  }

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
    <div className="nx-liquid-glass-subtle rounded-2xl p-6 text-center text-sm text-muted-foreground sm:p-8">
      Impossible de charger les données AniList pour le moment{message ? ` (${message})` : ""}.
      Réessayez dans un instant.
    </div>
  );
}
