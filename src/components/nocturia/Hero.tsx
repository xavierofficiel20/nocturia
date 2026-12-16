import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, Play, Plus, Star, Volume2, VolumeX } from "lucide-react";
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
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { CINEMA_EASE } from "./CinemaMotion";
import { cn } from "@/lib/utils";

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

export function Hero({
  media,
  featuredList,
}: {
  media: Media | undefined;
  featuredList?: Media[] | undefined;
}) {
  const reel =
    featuredList && featuredList.length > 0 ? featuredList.slice(0, 5) : media ? [media] : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const current = reel[activeIndex] ?? media;

  const { preferences } = useThemePreferences();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList } = useProfile();
  const [muted, setMuted] = useState(true);
  const [showVideo, setShowVideo] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [hovered, setHovered] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const provider = trailerProvider(current?.trailer?.site);
  const trailerId = current?.trailer?.id ?? null;
  const trailerAvailable = Boolean(trailerId && provider);
  const trailerEnabled =
    trailerAvailable && preferences.backgroundTrailers && !preferences.dataSaver;
  const trailerUrl = heroTrailerUrl(current?.trailer ?? null, !muted);
  const videoActive = showVideo && trailerEnabled;
  const inList = Boolean(
    current && watchList.some((entry) => Number(entry.animeId) === Number(current.id)),
  );

  useEffect(() => {
    if (activeIndex >= reel.length && reel.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, reel.length]);

  useEffect(() => {
    if (!preferences.heroAutoRotate || reel.length <= 1 || hovered || preferences.reducedMotion) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((idx) => (idx + 1) % reel.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [hovered, preferences.heroAutoRotate, preferences.reducedMotion, reel.length]);

  useEffect(() => {
    setShowVideo(false);
    setVideoReady(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (trailerEnabled && !reduce) {
      const timer = window.setTimeout(() => setShowVideo(true), 1600);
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

  const bg = current?.bannerImage ?? current?.coverImage.extraLarge ?? null;
  const title = current ? titleOf(current, preferences.titleFormat) : "";
  const score = current ? scoreOf(current) : null;

  const handleToggleList = () => {
    if (!current || !activeProfileId) return;
    if (inList) {
      void removeFromWatchList(current.id);
    } else {
      void addToWatchList({
        animeId: current.id,
        title,
        coverImage: current.coverImage.extraLarge ?? current.coverImage.large ?? null,
        status: "À voir",
        episode: 0,
        totalEpisodes: episodeCount(current),
        language: preferences.defaultLanguage,
      });
    }
  };

  return (
    <section
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="nx-hero-stage relative isolate flex min-h-[560px] items-end overflow-hidden bg-background lg:h-[66vh] lg:min-h-[560px] lg:max-h-[660px]"
    >
      {/* Toile de projection panoramique avec fondu cinéma */}
      <div className="nx-hero-backdrop pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
        {bg ? (
          <img
            key={current?.id ?? "bg"}
            src={bg}
            alt=""
            referrerPolicy="no-referrer"
            fetchPriority="high"
            decoding="async"
            className={cn(
              "absolute inset-0 z-0 h-full w-full scale-[1.02] object-cover object-center transition-opacity duration-500",
              videoReady ? "opacity-0" : "opacity-75",
            )}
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
              className={cn(
                "pointer-events-none select-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-120 transition-opacity duration-700",
                videoReady ? "opacity-90" : "opacity-0",
              )}
            />
          </div>
        ) : null}

        {/* Scrims optiques de salle de cinéma + fondu fluide vers le fond du site */}
        <div className="cinema-vignette absolute inset-0 z-10" />
        <div className="nx-hero-scrim-t absolute inset-0 z-10" />
        <div className="nx-hero-scrim-r absolute inset-0 z-10" />
        <div className="nx-hero-scrim-bottom absolute inset-x-0 bottom-0 z-10 h-56" />
      </div>

      {/* Scène principale Desktop : Éditorial gauche + sélecteur bobine verre compact à droite */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] items-end justify-between gap-8 px-10 pb-12 pt-24">
        {current ? (
          <motion.div
            key={current.id}
            initial={preferences.reducedMotion ? false : { opacity: 0.72, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: CINEMA_EASE }}
            className="max-w-2xl"
          >
            <div className="flex items-center gap-3 font-mono text-xs tracking-[0.16em] text-muted-foreground uppercase">
              <span className="text-primary">
                Séance {String(activeIndex + 1).padStart(2, "0")} /{" "}
                {String(reel.length).padStart(2, "0")}
              </span>
              <span aria-hidden="true">·</span>
              <span>À l'affiche</span>
            </div>

            <h1 className="mt-2.5 font-serif text-4xl font-medium leading-[1.04] tracking-tight text-balance text-foreground lg:text-[46px] xl:text-[52px]">
              {title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums">
              {score ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                  {score}
                </span>
              ) : null}
              {current.seasonYear ? (
                <>
                  {score ? <span aria-hidden="true">/</span> : null}
                  <span>{current.seasonYear}</span>
                </>
              ) : null}
              <span aria-hidden="true">/</span>
              <span>{episodeCount(current)} épisodes</span>
              {current.genres.slice(0, 3).map((g) => (
                <span key={g} className="inline-flex items-center gap-3">
                  <span aria-hidden="true">/</span>
                  <span>{genreLabel(g)}</span>
                </span>
              ))}
            </div>

            <p className="mt-3 line-clamp-2 max-w-xl text-[14.5px] leading-relaxed text-foreground/80">
              {cleanDescription(current.description)}
            </p>

            <div className="mt-5 flex items-center gap-3">
              <Link
                to="/anime/$id"
                params={{
                  id: buildAnimeSlugParam(
                    current.id,
                    current.title.english || current.title.romaji || current.title.native,
                  ),
                }}
                search={{ season: undefined, episode: undefined }}
                className="nx-gradient-btn inline-flex h-11 items-center justify-center gap-2.5 rounded-full px-6 text-sm font-semibold whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                Lancer la séance
              </Link>
              {activeProfileId ? (
                <button
                  type="button"
                  onClick={handleToggleList}
                  aria-pressed={inList}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-black/35 px-5 text-sm font-medium text-foreground whitespace-nowrap backdrop-blur-xl transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.09] active:scale-[0.985]"
                >
                  {inList ? (
                    <Check className="h-4 w-4 text-primary" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {inList ? "Dans ma liste" : "Ma Liste"}
                </button>
              ) : (
                <Link
                  to="/ma-liste"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-black/35 px-5 text-sm font-medium text-foreground whitespace-nowrap backdrop-blur-xl transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.09] active:scale-[0.985]"
                >
                  <Plus className="h-4 w-4" />
                  Ma Liste
                </Link>
              )}
              {showVideo && trailerUrl ? (
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={muted ? "Activer le son" : "Couper le son"}
                  className="grid h-11 w-11 place-items-center rounded-full border border-white/[0.15] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              ) : null}
            </div>
          </motion.div>
        ) : (
          <div className="max-w-2xl space-y-3.5">
            <div className="h-4 w-28 animate-pulse rounded bg-white/10" />
            <div className="h-14 w-full animate-pulse rounded-lg bg-white/10" />
            <div className="h-12 w-4/5 animate-pulse rounded-lg bg-white/10" />
          </div>
        )}

        {/* Sélecteur bobine verre compact (5 titres cliquables) */}
        {reel.length > 1 ? (
          <div
            aria-label="Sélection à l'affiche"
            className="w-72 shrink-0 rounded-2xl border border-white/[0.12] bg-surface/72 p-2.5 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl xl:w-[310px]"
          >
            <div className="mb-2 flex items-center justify-between px-1.5">
              <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                Programme · {reel.length} titres
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => (i - 1 + reel.length) % reel.length)}
                  aria-label="Animé précédent"
                  className="grid h-7 w-7 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-foreground transition-colors hover:border-white/30 hover:bg-white/[0.12] active:scale-95"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => (i + 1) % reel.length)}
                  aria-label="Animé suivant"
                  className="grid h-7 w-7 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-foreground transition-colors hover:border-white/30 hover:bg-white/[0.12] active:scale-95"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              {reel.map((item, idx) => {
                const isSelected = idx === activeIndex;
                const itemTitle = titleOf(item, preferences.titleFormat);
                const itemScore = scoreOf(item);
                const thumb = item.coverImage.large ?? item.coverImage.extraLarge ?? null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Afficher ${itemTitle}`}
                    aria-pressed={isSelected}
                    className={cn(
                      "group flex w-full items-center gap-2.5 rounded-xl border px-2 py-1.5 text-left transition-colors duration-200 outline-hidden focus-visible:ring-2 focus-visible:ring-primary",
                      isSelected
                        ? "nx-shine-border border-white/20 bg-white/[0.09]"
                        : "border-transparent bg-transparent hover:bg-white/[0.05]",
                    )}
                  >
                    <div className="h-10 w-8 shrink-0 overflow-hidden rounded-lg bg-background ring-1 ring-white/10">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-xs font-medium leading-tight transition-colors",
                          isSelected
                            ? "text-foreground"
                            : "text-foreground/75 group-hover:text-foreground",
                        )}
                      >
                        {itemTitle}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                        {itemScore ? <span>★ {itemScore}</span> : null}
                        {item.seasonYear ? (
                          <>
                            {itemScore ? <span aria-hidden="true">·</span> : null}
                            <span>{item.seasonYear}</span>
                          </>
                        ) : null}
                        <span aria-hidden="true">·</span>
                        <span>{episodeCount(item)} ép.</span>
                      </p>
                    </div>
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full transition-colors",
                        isSelected ? "bg-primary" : "bg-white/20 group-hover:bg-white/40",
                      )}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
