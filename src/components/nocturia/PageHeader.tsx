import type { ReactNode } from "react";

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
    <header className="relative mx-auto max-w-[1400px] px-5 pb-8 pt-32 sm:px-10">
      <p className="relative text-[11px] font-semibold uppercase tracking-[0.25em] text-primary">
        {eyebrow}
      </p>
      <h1 className="relative mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {children ? (
        <div className="relative mt-3 max-w-2xl text-muted-foreground">{children}</div>
      ) : null}
    </header>
  );
}

export function ErrorNote({ message }: { message?: string }) {
  return (
    <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
      Impossible de charger les données AniList pour le moment{message ? ` (${message})` : ""}.
      Réessaie dans un instant.
    </div>
  );
}
