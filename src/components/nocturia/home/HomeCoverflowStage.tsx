import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight, Film, Play, Star } from "lucide-react";
import { episodeCount, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { computeCoverflowSlot, wrapIndex } from "@/lib/home-showcase";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface HomeCoverflowStageProps {
  title?: string;
  items: Media[];
}

/**
 * Carrousel Coverflow 3D inspiré de la référence 9 (« Nightshift / Long Player ») :
 * affiche centrale lumineuse encadrée par un Shine Border, pochettes latérales inclinées en 3D,
 * fiche technique tabulaire compacte et pagination par points en dessous.
 */
export function HomeCoverflowStage({
  title = "Notes de référence",
  items,
}: HomeCoverflowStageProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();

  if (items.length === 0) return null;

  const safeIdx = wrapIndex(activeIndex, items.length);
  const active = items[safeIdx]!;
  const activeTitle = titleOf(active, preferences.titleFormat);
  const activeScore = scoreOf(active);
  const activeStudio =
    active.studios?.nodes?.[0]?.name ?? genreLabel(active.genres[0]) ?? "Classique";
  const activeSlug = buildAnimeSlugParam(
    active.id,
    active.title.english || active.title.romaji || active.title.native || activeTitle,
  );

  const step = (delta: number) => setActiveIndex((prev) => wrapIndex(prev + delta, items.length));

  return (
    <section aria-label={title} className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
      <div className="mb-3 flex items-end justify-between gap-4 border-t border-white/[0.08] pt-4">
        <div>
          <h2 className="font-serif text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Les œuvres les mieux notées de la communauté — clique une affiche pour la centrer.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/catalogue"
            className="group inline-flex h-9 items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:text-foreground"
          >
            <span>Explorer tout</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Animé précédent du carrousel"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Animé suivant du carrousel"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-muted-foreground transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-foreground active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scène Coverflow 3D panoramique */}
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-surface/72 px-4 py-6">
        <div
          style={{ perspective: "1100px" }}
          className="relative mx-auto flex h-[278px] w-full max-w-[1160px] items-center justify-center overflow-visible"
        >
          {items.map((media, idx) => {
            const slot = computeCoverflowSlot(idx, safeIdx, items.length, 3);
            if (!slot.visible) return null;
            const mediaTitle = titleOf(media, preferences.titleFormat);
            const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? null;
            const isCenter = slot.offset === 0;
            const slug = buildAnimeSlugParam(
              media.id,
              media.title.english || media.title.romaji || media.title.native || mediaTitle,
            );

            const transformStyle = preferences.reducedMotion
              ? `translate3d(${slot.translateX}px, 0, 0) scale(${slot.scale})`
              : `translate3d(${slot.translateX}px, 0, 0) rotateY(${slot.rotateY}deg) scale(${slot.scale})`;

            const cardContent = (
              <div
                className={cn(
                  "relative h-[248px] w-[184px] overflow-hidden rounded-2xl bg-surface transition-shadow duration-300",
                  isCenter
                    ? "nx-shine-border shadow-[0_26px_64px_-18px_rgba(0,0,0,0.92)] ring-1 ring-white/25"
                    : "ring-1 ring-white/[0.12] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.85)]",
                )}
              >
                {cover ? (
                  <img
                    src={cover}
                    alt={mediaTitle}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-surface">
                    <Film className="h-5 w-5 text-muted-foreground/50" />
                  </div>
                )}
                {!isCenter ? (
                  <div className="pointer-events-none absolute inset-0 bg-black/28 transition-opacity duration-200 hover:opacity-10" />
                ) : null}
              </div>
            );

            return isCenter ? (
              <Link
                key={media.id}
                to="/anime/$id"
                params={{ id: slug }}
                search={{ season: undefined, episode: undefined }}
                aria-label={`Ouvrir ${mediaTitle}`}
                style={{
                  transform: transformStyle,
                  opacity: slot.opacity,
                  zIndex: slot.zIndex,
                }}
                className="absolute transition-[transform,opacity] duration-500 ease-out outline-hidden focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              >
                {cardContent}
              </Link>
            ) : (
              <button
                key={media.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Centrer ${mediaTitle}`}
                style={{
                  transform: transformStyle,
                  opacity: slot.opacity,
                  zIndex: slot.zIndex,
                }}
                className="absolute cursor-pointer transition-[transform,opacity] duration-500 ease-out outline-hidden focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
              >
                {cardContent}
              </button>
            );
          })}
        </div>

        {/* Bloc info centré façon référence 9 (Titre + Sous-titre + 3 lignes tabulaires + Pagination) */}
        <div className="mx-auto mt-3 max-w-md text-center">
          <h3 className="truncate font-serif text-xl font-medium tracking-tight text-foreground">
            {activeTitle}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{activeStudio}</p>

          <dl className="mx-auto mt-3.5 max-w-[260px] space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Année</dt>
              <dd className="font-mono font-medium text-foreground tabular-nums">
                {active.seasonYear ?? "Classique"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Épisodes</dt>
              <dd className="font-mono font-medium text-foreground tabular-nums">
                {episodeCount(active)} ép.
              </dd>
            </div>
            {siteConfig.catalogShowAnilistScores && activeScore ? (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Note</dt>
                <dd className="inline-flex items-center gap-1 font-mono font-medium text-foreground tabular-nums">
                  <Star className="h-3 w-3 fill-primary text-primary" />
                  {activeScore} / 10
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-4 flex items-center justify-center gap-4">
            <Link
              to="/anime/$id"
              params={{ id: activeSlug }}
              search={{ season: undefined, episode: undefined }}
              className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-semibold whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Regarder
            </Link>
          </div>

          {/* Points de pagination */}
          <div
            role="tablist"
            aria-label="Sélection des animés de référence"
            className="mt-4 flex items-center justify-center gap-1.5"
          >
            {items.map((media, idx) => {
              const selected = idx === safeIdx;
              return (
                <button
                  key={media.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Afficher ${titleOf(media, preferences.titleFormat)}`}
                  onClick={() => setActiveIndex(idx)}
                  className={cn(
                    "h-2 rounded-full transition-all duration-200",
                    selected ? "w-5 bg-foreground" : "w-2 bg-white/25 hover:bg-white/45",
                  )}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
