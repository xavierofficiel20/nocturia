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
      <div className="pointer-events-none absolute -top-20 left-1/4 h-72 w-[40rem] rounded-full bg-primary/20 blur-[120px]" />
      <p className="relative text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
        {eyebrow}
      </p>
      <h1 className="relative mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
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
