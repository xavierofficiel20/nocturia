import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Play, Plus, Star, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  cleanDescription,
  episodeCount,
  genreLabel,
  scoreOf,
  titleOf,
  type Media,
} from "@/lib/anilist";
import { setTrailerMuted, trailerProvider } from "@/lib/trailers";
import { useThemePreferences } from "@/lib/theme";

const YOUTUBE_EMBED_PARAMS =
  "autoplay=1&mute=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&rel=0&playsinline=1&loop=1";

function heroTrailerUrl(trailer: Media["trailer"], unmuted: boolean): string | null {
  if (!trailer) return null;
  const provider = trailerProvider(trailer.site);
  if (!provider) return null;
  const id = encodeURIComponent(trailer.id);

  if (provider === "youtube") {
    const params = unmuted
      ? YOUTUBE_EMBED_PARAMS.replace("mute=1", "mute=0")
      : YOUTUBE_EMBED_PARAMS;
    return `https://www.youtube-nocookie.com/embed/${id}?${params}&playlist=${id}`;
  }

  const mute = unmuted ? 0 : 1;
  return `https://www.dailymotion.com/embed/video/${id}?autoplay=1&mute=${mute}&controls=0&loop=1&playsinline=1`;
}

export function Hero({ media }: { media: Media | undefined }) {
  const { preferences } = useThemePreferences();
  const [muted, setMuted] = useState(true);
  const [showVideo, setShowVideo] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const provider = trailerProvider(media?.trailer?.site);
  const trailerId = media?.trailer?.id ?? null;
  const trailerAvailable = Boolean(trailerId && provider);
  const trailerEnabled = trailerAvailable && preferences.backgroundTrailers;
  const trailerUrl = heroTrailerUrl(media?.trailer ?? null, !muted);
  const videoActive = showVideo && trailerEnabled;

  useEffect(() => {
    setShowVideo(false);
    setVideoReady(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (trailerEnabled && !reduce) {
      const timer = window.setTimeout(() => setShowVideo(true), 1200);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [trailerEnabled, trailerId]);

  useEffect(() => {
    setVideoReady(false);
  }, [trailerUrl]);

  useEffect(() => {
    setMuted(true);
  }, [trailerId]);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setTrailerMuted(frame.current, provider, next);
  };

  const bg = media?.bannerImage ?? media?.coverImage.extraLarge ?? null;
  const title = media ? titleOf(media) : "";

  return (
    <section className="relative isolate flex min-h-[92vh] items-end overflow-hidden">
      <div className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden bg-background">
        {bg ? (
          <img
            src={bg}
            alt=""
            fetchPriority="high"
            decoding="async"
            className={`absolute inset-0 z-0 h-full w-full scale-105 object-cover ${
              videoReady ? "opacity-0" : "opacity-70"
            }`}
          />
        ) : (
          <div className="absolute inset-0 z-0 h-full w-full animate-pulse bg-surface" />
        )}
        {videoActive && trailerUrl ? (
          <div className="absolute inset-0 z-0 overflow-hidden">
            <iframe
              ref={frame}
              title={`Bande-annonce ${title}`}
              src={trailerUrl}
              allow="autoplay; encrypted-media; picture-in-picture"
              onLoad={() => setVideoReady(true)}
              className={`pointer-events-none select-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-125 ${
                videoReady ? "opacity-100" : "opacity-0"
              }`}
            />
          </div>
        ) : null}
        <div className="absolute inset-0 z-10 bg-linear-to-t from-background/80 via-background/25 to-transparent" />
        <div className="absolute inset-0 z-10 bg-linear-to-r from-background/90 via-background/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 z-10 h-48 bg-linear-to-t from-[var(--background)] via-[var(--background)]/75 to-transparent sm:h-64" />
      </div>

      <div className="relative z-20 mx-auto w-full max-w-[1400px] px-5 pb-24 sm:px-10 sm:pb-28">
        {media ? (
          <div className="max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-700">
            <p className="nx-eyebrow text-primary">
              À la une
            </p>
            <h1 className="nx-title-rule mt-3 text-4xl font-bold leading-[1.02] tracking-tight text-balance sm:text-6xl">
              {title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
              {scoreOf(media) ? (
                <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                  <Star className="h-3.5 w-3.5 fill-primary text-primary" /> {scoreOf(media)}
                </span>
              ) : null}
              {media.seasonYear ? <span>{media.seasonYear}</span> : null}
              <span>{episodeCount(media)} épisodes</span>
              {media.genres.slice(0, 3).map((g) => (
                <span key={g} className="hidden sm:inline">
                  · {genreLabel(g)}
                </span>
              ))}
            </div>
            <p className="mt-5 line-clamp-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {cleanDescription(media.description)}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/anime/$id"
                params={{ id: String(media.id) }}
                search={{ season: undefined, episode: undefined }}
                className="nx-gradient-btn inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110"
              >
                <Play className="h-4 w-4 fill-current" /> Regarder
              </Link>
              <Link
                to="/ma-liste"
                className="glass inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition hover:border-white/25 hover:text-foreground"
              >
                <Plus className="h-4 w-4" /> Ma Liste
              </Link>
            </div>
          </div>
        ) : (
          <div className="max-w-2xl space-y-4">
            <div className="h-6 w-24 animate-pulse rounded-full bg-muted" />
            <div className="h-20 w-full animate-pulse rounded-2xl bg-muted" />
            <div className="h-16 w-4/5 animate-pulse rounded-2xl bg-muted" />
          </div>
        )}
      </div>
      {showVideo && trailerUrl ? (
        <button
          onClick={toggleSound}
          aria-label={muted ? "Activer le son" : "Couper le son"}
          className="glass absolute bottom-20 right-5 z-20 grid h-11 w-11 place-items-center rounded-full transition hover:border-ring sm:right-10"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      ) : null}
    </section>
  );
}
