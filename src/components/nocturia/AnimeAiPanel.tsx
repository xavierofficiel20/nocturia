import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleAlert, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { cleanDescription, titleOf, type MediaDetail } from "@/lib/anilist";
import { fetchAnimeInsight } from "@/lib/ai-client";
import type { AnimeInsight } from "@/lib/ai.insight.types";
import { cn } from "@/lib/utils";

interface Props {
  media: MediaDetail;
  /** Onglet visible : l'analyse est alors chargée sans attendre. */
  active: boolean;
}

const PROVIDER_LABELS: Record<string, string> = {
  nvidia: "NVIDIA Build",
  groq: "Groq",
};

/**
 * Analyse IA d'une fiche animé.
 *
 * Le résumé part en arrière-plan dès l'arrivée sur la fiche (mise en cache
 * serveur 24 h), donc l'onglet est déjà rempli quand on l'ouvre. Un clic sur
 * « Actualiser » force une nouvelle génération.
 */
export function AnimeAiPanel({ media, active }: Props) {
  const [insight, setInsight] = useState<AnimeInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const started = useRef(false);

  const input = useMemo(
    () => ({
      animeId: media.id,
      title: titleOf(media),
      genres: media.genres ?? [],
      synopsis: cleanDescription(media.description),
      episodes: media.episodes,
      year: media.seasonYear,
      score: media.averageScore,
      studio: media.studios?.nodes[0]?.name ?? null,
      format: media.format,
      status: media.status,
    }),
    [media],
  );

  const load = useCallback(
    async (force: boolean) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      setError(null);
      try {
        const result = await fetchAnimeInsight(input, { force });
        setInsight(result);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Analyse indisponible pour le moment.");
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    [input],
  );

  // Préchargement discret : la requête part une fois la page posée.
  useEffect(() => {
    if (started.current) return;
    const delay = active ? 0 : 2200;
    const timer = window.setTimeout(() => {
      started.current = true;
      void load(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [active, load]);

  const providerLabel = insight?.provider
    ? (PROVIDER_LABELS[insight.provider] ?? insight.provider)
    : null;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/70 p-5 sm:p-7">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-background/60">
              <Sparkles className="h-4 w-4 text-primary" />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Analyse de la fiche</h2>
              <p className="text-xs text-muted-foreground">
                {providerLabel
                  ? `Rédigée par ${providerLabel}`
                  : "Résumé préparé à partir des données de la fiche"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition hover:border-ring disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Actualiser
          </button>
        </div>

        {error ? (
          <div className="mt-5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <p className="font-medium">{error}</p>
            <button
              type="button"
              onClick={() => void load(true)}
              className="mt-2 text-xs font-semibold underline underline-offset-4"
            >
              Réessayer
            </button>
          </div>
        ) : null}

        {!insight && !error ? (
          <div className="mt-6 space-y-3" aria-live="polite">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Lecture de la fiche en cours…
            </div>
            <div className="h-5 w-3/4 animate-pulse rounded-full bg-foreground/10" />
            <div className="h-3 w-full animate-pulse rounded-full bg-foreground/10" />
            <div className="h-3 w-11/12 animate-pulse rounded-full bg-foreground/10" />
            <div className="h-3 w-2/3 animate-pulse rounded-full bg-foreground/10" />
          </div>
        ) : null}

        {insight ? (
          <div className="mt-6">
            <p className="text-lg font-semibold leading-snug text-balance sm:text-xl">
              {insight.hook}
            </p>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {insight.summary}
            </p>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {insight.strengths.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Ce qui fonctionne
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {insight.strengths.map((item) => (
                      <li key={item} className="flex gap-2 text-sm">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {insight.caveats.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    À garder en tête
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {insight.caveats.map((item) => (
                      <li key={item} className="flex gap-2 text-sm">
                        <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            {insight.mood.length > 0 ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {insight.mood.map((tag) => (
                  <span
                    key={tag}
                    className={cn(
                      "rounded-full border border-line bg-background/60 px-3 py-1 text-xs font-medium",
                      "text-muted-foreground",
                    )}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}

            {insight.audience ? (
              <p className="mt-5 text-sm">
                <span className="font-semibold">Pour qui ? </span>
                <span className="text-muted-foreground">{insight.audience}</span>
              </p>
            ) : null}

            {insight.similar.length > 0 ? (
              <p className="mt-3 text-sm">
                <span className="font-semibold">Dans la même veine : </span>
                <span className="text-muted-foreground">{insight.similar.join(" · ")}</span>
              </p>
            ) : null}

            <p className="mt-6 border-t border-line pt-3 text-[11px] text-muted-foreground">
              {insight.source === "ai"
                ? "Résumé généré automatiquement à partir de la fiche AniList. Il peut manquer de nuances."
                : "Résumé rédigé localement à partir de la fiche AniList : l'IA n'était pas joignable à cet instant."}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
