import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Film,
  Info,
  Maximize2,
  Pause,
  Play,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  genreLabel,
  scoreOf,
  titleOf,
  type Media,
} from "@/lib/anilist";
import {
  buildStableTrailerEmbedUrl,
  parseTrailerMessage,
  sendTrailerCommand,
  trailerProvider,
  type TrailerPlaybackState,
} from "@/lib/trailers";
import { useDominantColor } from "@/hooks/useDominantColor";
import { useTV, DEFAULT_TV_HINTS } from "@/lib/tv-context";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { CINEMA_EASE } from "@/components/nocturia/CinemaMotion";
import { cn } from "@/lib/utils";

interface TVHeroTrailerProps {
  featuredSlides: Media[];
  hasTopResume: boolean;
  surpriseLoading: boolean;
  onSurprise: () => void;
}

const SLIDE_DURATION_WITH_TRAILER_MS = 15_000;
const SLIDE_DURATION_STATIC_MS = 10_000;
const TRAILER_START_DELAY_MS = 900;
const TRAILER_READY_FALLBACK_MS = 1_500;

export function TVHeroTrailer({
  featuredSlides,
  hasTopResume,
  surpriseLoading,
  onSurprise,
}: TVHeroTrailerProps) {
  const navigate = useNavigate();
  const {
    settings,
    searchOpen,
    quickMenuOpen,
    screensaverActive,
    playSound,
    pushFocusTrap,
    popFocusTrap,
    setContextHints,
  } = useTV();
  const { preferences } = useThemePreferences();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList } = useProfile();

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroFocused, setHeroFocused] = useState(false);
  const [heroHovered, setHeroHovered] = useState(false);
  const [heroInView, setHeroInView] = useState(true);

  // Trailer state (zero-reload audio & play/pause)
  const [showIframe, setShowIframe] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [playerState, setPlayerState] = useState<TrailerPlaybackState | null>(null);
  const [fallbackReady, setFallbackReady] = useState(false);
  const [muted, setMuted] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [theaterPaused, setTheaterPaused] = useState(false);
  const [theaterMuted, setTheaterMuted] = useState(false);

  // Animated progress bar value (0..100)
  const [slideProgress, setSlideProgress] = useState(0);

  const stageRef = useRef<HTMLElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const theaterFrameRef = useRef<HTMLIFrameElement>(null);
  const theaterTriggerRef = useRef<HTMLButtonElement>(null);

  const safeIndex = featuredSlides.length > 0 ? heroIndex % featuredSlides.length : 0;
  const hero = featuredSlides[safeIndex] ?? null;

  const heroTitle = hero ? titleOf(hero, preferences.titleFormat) : "Nocturia Salon TV";
  const heroCover = hero?.coverImage.extraLarge ?? hero?.coverImage.large ?? null;
  const heroBanner = hero?.bannerImage ?? heroCover;
  const heroScore = hero ? scoreOf(hero) : null;
  const heroPalette = useDominantColor(heroCover, hero?.coverImage.color, hero?.id ?? "hero", true);
  const heroInList = hero ? watchList.some((w) => Number(w.animeId) === Number(hero.id)) : false;

  const provider = trailerProvider(hero?.trailer?.site);
  const trailerId = hero?.trailer?.id ?? null;
  const trailerAvailable = Boolean(trailerId && provider);
  const backgroundTrailerAllowed =
    trailerAvailable &&
    preferences.backgroundTrailers &&
    !preferences.dataSaver &&
    !settings.performanceMode;

  const origin = typeof window !== "undefined" ? window.location.origin : undefined;

  // Strictly stable URL per trailerId — toggling sound NEVER reloads the iframe!
  const stableBgTrailerUrl = useMemo(() => {
    if (!hero?.trailer || !backgroundTrailerAllowed) return null;
    return buildStableTrailerEmbedUrl(hero.trailer, {
      muted: true,
      controls: false,
      ...(origin ? { origin } : {}),
    });
  }, [hero?.trailer, backgroundTrailerAllowed, origin]);

  const theaterTrailerUrl = useMemo(() => {
    if (!hero?.trailer || !theaterOpen) return null;
    return buildStableTrailerEmbedUrl(hero.trailer, {
      muted: false,
      controls: false,
      loop: false,
      ...(origin ? { origin } : {}),
    });
  }, [hero?.trailer, theaterOpen, origin]);

  const overlayBlocking = searchOpen || quickMenuOpen || screensaverActive || theaterOpen;

  // Keep slide index within bounds when data refreshes
  useEffect(() => {
    if (heroIndex >= featuredSlides.length && featuredSlides.length > 0) {
      setHeroIndex(0);
    }
  }, [heroIndex, featuredSlides.length]);

  // Observe whether the Hero is in the viewport so we auto-pause when scrolling down
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setHeroInView(entry.intersectionRatio >= 0.35);
      },
      { threshold: [0, 0.35, 0.7] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset trailer states on slide change and mount iframe after a crisp beat
  useEffect(() => {
    setShowIframe(false);
    setIframeLoaded(false);
    setPlayerState(null);
    setFallbackReady(false);
    setMuted(true);
    setUserPaused(false);
    setSlideProgress(0);

    if (!backgroundTrailerAllowed || !trailerId) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const timer = window.setTimeout(() => {
      setShowIframe(true);
    }, TRAILER_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [backgroundTrailerAllowed, trailerId, safeIndex]);

  // Listen to real YouTube / Dailymotion postMessage playback events
  useEffect(() => {
    if (!showIframe || !provider) return;
    const onMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const nextState = parseTrailerMessage(event.data);
      if (nextState) {
        setPlayerState(nextState);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [showIframe, provider]);

  // Handshake with YouTube JS API so it reliably streams infoDelivery / onStateChange events.
  // For YouTube, ONLY reveal the iframe when playerState === "playing" so paused/buffering/blocked
  // YouTube overlays NEVER bleed over the crisp anime artwork.
  useEffect(() => {
    if (!iframeLoaded || !provider) return;
    sendTrailerCommand(iframeRef.current, provider, "listen");

    if (provider === "youtube") {
      const retry1 = window.setTimeout(
        () => sendTrailerCommand(iframeRef.current, provider, "listen"),
        350,
      );
      const retry2 = window.setTimeout(
        () => sendTrailerCommand(iframeRef.current, provider, "listen"),
        900,
      );
      return () => {
        window.clearTimeout(retry1);
        window.clearTimeout(retry2);
      };
    }

    // Dailymotion fallback reveal
    const timer = window.setTimeout(() => {
      setFallbackReady(true);
    }, TRAILER_READY_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [iframeLoaded, provider]);

  // Auto-pause / resume background trailer based on scroll visibility, overlays, and user pause
  const shouldPlayBackground =
    showIframe && iframeLoaded && !userPaused && heroInView && !overlayBlocking;

  useEffect(() => {
    if (!iframeLoaded || !provider) return;
    if (shouldPlayBackground) {
      sendTrailerCommand(iframeRef.current, provider, "play");
      sendTrailerCommand(iframeRef.current, provider, muted ? "mute" : "unmute");
    } else {
      sendTrailerCommand(iframeRef.current, provider, "pause");
      if (overlayBlocking || !heroInView) {
        sendTrailerCommand(iframeRef.current, provider, "mute");
      }
    }
  }, [shouldPlayBackground, iframeLoaded, provider, muted, overlayBlocking, heroInView]);

  // Strictly require verified "playing" state on YouTube so error/pause/bot-gate screens never bleed through!
  const videoVisiblyPlaying =
    shouldPlayBackground &&
    playerState !== "paused" &&
    playerState !== "buffering" &&
    (playerState === "playing" || (provider !== "youtube" && fallbackReady));

  // Auto-rotation with smooth live progress bar (pauses when focused, hovered, unmuted, or modal open)
  const slideDurationMs = backgroundTrailerAllowed
    ? SLIDE_DURATION_WITH_TRAILER_MS
    : SLIDE_DURATION_STATIC_MS;
  const autoRotatePaused =
    featuredSlides.length <= 1 ||
    !preferences.heroAutoRotate ||
    settings.performanceMode ||
    heroFocused ||
    heroHovered ||
    !heroInView ||
    overlayBlocking ||
    !muted;

  useEffect(() => {
    if (autoRotatePaused) return;
    const stepMs = 100;
    const increment = (stepMs / slideDurationMs) * 100;
    const interval = window.setInterval(() => {
      setSlideProgress((prev) => {
        const next = prev + increment;
        if (next >= 100) {
          setHeroIndex((idx) => (idx + 1) % featuredSlides.length);
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(interval);
  }, [autoRotatePaused, featuredSlides.length, slideDurationMs]);

  // Focus trap & Escape handler for Fullscreen Theater Trailer Modal
  useEffect(() => {
    if (!theaterOpen) return;
    const triggerEl = theaterTriggerRef.current;
    pushFocusTrap("tv-hero-theater");
    setContextHints([
      { key: "OK", label: "Action" },
      { key: "Retour", label: "Fermer l'aperçu" },
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        playSound("back");
        setTheaterOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      popFocusTrap("tv-hero-theater");
      setContextHints(DEFAULT_TV_HINTS);
      window.requestAnimationFrame(() => {
        triggerEl?.focus({ preventScroll: true });
      });
    };
  }, [theaterOpen, pushFocusTrap, popFocusTrap, playSound, setContextHints]);

  const handlePrevSlide = useCallback(() => {
    if (featuredSlides.length <= 1) return;
    playSound("move");
    setSlideProgress(0);
    setHeroIndex((idx) => (idx - 1 + featuredSlides.length) % featuredSlides.length);
  }, [featuredSlides.length, playSound]);

  const handleNextSlide = useCallback(() => {
    if (featuredSlides.length <= 1) return;
    playSound("move");
    setSlideProgress(0);
    setHeroIndex((idx) => (idx + 1) % featuredSlides.length);
  }, [featuredSlides.length, playSound]);

  const handleToggleMute = () => {
    if (!backgroundTrailerAllowed) return;
    playSound("select");
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (!nextMuted && userPaused) {
      setUserPaused(false);
    }
    if (!showIframe) {
      setShowIframe(true);
    }
    sendTrailerCommand(iframeRef.current, provider, nextMuted ? "mute" : "unmute");
  };

  const handleTogglePlayPause = () => {
    if (!backgroundTrailerAllowed) return;
    playSound("select");
    const nextPaused = !userPaused;
    setUserPaused(nextPaused);
    if (!nextPaused && !showIframe) {
      setShowIframe(true);
    }
    sendTrailerCommand(iframeRef.current, provider, nextPaused ? "pause" : "play");
  };

  const handleHeroToggleList = () => {
    if (!hero) return;
    playSound("select");
    if (!activeProfileId) {
      void navigate({ to: "/profils" });
      return;
    }
    if (heroInList) {
      void removeFromWatchList(hero.id);
    } else {
      void addToWatchList({
        animeId: hero.id,
        title: heroTitle,
        coverImage: heroCover,
        status: "À voir",
        episode: 1,
        totalEpisodes: episodeCount(hero) || 12,
        language: preferences.defaultLanguage,
      });
    }
  };

  const handleLaunchWatch = () => {
    if (!hero) return;
    playSound("select");
    setTheaterOpen(false);
    void navigate({
      to: "/anime/$id",
      params: {
        id: buildAnimeSlugParam(hero.id, hero.title.english || hero.title.romaji),
      },
      search: { season: 1, episode: 1 },
      hash: "lecteur",
    });
  };

  const handleOpenDetails = () => {
    if (!hero) return;
    playSound("select");
    void navigate({
      to: "/anime/$id",
      params: {
        id: buildAnimeSlugParam(hero.id, hero.title.english || hero.title.romaji),
      },
      search: { season: undefined, episode: undefined },
    });
  };

  return (
    <>
      <section
        ref={stageRef}
        data-tv-section="tv-home-hero"
        onMouseEnter={() => setHeroHovered(true)}
        onMouseLeave={() => setHeroHovered(false)}
        onFocusCapture={() => setHeroFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setHeroFocused(false);
          }
        }}
        className="relative isolate min-h-[480px] overflow-hidden rounded-[2rem] border border-white/[0.1] bg-[#08080c] shadow-2xl xl:min-h-[530px]"
        style={{
          borderColor: heroPalette.borderColor,
        }}
      >
        {/* Layer 0 & 1: High-res Cinema Backdrop + Zero-Reload Overscan-Cropped Trailer */}
        <div className="pointer-events-none absolute inset-0 -z-20 select-none overflow-hidden">
          <AnimatePresence mode="wait">
            {heroBanner ? (
              <motion.img
                key={hero?.id ?? "hero-bg"}
                src={heroBanner}
                alt={heroTitle}
                referrerPolicy="no-referrer"
                fetchPriority="high"
                decoding="async"
                initial={{ opacity: 0, scale: 1.07 }}
                animate={{
                  opacity: videoVisiblyPlaying ? 0 : 0.78,
                  scale: settings.performanceMode ? 1 : 1.02,
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.75, ease: CINEMA_EASE }}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            ) : (
              <div className="absolute inset-0 h-full w-full bg-surface" />
            )}
          </AnimatePresence>

          {/* Zero-reload overscan-cropped trailer iframe */}
          {showIframe && stableBgTrailerUrl ? (
            <div
              aria-hidden="true"
              className={cn(
                "absolute inset-0 overflow-hidden transition-opacity duration-700 ease-out",
                videoVisiblyPlaying ? "opacity-92" : "opacity-0",
              )}
            >
              <iframe
                key={`${hero?.id}-${trailerId}`}
                ref={iframeRef}
                title={`Bande-annonce ${heroTitle}`}
                src={stableBgTrailerUrl}
                allow="autoplay; encrypted-media; picture-in-picture"
                onLoad={() => setIframeLoaded(true)}
                className="pointer-events-none select-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-[1.34]"
              />
            </div>
          ) : null}
        </div>

        {/* Layer 2: Multi-layer Cinema Scrims + Dynamic Poster Color Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(96deg, rgba(7,7,11,0.96) 0%, rgba(7,7,11,0.82) 44%, rgba(7,7,11,0.22) 76%, rgba(7,7,11,0.42) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-60"
          style={{
            background:
              "linear-gradient(180deg, rgba(7,7,11,0) 0%, rgba(7,7,11,0.72) 55%, rgba(7,7,11,0.96) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-35"
          style={{ backgroundImage: heroPalette.surfaceGradient }}
        />

        {/* Layer 3: 10-Foot Editorial Content + Upgraded PC-Inspired Reel Controls */}
        <div className="relative z-10 flex min-h-[480px] flex-col justify-between p-9 xl:min-h-[530px] xl:p-11">
          {/* Top Status Row: Séance counter + Live Trailer Badge */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 font-mono text-xs font-medium tracking-[0.16em] text-white/75 uppercase">
              <span style={{ color: heroPalette.accentHex }}>
                Séance {String(safeIndex + 1).padStart(2, "0")} /{" "}
                {String(Math.max(1, featuredSlides.length)).padStart(2, "0")}
              </span>
              <span aria-hidden="true">·</span>
              <span>À l'affiche</span>
            </div>

            {trailerAvailable ? (
              <div
                className={cn(
                  "inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] uppercase backdrop-blur-md transition-colors",
                  videoVisiblyPlaying && !muted
                    ? "border-primary/50 bg-primary/20 text-white"
                    : videoVisiblyPlaying
                      ? "border-white/20 bg-black/50 text-white/90"
                      : "border-white/15 bg-black/45 text-white/75",
                )}
              >
                {videoVisiblyPlaying && !muted ? (
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                    <span className="h-2 w-[2.5px] animate-pulse rounded-full bg-primary" />
                    <span className="h-3 w-[2.5px] animate-bounce rounded-full bg-primary" />
                    <span className="h-1.5 w-[2.5px] animate-pulse rounded-full bg-primary" />
                  </span>
                ) : (
                  <Film
                    className={cn(
                      "h-3.5 w-3.5",
                      videoVisiblyPlaying ? "text-primary" : "text-white/70",
                    )}
                  />
                )}
                <span>
                  {videoVisiblyPlaying && !muted
                    ? "Bande-annonce · Son actif"
                    : videoVisiblyPlaying
                      ? "Bande-annonce en cours"
                      : userPaused
                        ? "Aperçu en pause"
                        : "Bande-annonce disponible"}
                </span>
              </div>
            ) : null}
          </div>

          {/* Bottom Split: Editorial Details & Single-Row Actions (Left) + Slide Controls & Progress Bars (Right) */}
          <div className="mt-8 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <AnimatePresence mode="wait">
              <motion.div
                key={hero?.id ?? "hero-copy"}
                initial={settings.performanceMode ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                {...(settings.performanceMode ? {} : { exit: { opacity: 0, y: -10 } })}
                transition={{ duration: 0.45, ease: CINEMA_EASE }}
                className="max-w-3xl min-w-0 flex-1"
              >
                <h1 className="font-serif text-5xl font-medium leading-[1.03] tracking-tight text-balance text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.7)] xl:text-6xl">
                  {heroTitle}
                </h1>

                {/* PC-style slash-separated metadata scaled for 10-Foot clarity */}
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-sm text-white/80 tabular-nums">
                  {heroScore ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <Star className="h-4 w-4 fill-primary text-primary" />
                      {heroScore}
                    </span>
                  ) : null}
                  {hero?.seasonYear ? (
                    <>
                      {heroScore ? <span aria-hidden="true">/</span> : null}
                      <span>{hero.seasonYear}</span>
                    </>
                  ) : null}
                  {hero ? (
                    <>
                      <span aria-hidden="true">/</span>
                      <span>{episodeCount(hero)} épisodes</span>
                    </>
                  ) : null}
                  {hero?.genres.slice(0, 3).map((g) => (
                    <span key={g} className="inline-flex items-center gap-3">
                      <span aria-hidden="true">/</span>
                      <span className="text-white/90">{genreLabel(g)}</span>
                    </span>
                  ))}
                  <span aria-hidden="true">/</span>
                  <span className="font-semibold" style={{ color: heroPalette.accentHex }}>
                    VOSTFR · VF
                  </span>
                </div>

                {hero ? (
                  <p className="mt-4 line-clamp-3 max-w-2xl text-base leading-relaxed text-white/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                    {preferences.spoilerFree
                      ? "Mode anti-spoiler actif — ouvre la fiche pour découvrir le synopsis."
                      : cleanDescription(hero.description)}
                  </p>
                ) : null}

                {/* Single-row 10-Foot Action Bar + Dedicated Trailer Controls */}
                <div className="mt-7 flex flex-wrap items-center gap-2.5">
                  {hero ? (
                    <>
                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-autofocus={!hasTopResume ? "true" : undefined}
                        data-tv-id="tv-hero-watch"
                        onClick={handleLaunchWatch}
                        className="tv-focusable inline-flex h-13 items-center gap-2.5 rounded-full bg-primary px-6 text-base font-bold text-primary-foreground shadow-[0_8px_30px_rgba(124,92,255,0.4)] whitespace-nowrap"
                      >
                        <Play className="h-5 w-5 fill-current" />
                        <span>Lancer la séance</span>
                      </button>

                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id="tv-hero-details"
                        onClick={handleOpenDetails}
                        className="tv-focusable inline-flex h-13 items-center gap-2 rounded-full border border-white/20 bg-black/45 px-5 text-sm font-semibold text-white backdrop-blur-xl whitespace-nowrap"
                      >
                        <Info className="h-4.5 w-4.5" />
                        <span>Fiche</span>
                      </button>

                      <button
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id="tv-hero-list"
                        onClick={handleHeroToggleList}
                        aria-pressed={heroInList}
                        className="tv-focusable inline-flex h-13 items-center gap-2 rounded-full border border-white/20 bg-black/45 px-5 text-sm font-semibold text-white backdrop-blur-xl whitespace-nowrap"
                      >
                        {heroInList ? (
                          <BookmarkCheck className="h-4.5 w-4.5 text-primary" />
                        ) : (
                          <Bookmark className="h-4.5 w-4.5" />
                        )}
                        <span>{heroInList ? "Dans Ma Liste" : "Ma Liste"}</span>
                      </button>

                      {/* Zero-reload Trailer Controls */}
                      {backgroundTrailerAllowed ? (
                        <>
                          <button
                            type="button"
                            data-tv-focusable="true"
                            data-tv-id="tv-hero-mute"
                            onClick={handleToggleMute}
                            aria-label={
                              muted
                                ? "Activer le son de la bande-annonce"
                                : "Couper le son de la bande-annonce"
                            }
                            aria-pressed={!muted}
                            title={muted ? "Activer le son" : "Couper le son"}
                            className={cn(
                              "tv-focusable grid h-13 w-13 place-items-center rounded-full border backdrop-blur-xl transition-colors",
                              !muted
                                ? "border-primary/70 bg-primary/25 text-white"
                                : "border-white/20 bg-black/45 text-white",
                            )}
                          >
                            {muted ? (
                              <VolumeX className="h-5 w-5" />
                            ) : (
                              <Volume2 className="h-5 w-5 text-primary" />
                            )}
                          </button>

                          <button
                            type="button"
                            data-tv-focusable="true"
                            data-tv-id="tv-hero-trailer-pause"
                            onClick={handleTogglePlayPause}
                            aria-label={
                              userPaused
                                ? "Reprendre la bande-annonce"
                                : "Mettre la bande-annonce en pause"
                            }
                            aria-pressed={userPaused}
                            title={userPaused ? "Reprendre l'aperçu" : "Pause aperçu"}
                            className="tv-focusable grid h-13 w-13 place-items-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-xl"
                          >
                            {userPaused ? (
                              <Play className="h-5 w-5 fill-current" />
                            ) : (
                              <Pause className="h-5 w-5" />
                            )}
                          </button>
                        </>
                      ) : null}

                      {trailerAvailable ? (
                        <button
                          ref={theaterTriggerRef}
                          type="button"
                          data-tv-focusable="true"
                          data-tv-id="tv-hero-theater"
                          onClick={() => {
                            playSound("expand");
                            setTheaterOpen(true);
                          }}
                          aria-label="Voir la bande-annonce en plein écran"
                          title="Bande-annonce plein écran"
                          className="tv-focusable grid h-13 w-13 place-items-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-xl"
                        >
                          <Maximize2 className="h-4.5 w-4.5 text-primary" />
                        </button>
                      ) : null}
                    </>
                  ) : null}

                  <button
                    type="button"
                    data-tv-focusable="true"
                    data-tv-id="tv-hero-surprise"
                    onClick={onSurprise}
                    disabled={surpriseLoading}
                    aria-label="Animé surprise"
                    title="Surprends-moi"
                    className="tv-focusable grid h-13 w-13 place-items-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-xl disabled:opacity-50"
                  >
                    <Shuffle className="h-5 w-5 text-primary" />
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Upgraded PC-Style Reel Navigation & Live Progress Bars (Bottom Right) */}
            {featuredSlides.length > 1 ? (
              <div
                aria-label="Sélection à l'affiche"
                className="flex shrink-0 flex-col items-end gap-4 pb-1"
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    data-tv-id="tv-hero-prev"
                    onClick={handlePrevSlide}
                    aria-label="Animé précédent"
                    className="tv-focusable grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-xl"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    data-tv-id="tv-hero-next"
                    onClick={handleNextSlide}
                    aria-label="Animé suivant"
                    className="tv-focusable grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-xl"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* 5 sleek progress bars with live fill */}
                <div className="flex w-64 items-center gap-2 xl:w-76">
                  {featuredSlides.map((slide, idx) => {
                    const isSelected = idx === safeIndex;
                    const itemTitle = titleOf(slide, preferences.titleFormat);
                    const fillWidth = isSelected
                      ? autoRotatePaused
                        ? 100
                        : Math.max(8, Math.min(100, slideProgress))
                      : idx < safeIndex
                        ? 100
                        : 0;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        data-tv-focusable="true"
                        data-tv-id={`tv-hero-bar-${idx}`}
                        onClick={() => {
                          playSound("move");
                          setSlideProgress(0);
                          setHeroIndex(idx);
                        }}
                        aria-label={`Afficher ${itemTitle}`}
                        aria-pressed={isSelected}
                        title={itemTitle}
                        className="tv-focusable flex-1 rounded-full py-2.5 px-0.5"
                      >
                        <span className="block h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                          <span
                            className={cn(
                              "block h-full rounded-full transition-[width] duration-150 ease-linear",
                              isSelected ? "bg-white" : "bg-white/55",
                            )}
                            style={{ width: `${fillWidth}%` }}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Focus-Trapped 10-Foot Fullscreen Theater Trailer Modal (portaled to body for true edge-to-edge coverage) */}
      {theaterOpen && hero && theaterTrailerUrl && typeof document !== "undefined"
        ? createPortal(
            <div
              data-tv-trap="tv-hero-theater"
              role="dialog"
              aria-modal="true"
              aria-label={`Bande-annonce plein écran — ${heroTitle}`}
              className="fixed inset-0 z-[140] flex items-center justify-center bg-black/95 px-10 pb-20 pt-8 backdrop-blur-2xl"
            >
              <div className="flex w-full max-w-5xl flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p
                      className="font-mono text-xs tracking-[0.16em] uppercase"
                      style={{ color: heroPalette.accentHex }}
                    >
                      Salle de projection · Bande-annonce officielle
                    </p>
                    <h2 className="mt-1 truncate font-serif text-3xl font-medium text-white">
                      {heroTitle}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id="tv-theater-play"
                      onClick={() => {
                        const nextPaused = !theaterPaused;
                        setTheaterPaused(nextPaused);
                        if (provider) {
                          sendTrailerCommand(
                            theaterFrameRef.current,
                            provider,
                            nextPaused ? "pause" : "play",
                          );
                        }
                      }}
                      aria-label={theaterPaused ? "Reprendre la lecture" : "Mettre en pause"}
                      className="tv-focusable grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-white/10 text-white"
                    >
                      {theaterPaused ? (
                        <Play className="h-4 w-4 fill-current" />
                      ) : (
                        <Pause className="h-4 w-4 fill-current" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id="tv-theater-mute"
                      onClick={() => {
                        const nextMuted = !theaterMuted;
                        setTheaterMuted(nextMuted);
                        if (provider) {
                          sendTrailerCommand(
                            theaterFrameRef.current,
                            provider,
                            nextMuted ? "mute" : "unmute",
                          );
                        }
                      }}
                      aria-label={theaterMuted ? "Activer le son" : "Couper le son"}
                      className="tv-focusable grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-white/10 text-white"
                    >
                      {theaterMuted ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-id="tv-theater-watch"
                      onClick={handleLaunchWatch}
                      className="tv-focusable inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Lancer l'épisode 1</span>
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      data-tv-autofocus="true"
                      data-tv-id="tv-theater-close"
                      onClick={() => {
                        playSound("back");
                        setTheaterPaused(false);
                        setTheaterMuted(false);
                        setTheaterOpen(false);
                      }}
                      className="tv-focusable inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 text-sm font-semibold text-white"
                    >
                      <X className="h-4 w-4" />
                      <span>Fermer</span>
                    </button>
                  </div>
                </div>

                <div className="relative mx-auto aspect-video max-h-[68vh] w-full overflow-hidden rounded-3xl border border-white/15 bg-black shadow-2xl select-none">
                  <iframe
                    ref={theaterFrameRef}
                    title={`Bande-annonce plein écran ${heroTitle}`}
                    src={theaterTrailerUrl}
                    onLoad={() => {
                      if (provider) {
                        sendTrailerCommand(theaterFrameRef.current, provider, "listen");
                      }
                    }}
                    tabIndex={-1}
                    allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="pointer-events-none h-full w-full scale-[1.18] select-none border-0"
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
