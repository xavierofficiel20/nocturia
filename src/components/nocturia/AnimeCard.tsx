import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { cn } from "@/lib/utils";

interface Props {
  media: Media;
  className?: string;
  rank?: number;
  progress?: { label: string; sub: string; pct: number };
  resumeSeason?: number;
  resumeEpisode?: number;
}

export function AnimeCard({
  media,
  className,
  rank,
  progress,
  resumeSeason,
  resumeEpisode,
}: Props) {
  const score = scoreOf(media);
  const title = titleOf(media);
  return (
    <Link
      to="/anime/$id"
      params={{ id: String(media.id) }}
      search={
        resumeSeason && resumeEpisode
          ? { season: resumeSeason, episode: resumeEpisode }
          : { season: undefined, episode: undefined }
      }
      className={cn("group block min-w-0 outline-hidden", className)}
    >
        <div
          className={cn(
            "relative aspect-[2/3] overflow-hidden rounded-xl bg-surface ring-1 ring-line transition duration-300 group-hover:-translate-y-1 group-focus-visible:ring-2 group-focus-visible:ring-ring",
            "group-hover:ring-ring group-hover:glow-primary",
            "card-christmas-hover",
            "data-[christmas]:group-hover:border-amber-400/50 data-[christmas]:group-hover:shadow-[0_0_20px_rgba(251,191,36,0.15)]",
          )}
        >
        {media.coverImage.extraLarge || media.coverImage.large ? (
          <img
            src={media.coverImage.extraLarge ?? media.coverImage.large ?? ""}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : null}
        <div className="absolute inset-0 bg-linear-to-t from-background/70 via-transparent to-transparent" />
        <div className="absolute left-2 top-2 flex gap-1.5">
          {rank ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
              #{rank}
            </span>
          ) : null}
          {progress ? (
            <span className="glass rounded-full px-2 py-0.5 text-[11px] font-semibold">
              {progress.label}
            </span>
          ) : score ? (
            <span
              className={cn(
                "glass inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                "badge-christmas",
                "data-[christmas]:border-amber-400/30 data-[christmas]:shadow-[0_0_8px_rgba(245,158,11,0.2)]",
              )}
            >
              <Star className="h-3 w-3 fill-primary text-primary" />
              {score}
            </span>
          ) : null}
        </div>
        {progress ? (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-foreground/15">
            <div className="h-full bg-primary" style={{ width: `${progress.pct}%` }} />
          </div>
        ) : null}
      </div>
      <p className="mt-2.5 truncate text-sm font-semibold">{title}</p>
      <p className="truncate text-xs text-muted-foreground">
        {progress
          ? progress.sub
          : [genreLabel(media.genres[0]), media.seasonYear].filter(Boolean).join(" · ")}
      </p>
    </Link>
  );
}

export function CardSkeleton() {
  return (
    <div className="min-w-0">
      <div className="aspect-[2/3] animate-pulse rounded-xl bg-surface ring-1 ring-line" />
      <div className="mt-2.5 h-3.5 w-3/4 animate-pulse rounded bg-muted" />
      <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-muted" />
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
