import type { ReactNode } from "react";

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
      <header className="relative mx-auto max-w-[1440px] px-4 pb-5 pt-24 sm:px-6 sm:pb-6 sm:pt-28 lg:px-10">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-surface px-6 py-7 sm:px-8 sm:py-8">
          <img
            src={artwork}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07070a]/95 via-[#07070a]/80 to-[#07070a]/45"
          />
          <div className="relative z-10 max-w-2xl">
            <p className="nx-eyebrow text-primary">{eyebrow}</p>
            <h1 className="mt-2 font-display text-balance text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl lg:text-[42px] lg:leading-[1.08]">
              {title}
            </h1>
            {children ? (
              <div className="mt-2.5 max-w-xl text-sm leading-relaxed text-white/75">
                {children}
              </div>
            ) : null}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="relative mx-auto max-w-[1440px] px-4 pb-5 pt-24 sm:px-6 sm:pb-6 sm:pt-28 lg:px-10">
      <p className="nx-eyebrow text-primary">{eyebrow}</p>
      <h1 className="mt-2 font-display text-balance text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl lg:text-[42px] lg:leading-[1.08]">
        {title}
      </h1>
      {children ? (
        <div className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {children}
        </div>
      ) : null}
    </header>
  );
}

export function ErrorNote({ message }: { message?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-surface p-6 text-center text-sm text-muted-foreground sm:p-8">
      Impossible de charger les données AniList pour le moment{message ? ` (${message})` : ""}.
      Réessayez dans un instant.
    </div>
  );
}
