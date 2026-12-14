import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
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
      className="nx-hero-stage relative isolate flex min-h-[84vh] items-end overflow-hidden bg-background"
    >
      {/* Toile de projection panoramique avec fondu cinéma */}
      <div className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
        <AnimatePresence mode="wait">
          {bg ? (
            <motion.img
              key={current?.id ?? "bg"}
              src={bg}
              alt=""
              referrerPolicy="no-referrer"
              fetchPriority="high"
              decoding="async"
              initial={{ opacity: 0, scale: 1.07, filter: "blur(8px)" }}
              animate={{
                opacity: videoReady ? 0 : 0.72,
                scale: 1.02,
                filter: "blur(0px)",
              }}
              exit={{ opacity: 0, filter: "blur(6px)" }}
              transition={{ duration: 0.9, ease: CINEMA_EASE }}
              className="absolute inset-0 z-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 z-0 h-full w-full animate-pulse bg-surface" />
          )}
        </AnimatePresence>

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

        {/* Scrims optiques de salle de cinéma + vignettage */}
        <div className="cinema-vignette absolute inset-0 z-10" />
        <div className="nx-hero-scrim-t absolute inset-0 z-10 bg-gradient-to-t from-[#08080a] via-[#08080a]/50 to-[#08080a]/20" />
        <div className="nx-hero-scrim-r absolute inset-0 z-10 bg-gradient-to-r from-[#08080a]/92 via-[#08080a]/45 to-transparent" />
        <div className="nx-hero-scrim-bottom absolute inset-x-0 bottom-0 z-10 h-56 bg-gradient-to-t from-[#08080a] via-[#08080a]/85 to-transparent" />
      </div>

      {/* Scène principale Desktop : Éditorial gauche + barres blanches épurées en bas à droite */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] items-end justify-between gap-12 px-10 pb-20 pt-28">
        <AnimatePresence mode="wait">
          {current ? (
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
              transition={{ duration: 0.65, ease: CINEMA_EASE }}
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

              <h1 className="mt-3.5 font-serif text-4xl font-medium leading-[1.04] tracking-tight text-balance text-foreground lg:text-5xl xl:text-[56px]">
                {title}
              </h1>

              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums">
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

              <p className="mt-4 line-clamp-3 max-w-xl text-[15px] leading-relaxed text-foreground/80">
                {cleanDescription(current.description)}
              </p>

              <div className="mt-7 flex items-center gap-3">
                <Link
                  to="/anime/$id"
                  params={{
                    id: buildAnimeSlugParam(
                      current.id,
                      current.title.english || current.title.romaji || current.title.native,
                    ),
                  }}
                  search={{ season: undefined, episode: undefined }}
                  className="nx-gradient-btn inline-flex h-12 items-center justify-center gap-2.5 rounded-full px-7 text-sm font-semibold whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Lancer la séance
                </Link>
                {activeProfileId ? (
                  <button
                    type="button"
                    onClick={handleToggleList}
                    aria-pressed={inList}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-black/35 px-6 text-sm font-medium text-foreground whitespace-nowrap backdrop-blur-xl transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.09] active:scale-[0.985]"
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
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-black/35 px-6 text-sm font-medium text-foreground whitespace-nowrap backdrop-blur-xl transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.09] active:scale-[0.985]"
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
                    className="grid h-12 w-12 place-items-center rounded-full border border-white/[0.15] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                ) : null}
              </div>
            </motion.div>
          ) : (
            <div className="max-w-2xl space-y-4">
              <div className="h-4 w-28 animate-pulse rounded bg-white/10" />
              <div className="h-16 w-full animate-pulse rounded-lg bg-white/10" />
              <div className="h-14 w-4/5 animate-pulse rounded-lg bg-white/10" />
            </div>
          )}
        </AnimatePresence>

        {/* Barres blanches épurées façon mobile + navigation rapide */}
        {reel.length > 1 ? (
          <div
            aria-label="Sélection à l'affiche"
            className="flex shrink-0 flex-col items-end gap-3.5 pb-1"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i - 1 + reel.length) % reel.length)}
                aria-label="Animé précédent"
                className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.15] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-white/[0.12] active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i + 1) % reel.length)}
                aria-label="Animé suivant"
                className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.15] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-white/[0.12] active:scale-95"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex w-64 items-center gap-2 xl:w-72">
              {reel.map((item, idx) => {
                const isSelected = idx === activeIndex;
                const itemTitle = titleOf(item, preferences.titleFormat);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    title={itemTitle}
                    aria-label={`Afficher ${itemTitle}`}
                    aria-pressed={isSelected}
                    className="group flex-1 py-2 outline-hidden"
                  >
                    <span className="block h-1 w-full overflow-hidden rounded-full bg-white/25 transition-colors group-hover:bg-white/40">
                      <span
                        className={cn(
                          "block h-full rounded-full transition-all duration-300",
                          isSelected
                            ? "w-full bg-white"
                            : idx < activeIndex
                              ? "w-full bg-white/55"
                              : "w-0",
                        )}
                      />
                    </span>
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
