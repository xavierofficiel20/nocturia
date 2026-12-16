import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Film, Plus, Star } from "lucide-react";
import { episodeCount, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface HomeFocusRowProps {
  title: string;
  subtitle?: string;
  items: Media[];
  loading?: boolean;
  to?: "/catalogue" | "/saison" | "/populaires";
}

/**
 * Galerie horizontale Focus-Blur inspirée de la référence « Sahara / Deep Desert » :
 * au survol d'une affiche, elle passe au premier plan nette et lumineuse
 * tandis que ses voisines s'effacent légèrement en douceur.
 */
export function HomeFocusRow({
  title,
  subtitle,
  items,
  loading = false,
  to = "/catalogue",
}: HomeFocusRowProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList } = useProfile();

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.78, behavior: "smooth" });
  };

  return (
    <section aria-label={title} className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
      <div className="mb-3.5 flex items-end justify-between gap-4 border-t border-white/[0.08] pt-4">
        <div className="min-w-0">
          <h2 className="font-serif text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to={to}
            className="group inline-flex h-9 items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:text-foreground"
          >
            <span>Tout voir</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label="Défiler vers la gauche"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label="Défiler vers la droite"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={railRef}
        onMouseLeave={() => setHoveredId(null)}
        className="no-scrollbar -mx-2 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-2 pb-2 pt-1"
      >
        {loading && items.length === 0
          ? Array.from({ length: 7 }, (_, i) => (
              <div
                key={i}
                className="aspect-[3/4] w-[192px] shrink-0 animate-pulse rounded-2xl border border-white/[0.07] bg-surface/80 xl:w-[214px]"
              />
            ))
          : items.map((media, idx) => {
              const cardTitle = titleOf(media, preferences.titleFormat);
              const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? null;
              const score = scoreOf(media);
              const inList = watchList.some((entry) => Number(entry.animeId) === Number(media.id));
              const isFocused = hoveredId === media.id;
              const isDimmed =
                hoveredId !== null && hoveredId !== media.id && !preferences.reducedMotion;

              const handleQuickAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
                e.preventDefault();
                e.stopPropagation();
                if (!activeProfileId) return;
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
                <div
                  key={media.id}
                  onMouseEnter={() => setHoveredId(media.id)}
                  onFocus={() => setHoveredId(media.id)}
                  onBlur={() => setHoveredId(null)}
                  className={cn(
                    "group relative aspect-[3/4] w-[192px] shrink-0 snap-start overflow-hidden rounded-2xl bg-surface ring-1 transition-[transform,opacity,filter,box-shadow] duration-200 ease-out xl:w-[214px]",
                    isFocused
                      ? "z-10 scale-[1.03] opacity-100 ring-white/30 shadow-[0_20px_44px_-16px_rgba(0,0,0,0.85)]"
                      : isDimmed
                        ? "scale-[0.985] opacity-60 blur-[1.5px] ring-white/[0.08]"
                        : "opacity-100 ring-white/[0.1]",
                  )}
                >
                  <Link
                    to="/anime/$id"
                    params={{
                      id: buildAnimeSlugParam(
                        media.id,
                        media.title.english ||
                          media.title.romaji ||
                          media.title.native ||
                          cardTitle,
                      ),
                    }}
                    search={{ season: undefined, episode: undefined }}
                    className="block h-full w-full outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    {cover ? (
                      <img
                        src={cover}
                        alt={cardTitle}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface p-4 text-center">
                        <Film className="h-5 w-5 text-muted-foreground/60" />
                        <span className="line-clamp-2 text-xs font-medium text-muted-foreground">
                          {cardTitle}
                        </span>
                      </div>
                    )}

                    {/* Scrim progressif cinéma pour contraster titre & métadonnées */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/32 to-transparent" />

                    {/* Index discret en haut à gauche */}
                    <span className="pointer-events-none absolute left-3 top-2.5 font-mono text-[11px] font-medium text-white/75 tabular-nums drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>

                    {/* Métadonnées propres sans badge pill + titre en bas */}
                    <div className="absolute inset-x-0 bottom-0 p-3.5">
                      <p className="flex items-center gap-1.5 truncate font-mono text-[10.5px] tracking-[0.06em] text-white/75 uppercase tabular-nums">
                        <span>{genreLabel(media.genres[0]) || "Animé"}</span>
                        {siteConfig.catalogShowAnilistScores && score ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-white/95">
                              <Star className="h-2.5 w-2.5 fill-primary text-primary" />
                              {score}
                            </span>
                          </>
                        ) : null}
                        {media.seasonYear ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{media.seasonYear}</span>
                          </>
                        ) : null}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[14.5px] font-semibold leading-snug text-white">
                        {cardTitle}
                      </p>
                    </div>
                  </Link>

                  {/* Bouton rapide + / ✓ */}
                  {activeProfileId ? (
                    <button
                      type="button"
                      onClick={handleQuickAdd}
                      aria-label={
                        inList
                          ? `Retirer ${cardTitle} de ma liste`
                          : `Ajouter ${cardTitle} à ma liste`
                      }
                      aria-pressed={inList}
                      className={cn(
                        "absolute right-2.5 top-2.5 z-10 grid h-8 w-8 place-items-center rounded-full border transition-[opacity,background-color,border-color,transform] duration-150 active:scale-90",
                        inList
                          ? "border-primary/70 bg-primary text-primary-foreground opacity-100"
                          : "border-white/20 bg-black/65 text-white opacity-0 hover:border-primary/60 hover:bg-primary/90 group-hover:opacity-100 group-focus-within:opacity-100",
                      )}
                    >
                      {inList ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                    </button>
                  ) : null}
                </div>
              );
            })}
      </div>
    </section>
  );
}
