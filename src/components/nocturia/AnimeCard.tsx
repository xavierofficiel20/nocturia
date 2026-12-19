import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { useThemePreferences } from "@/lib/theme";
import { getAllAnimeNotes } from "@/lib/anime-notes";
import { buildAnimeSlugParam } from "@/lib/seo";
import { emitYumeAnimeCardHover } from "@/lib/ai-orb-math";
import {
  computePosterStaggerDelayMs,
  isPosterMotionDisabled,
  type PosterStaggerMode,
} from "@/lib/poster-motion";
import { cn } from "@/lib/utils";

interface CardProps {
  media: Media;
  priority?: boolean;
  rank?: number;
  progress?: { label: string; sub: string; pct: number };
  staggerIndex?: number;
  staggerMode?: PosterStaggerMode;
}

function usePosterEntrance(staggerIndex = 0, staggerMode: PosterStaggerMode = "grid") {
  const { preferences, effectiveHardwareAcceleration } = useThemePreferences();
  const ref = useRef<HTMLAnchorElement>(null);
  const disabled = isPosterMotionDisabled({
    reducedMotion: preferences.reducedMotion,
    cinemaMode: preferences.cinemaMode,
    effectiveHardwareAcceleration,
  });
  const [visible, setVisible] = useState(disabled);
  const delayMs = useMemo(
    () => computePosterStaggerDelayMs(staggerIndex, { mode: staggerMode }),
    [staggerIndex, staggerMode],
  );

  useEffect(() => {
    if (disabled) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    let rafId: number | null = null;
    const reveal = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        setVisible(true);
      });
    };

    const rect = el.getBoundingClientRect();
    const inInitialViewport =
      rect.top < window.innerHeight + 60 &&
      rect.bottom > -60 &&
      rect.left < window.innerWidth + 120 &&
      rect.right > -120;

    if (inInitialViewport) {
      reveal();
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          reveal();
          observer.disconnect();
        }
      },
      { rootMargin: "80px 40px", threshold: 0.04 },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [disabled]);

  return {
    ref,
    className: disabled ? "" : visible ? "nx-poster-enter" : "nx-poster-pending",
    style: !disabled && visible && delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined,
    dataVisible: visible ? "true" : "false",
    delayMs,
  };
}

