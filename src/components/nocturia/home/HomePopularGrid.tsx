import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, Film, Plus, Star } from "lucide-react";
import { episodeCount, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface HomePopularGridProps {
  title?: string;
  items: Media[];
  loading?: boolean;
}

/**
 * Grille sombre minimaliste inspirée de la référence 7 (« Accordion / Globe Section / Image Mouse Trail ») :
 * visuel panoramique bord-à-bord en haut + barre de titre épurée et bouton circulaire « + » en bas.
 */
export function HomePopularGrid({
  title = "Les plus suivis",
  items,
  loading = false,
}: HomePopularGridProps) {
  const navigate = useNavigate();
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList } = useProfile();
  const [selectedGenre, setSelectedGenre] = useState<string>("all");

  const genreFilters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of items) {
      for (const g of m.genres.slice(0, 2)) {
        counts.set(g, (counts.get(g) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([g]) => g);
  }, [items]);

  const displayed = useMemo(() => {
    const filtered =
      selectedGenre === "all" ? items : items.filter((m) => m.genres.includes(selectedGenre));
    return filtered.slice(0, 8);
  }, [items, selectedGenre]);

  return (
    <section aria-label={title} className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
      <div className="mb-3.5 flex flex-wrap items-end justify-between gap-3 border-t border-white/[0.08] pt-4">
        <div className="flex flex-wrap items-baseline gap-4">
          <h2 className="font-serif text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            {title}
          </h2>
          {genreFilters.length > 0 ? (
            <div
              role="group"
              aria-label="Filtrer par genre"
              className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-surface/60 p-0.5 backdrop-blur-sm"
            >
              <button
                type="button"
                onClick={() => setSelectedGenre("all")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                  selectedGenre === "all"
                    ? "bg-white/[0.12] text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Tous
              </button>
              {genreFilters.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGenre(g)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                    selectedGenre === g
                      ? "bg-white/[0.12] text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {genreLabel(g)}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <Link
          to="/populaires"
          className="group inline-flex h-9 items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:text-foreground"
        >
          <span>Classement complet</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {loading && displayed.length === 0
          ? Array.from({ length: 8 }, (_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-white/[0.08] bg-surface/70"
              >
                <div className="aspect-[16/10] animate-pulse bg-white/[0.04]" />
                <div className="flex items-center justify-between p-3.5">
                  <div className="h-4 w-32 animate-pulse rounded bg-white/[0.08]" />
                  <div className="h-9 w-9 animate-pulse rounded-full bg-white/[0.06]" />
                </div>
              </div>
            ))
          : displayed.map((media) => {
              const cardTitle = titleOf(media, preferences.titleFormat);
              const art =
                media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large ?? null;
              const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? null;
              const score = scoreOf(media);
              const inList = watchList.some((entry) => Number(entry.animeId) === Number(media.id));
              const slugId = buildAnimeSlugParam(
                media.id,
                media.title.english || media.title.romaji || media.title.native || cardTitle,
              );

              const handleActionClick = (e: React.MouseEvent<HTMLButtonElement>) => {
                e.preventDefault();
                e.stopPropagation();
                if (!activeProfileId) {
                  void navigate({
                    to: "/anime/$id",
                    params: { id: slugId },
                    search: { season: undefined, episode: undefined },
                  });
                  return;
                }
                if (inList) {
                  void removeFromWatchList(media.id);
                } else {
                  void addToWatchList({
                    animeId: media.id,
                    title: cardTitle,
                    coverImage: cover,
                    status: "À voir",
                    episode: 0,
                    totalEpisodes: episodeCount(media),
                    language: preferences.defaultLanguage,
                  });
                }
              };

              return (
                <article
                  key={media.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-surface/86 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-white/25"
                >
                  <Link
                    to="/anime/$id"
                    params={{ id: slugId }}
                    search={{ season: undefined, episode: undefined }}
                    className="relative block aspect-[16/10] w-full overflow-hidden bg-surface outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {art ? (
                      <img
                        src={art}
                        alt={cardTitle}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-surface">
                        <Film className="h-5 w-5 text-muted-foreground/50" />
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface/90 via-transparent to-transparent" />
                  </Link>

                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <Link
                      to="/anime/$id"
                      params={{ id: slugId }}
                      search={{ season: undefined, episode: undefined }}
                      className="min-w-0 flex-1 outline-hidden focus-visible:underline"
                    >
                      <p className="truncate text-[14.5px] font-medium text-foreground transition-colors group-hover:text-primary">
                        {cardTitle}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
                        <span>{genreLabel(media.genres[0]) || "Animé"}</span>
                        {media.seasonYear ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{media.seasonYear}</span>
                          </>
                        ) : null}
                        {siteConfig.catalogShowAnilistScores && score ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-foreground/85">
                              <Star className="h-2.5 w-2.5 fill-primary text-primary" />
                              {score}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </Link>

                    <button
                      type="button"
                      onClick={handleActionClick}
                      aria-label={
                        activeProfileId
                          ? inList
                            ? `Retirer ${cardTitle} de ma liste`
                            : `Ajouter ${cardTitle} à ma liste`
                          : `Ouvrir ${cardTitle}`
                      }
                      aria-pressed={activeProfileId ? inList : undefined}
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-full border transition-colors duration-150 active:scale-90",
                        inList
                          ? "border-primary/70 bg-primary text-primary-foreground"
                          : "border-white/[0.14] bg-white/[0.06] text-foreground hover:border-primary/60 hover:bg-primary/20",
                      )}
                    >
                      {inList ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </button>
                  </div>
                </article>
              );
            })}
      </div>
    </section>
  );
}
