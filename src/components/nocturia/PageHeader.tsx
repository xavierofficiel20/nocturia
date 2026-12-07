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
      <p className="nx-eyebrow relative text-primary">
        {eyebrow}
      </p>
      <h1 className="nx-title-rule relative mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {children ? (
        <div className="nx-lede relative mt-4 max-w-2xl">{children}</div>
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
