import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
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
import { shouldMountHeroTrailer } from "@/lib/performance";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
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

  const { preferences, effectiveHardwareAcceleration } = useThemePreferences();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList } = useProfile();
  const [muted, setMuted] = useState(true);
  const [showVideo, setShowVideo] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isHeroVisible, setIsHeroVisible] = useState(true);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const sectionRef = useRef<HTMLElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  const provider = trailerProvider(current?.trailer?.site);
  const trailerId = current?.trailer?.id ?? null;
  const trailerAvailable = Boolean(trailerId && provider);
  const trailerAllowed = shouldMountHeroTrailer({
    trailerAvailable,
    backgroundTrailers: preferences.backgroundTrailers,
    dataSaver: preferences.dataSaver,
    reducedMotion: preferences.reducedMotion,
    hardwareAcceleration: effectiveHardwareAcceleration,
    hasUserInteracted: hasInteracted,
    isHeroVisible,
    isDocumentVisible,
  });
  const trailerUrl = heroTrailerUrl(current?.trailer ?? null, !muted);
  const videoActive = showVideo && trailerAllowed;
  const inList = Boolean(
    current && watchList.some((entry) => Number(entry.animeId) === Number(current.id)),
  );

  useEffect(() => {
    if (hasInteracted) return;
    const markInteracted = () => setHasInteracted(true);
    window.addEventListener("pointermove", markInteracted, { passive: true, once: true });
    window.addEventListener("pointerdown", markInteracted, { passive: true, once: true });
    window.addEventListener("keydown", markInteracted, { passive: true, once: true });
    return () => {
      window.removeEventListener("pointermove", markInteracted);
      window.removeEventListener("pointerdown", markInteracted);
      window.removeEventListener("keydown", markInteracted);
    };
  }, [hasInteracted]);

  useEffect(() => {
    const onVis = () => setIsDocumentVisible(!document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsHeroVisible(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.08 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (activeIndex >= reel.length && reel.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, reel.length]);

  useEffect(() => {
    if (
      !preferences.heroAutoRotate ||
      reel.length <= 1 ||
      hovered ||
      preferences.reducedMotion ||
      !isHeroVisible ||
      !isDocumentVisible
    ) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((idx) => (idx + 1) % reel.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [
    hovered,
    preferences.heroAutoRotate,
    preferences.reducedMotion,
    reel.length,
    isHeroVisible,
    isDocumentVisible,
  ]);

  useEffect(() => {
    setShowVideo(false);
    setVideoReady(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (trailerAllowed && !reduce) {
      const timer = window.setTimeout(() => setShowVideo(true), 1800);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [trailerAllowed, trailerId]);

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
      ref={sectionRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="nx-hero-stage relative isolate flex min-h-[560px] items-end overflow-hidden bg-background lg:h-[66vh] lg:min-h-[560px] lg:max-h-[660px]"
    >
      <div className="nx-hero-backdrop pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
        {bg ? (
          <img
            key={current?.id ?? "bg"}
            src={bg}
            alt=""
            referrerPolicy="no-referrer"
            loading="eager"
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
              loading="lazy"
              allow="autoplay; encrypted-media; picture-in-picture"
              onLoad={() => setVideoReady(true)}
              className={cn(
                "pointer-events-none select-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-120 transition-opacity duration-700",
                videoReady ? "opacity-90" : "opacity-0",
              )}
            />
          </div>
        ) : null}

        <div className="cinema-vignette absolute inset-0 z-10" />
        <div className="nx-hero-scrim-t absolute inset-0 z-10" />
        <div className="nx-hero-scrim-r absolute inset-0 z-10" />
        <div className="nx-hero-scrim-bottom absolute inset-x-0 bottom-0 z-10 h-56" />
      </div>

      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] items-end justify-between gap-8 px-10 pb-12 pt-24">
        {current ? (
          <div
            key={current.id}
            className={cn("max-w-2xl", !preferences.reducedMotion && "nx-hero-enter")}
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
              {videoActive && trailerUrl ? (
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
          </div>
        ) : (
          <div className="max-w-2xl space-y-3.5">
            <div className="h-4 w-28 animate-pulse rounded bg-white/10" />
            <div className="h-14 w-full animate-pulse rounded-lg bg-white/10" />
            <div className="h-12 w-4/5 animate-pulse rounded-lg bg-white/10" />
          </div>
        )}

        {reel.length > 1 ? (
          <div
            aria-label="Sélection à l'affiche"
            className="flex shrink-0 flex-col items-end gap-3 pb-1"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i - 1 + reel.length) % reel.length)}
                aria-label="Animé précédent"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.16] bg-black/35 text-white/85 backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/[0.14] hover:text-white active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i + 1) % reel.length)}
                aria-label="Animé suivant"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.16] bg-black/35 text-white/85 backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/[0.14] hover:text-white active:scale-95"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2" role="group" aria-label="Barres de sélection">
              {reel.map((item, idx) => {
                const isSelected = idx === activeIndex;
                const itemTitle = titleOf(item, preferences.titleFormat);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Afficher ${itemTitle}`}
                    aria-pressed={isSelected}
                    title={itemTitle}
                    className="group flex items-center rounded-full py-2 outline-hidden focus-visible:ring-2 focus-visible:ring-white/80"
                  >
                    <span
                      className={cn(
                        "block h-[3.5px] rounded-full transition-all duration-300",
                        isSelected
                          ? "w-12 bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]"
                          : "w-6 bg-white/32 group-hover:bg-white/65",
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