export const AnimeCard = memo(function AnimeCard({
  media,
  priority,
  rank,
  progress,
  staggerIndex = 0,
  staggerMode = "grid",
}: CardProps) {
  const { preferences } = useThemePreferences();
  const entrance = usePosterEntrance(staggerIndex, staggerMode);
  const title = titleOf(media, preferences.titleFormat);
  const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? "";
  const score = scoreOf(media);
  const firstGenre = media.genres[0] ? genreLabel(media.genres[0]) : null;
  const userRating = useMemo(() => getAllAnimeNotes()[media.id]?.rating ?? 0, [media.id]);

  const metaParts = [
    firstGenre,
    media.seasonYear ? String(media.seasonYear) : null,
    score ? `★ ${score}` : null,
    userRating > 0 ? `Toi ${userRating}/10` : null,
  ].filter(Boolean);

  return (
    <Link
      ref={entrance.ref}
      to="/anime/$id"
      params={{ id: buildAnimeSlugParam(media.id, title) }}
      data-poster-card="true"
      data-poster-visible={entrance.dataVisible}
      data-poster-delay={entrance.delayMs}
      style={entrance.style}
      onMouseEnter={() => {
        emitYumeAnimeCardHover({
          animeId: media.id,
          title,
          averageScore: media.averageScore ?? null,
        });
      }}
      onMouseEnter={() => {
        emitYumeAnimeCardHover({
          animeId: media.id,
          title,
          averageScore: media.averageScore ?? null,
        });
      }}
      className={cn("group block min-w-0 focus-visible:outline-none", entrance.className)}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] shadow-[0_8px_20px_-12px_rgba(0,0,0,0.55)] transition-all duration-300 group-hover:-translate-y-1 group-hover:border-white/25 group-hover:shadow-[0_14px_26px_-14px_rgba(0,0,0,0.72)] group-focus-visible:ring-2 group-focus-visible:ring-primary">
        {cover ? (
          <img
            src={cover}
            alt={title}
            referrerPolicy="no-referrer"
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-xs text-muted-foreground">
            —
          </div>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />

        {rank ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-md tabular-nums">
            #{rank}
          </span>
        ) : null}

        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 grid h-9 w-9 translate-y-1.5 place-items-center rounded-full bg-[#f5f0e6] text-[#111318] opacity-0 shadow-lg transition-all duration-250 group-hover:translate-y-0 group-hover:opacity-100"
        >
          <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
        </span>

        {progress ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-2.5 pb-2 pt-7">
            <p className="font-mono text-[10px] font-medium text-white/90 tabular-nums">
              {progress.label}
            </p>
            <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.max(4, Math.min(100, progress.pct))}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>

      <p className="mt-2.5 line-clamp-1 text-[13.5px] font-semibold tracking-[-0.01em] text-foreground/95 transition-colors group-hover:text-white">
        {title}
      </p>

      {progress ? (
        <p className="mt-0.5 line-clamp-1 font-mono text-[11px] text-muted-foreground tabular-nums">
          {progress.sub}
        </p>
      ) : metaParts.length > 0 ? (
        <p className="mt-0.5 line-clamp-1 font-mono text-[11px] text-muted-foreground/85 tabular-nums">
          {metaParts.join(" · ")}
        </p>
      ) : null}
    </Link>
  );
});

/**
 * Wide 16:9 cinema scene card for Movies & Continue Watching — breaks poster monotony.
 */
export const CinemaLandscapeCard = memo(function CinemaLandscapeCard({
  media,
  subtitle,
  staggerIndex = 0,
}: {
  media: Media;
  subtitle?: string | undefined;
  staggerIndex?: number;
}) {
  const { preferences } = useThemePreferences();
  const entrance = usePosterEntrance(staggerIndex, "rail");
  const title = titleOf(media, preferences.titleFormat);
  const art = media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large ?? "";
  const score = scoreOf(media);
  const firstGenre = media.genres[0] ? genreLabel(media.genres[0]) : null;
  const meta =
    subtitle ??
    [firstGenre, media.seasonYear ? String(media.seasonYear) : null, score ? `★ ${score}` : null]
      .filter(Boolean)
      .join(" · ");

  return (
    <Link
      ref={entrance.ref}
      to="/anime/$id"
      params={{ id: buildAnimeSlugParam(media.id, title) }}
      data-poster-card="true"
      data-poster-visible={entrance.dataVisible}
      data-poster-delay={entrance.delayMs}
      style={entrance.style}
      className={cn("group block min-w-0 focus-visible:outline-none", entrance.className)}
    >
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] shadow-[0_8px_22px_-12px_rgba(0,0,0,0.58)] transition-all duration-300 group-hover:-translate-y-1 group-hover:border-white/25 group-hover:shadow-[0_14px_28px_-14px_rgba(0,0,0,0.74)] group-focus-visible:ring-2 group-focus-visible:ring-primary">
        {art ? (
          <img
            src={art}
            alt={title}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[#f5f0e6] text-[#111318] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100"
        >
          <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
        </span>
        <div className="absolute inset-x-0 bottom-0 p-3.5">
          <p className="line-clamp-1 text-sm font-semibold text-white">{title}</p>
          {meta ? (
            <p className="mt-0.5 line-clamp-1 font-mono text-[11px] text-white/75 tabular-nums">
              {meta}
            </p>
          ) : null}
        </div>
      </div>
    </Link>
  );
});

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse", className)}>
      <div className="aspect-[2/3] rounded-2xl bg-white/[0.06]" />
      <div className="mt-2.5 h-3.5 w-4/5 rounded-full bg-white/[0.06]" />
      <div className="mt-1.5 h-3 w-3/5 rounded-full bg-white/[0.04]" />
    </div>
  );
}

export function AnimeGrid({
  items,
  loading,
  ranked,
  staggerKey,
}: {
  items: Media[];
  loading?: boolean;
  ranked?: boolean;
  staggerKey?: string | undefined;
}) {
  if (loading) {
    return (
      <div className="anime-grid">
        {Array.from({ length: 12 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <div className="anime-grid">
      {items.map((m, i) => (
        <AnimeCard
          key={staggerKey ? `${staggerKey}-${m.id}` : m.id}
          media={m}
          priority={i < 6}
          staggerIndex={i}
          staggerMode="grid"
          {...(ranked ? { rank: i + 1 } : {})}
        />
      ))}
    </div>
  );
}
