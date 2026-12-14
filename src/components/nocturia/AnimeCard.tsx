import { memo } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Film, Play, Plus } from "lucide-react";
import { episodeCount, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { useProfile } from "@/lib/profiles";
import { useAnimeNote } from "@/lib/anime-notes";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface Props {
  media: Media;
  className?: string;
  rank?: number;
  progress?: { label: string; sub: string; pct: number };
  resumeSeason?: number;
  resumeEpisode?: number;
}

export const AnimeCard = memo(function AnimeCard({
  media,
  className,
  rank,
  progress,
  resumeSeason,
  resumeEpisode,
}: Props) {
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList } = useProfile();
  const { rating: myRating } = useAnimeNote(media.id);

  const score = scoreOf(media);
  const title = titleOf(media, preferences.titleFormat);
  const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? null;
  const inList = watchList.some((entry) => Number(entry.animeId) === Number(media.id));
  const showQuickAdd = Boolean(preferences.quickListButton && activeProfileId && !progress);

  const metaItems = progress
    ? [progress.label, progress.sub]
    : [
        genreLabel(media.genres[0]),
        media.seasonYear,
        preferences.showCardScores && siteConfig.catalogShowAnilistScores && score
          ? `${score}`
          : null,
        myRating ? `Moi ${myRating}/10` : null,
      ].filter(Boolean);

  const handleQuickToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeProfileId) return;
    if (inList) {
      void removeFromWatchList(media.id);
    } else {
      void addToWatchList({
        animeId: media.id,
        title,
        coverImage: cover,
        status: "À voir",
        episode: 0,
        totalEpisodes: episodeCount(media),
        language: preferences.defaultLanguage,
      });
    }
  };

  return (
    <Link
      to="/anime/$id"
      params={{
        id: buildAnimeSlugParam(
          media.id,
          media.title.english || media.title.romaji || media.title.native || title,
        ),
      }}
      search={
        resumeSeason && resumeEpisode
          ? { season: resumeSeason, episode: resumeEpisode }
          : { season: undefined, episode: undefined }
      }
      className={cn(
        "group block min-w-0 outline-hidden transition-transform duration-200 active:scale-[0.985]",
        progress && "nx-privacy-blur",
        className,
      )}
    >
      <div
        className={cn(
          "relative aspect-[2/3] overflow-hidden rounded-2xl bg-surface ring-1 ring-white/[0.09] transition-[transform,box-shadow] duration-200 ease-out group-focus-visible:ring-2 group-focus-visible:ring-ring",
          preferences.hoverPreview && "group-hover:-translate-y-1 group-hover:ring-white/25",
        )}
      >
        {cover ? (
          <img
            src={cover}
            alt={title}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className={cn(
              "h-full w-full object-cover transition-transform duration-300 ease-out",
              preferences.hoverPreview && "group-hover:scale-[1.04]",
            )}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface p-4 text-center">
            <Film className="h-5 w-5 text-muted-foreground/60" />
            <span className="line-clamp-2 text-xs font-medium text-muted-foreground">{title}</span>
          </div>
        )}

        {/* Scrim cinéma mesuré + révélation douce au survol sur desktop */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-70 transition-opacity duration-200 group-hover:opacity-90" />

        {preferences.hoverPreview ? (
          <div className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100 lg:flex">
            <span className="grid h-11 w-11 scale-95 place-items-center rounded-full border border-white/25 bg-black/75 text-white transition-transform duration-200 group-hover:scale-100">
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </span>
          </div>
        ) : null}

        {/* Bouton rapide + / ✓ Ma Liste */}
        {showQuickAdd ? (
          <button
            type="button"
            onClick={handleQuickToggle}
            aria-label={inList ? `Retirer ${title} de ma liste` : `Ajouter ${title} à ma liste`}
            aria-pressed={inList}
            className={cn(
              "absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full border transition-[opacity,background-color,border-color,transform] duration-150 active:scale-90",
              inList
                ? "border-primary/60 bg-primary text-primary-foreground opacity-100"
                : "border-white/20 bg-black/75 text-white opacity-90 hover:border-primary/60 hover:bg-primary/85 lg:opacity-0 lg:group-hover:opacity-100",
            )}
          >
            {inList ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          </button>
        ) : null}

        {/* Numéro d'index éditorial discret */}
        {rank ? (
          <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-2xl font-semibold leading-none tracking-tight text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] tabular-nums">
            {String(rank).padStart(2, "0")}
          </span>
        ) : null}

        {/* Ligne de progression cinéma fine */}
        {progress ? (
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
            <div
              className="h-full bg-primary transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.max(4, progress.pct))}%` }}
            />
          </div>
        ) : null}
      </div>

      <p className="mt-2.5 truncate text-[13.5px] font-semibold leading-snug text-foreground/95 transition-colors group-hover:text-white">
        {title}
      </p>
      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
        {metaItems.join(" · ")}
      </p>
    </Link>
  );
});

export function CardSkeleton() {
  return (
    <div className="min-w-0">
      <div className="aspect-[2/3] animate-pulse rounded-2xl border border-white/[0.06] bg-surface" />
      <div className="mt-2.5 h-3.5 w-3/4 animate-pulse rounded bg-white/[0.08]" />
      <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-white/[0.05]" />
    </div>
  );
}

export function AnimeGrid({
  items,
  loading,
  rankOffset,
}: {
  items: Media[] | undefined;
  loading?: boolean;
  rankOffset?: number;
}) {
  return (
    <div className="anime-grid">
      {loading && !items
        ? Array.from({ length: 18 }, (_, i) => <CardSkeleton key={i} />)
        : items?.map((m, i) => (
            <AnimeCard
              key={m.id}
              media={m}
              {...(rankOffset !== undefined ? { rank: rankOffset + i + 1 } : {})}
            />
          ))}
    </div>
  );
}
