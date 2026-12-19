import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Heart,
  Pause,
  Play,
  Star,
  Tv,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  genreLabel,
  titleOf,
  type Media,
} from "@/lib/anilist";
import { pickBestEpisodeStill, type AnimeArtworkResult } from "@/lib/anime-artwork";
import { buildAnimeAtmosphericPalette, type AnimeAtmosphericPalette } from "@/lib/anime-palette";
import { fetchAnimeArtworkFromAniList } from "@/lib/heiwa.server.fn";
import { useProfile } from "@/lib/profiles";
import { buildAnimeSlugParam } from "@/lib/seo";
import { useThemePreferences } from "@/lib/theme";
import {
  HERO_STILL_INTRO_MS,
  getAutoTrailerMountDelayMs,
  resolveHeroAdvanceDecision,
  shouldScheduleAutoTrailer,
} from "@/lib/hero-trailer-lifecycle";
import {
  buildStableTrailerEmbedUrl,
  parseTrailerEvent,
  sendTrailerCommand,
  trailerProvider,
  type TrailerPlaybackState,
} from "@/lib/trailers";
import { cn } from "@/lib/utils";

interface HeroProps {
  items: Media[];
  activeIndex?: number | undefined;
  palette?: AnimeAtmosphericPalette | undefined;
  onActiveIndexChange?: ((index: number) => void) | undefined;
  onActiveBackdropChange?: ((url: string | null) => void) | undefined;
}

function resolveSlideEpisodeStill(
  media: Media,
  artwork?: AnimeArtworkResult | null,
): { url: string; isLandscape: boolean } {
  const streamingStills = (media.streamingEpisodes ?? []).map((ep) => ep?.thumbnail ?? null);
  const episodeStill = pickBestEpisodeStill([artwork?.episodeStillUrl, ...streamingStills]);
  if (episodeStill) {
    return { url: episodeStill, isLandscape: true };
  }
  if (artwork?.backdropUrl) {
    return { url: artwork.backdropUrl, isLandscape: true };
  }
  if (media.bannerImage) {
    return { url: media.bannerImage, isLandscape: true };
  }
  return {
    url: media.coverImage.extraLarge ?? media.coverImage.large ?? "",
    isLandscape: false,
  };
}

function getStandaloneOrigin(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.self === window.top ? window.location.origin : undefined;
  } catch {
    return undefined;
  }
}

function buildExternalTrailerUrl(site: string | undefined, id: string | null): string | null {
  if (!id) return null;
  const provider = trailerProvider(site);
  if (provider === "youtube") {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  }
  if (provider === "dailymotion") {
    return `https://www.dailymotion.com/video/${encodeURIComponent(id)}`;
  }
  return null;
}

export function Hero({
  items,
  activeIndex: controlledIndex,
  palette: providedPalette,
  onActiveIndexChange,
  onActiveBackdropChange,
}: HeroProps) {
  const { preferences } = useThemePreferences();
  const { activeProfileId, watchList, addToWatchList, removeFromWatchList, updateWatchEntry } =
    useProfile();

  const [internalIndex, setInternalIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [rejectedLogos, setRejectedLogos] = useState<Record<number, boolean>>({});
  const [failedBackdrops, setFailedBackdrops] = useState<Record<number, boolean>>({});
  const [revealedSynopses, setRevealedSynopses] = useState<Record<number, boolean>>({});

  // Zero-chrome background trailer state (5s episode still intro -> YouTube trailer -> next slide on end)
  const [activeTrailerMediaId, setActiveTrailerMediaId] = useState<number | null>(null);
  const [mountTrailer, setMountTrailer] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [hasBridgeReply, setHasBridgeReply] = useState(false);
  const [trailerEnabledByUser, setTrailerEnabledByUser] = useState(false);
  const [trailerState, setTrailerState] = useState<TrailerPlaybackState | "idle">("idle");
  const [trailerErrored, setTrailerErrored] = useState(false);
  const [trailerProgress, setTrailerProgress] = useState(0);
  const [muted, setMuted] = useState(true);
  const [inViewport, setInViewport] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalBlocked, setModalBlocked] = useState(false);
  const [modalPaused, setModalPaused] = useState(false);
  const [modalMuted, setModalMuted] = useState(false);

  const heroRef = useRef<HTMLElement>(null);
  const trailerFrameRef = useRef<HTMLIFrameElement>(null);
  const modalFrameRef = useRef<HTMLIFrameElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const trailerEnabledByUserRef = useRef(trailerEnabledByUser);
  trailerEnabledByUserRef.current = trailerEnabledByUser;
  const authRetryCountRef = useRef(0);
  const authFallbackTimerRef = useRef<number | null>(null);

  const slides = useMemo(() => items.slice(0, 5), [items]);
  const currentIndex = controlledIndex ?? internalIndex;
  const safeIndex =
    slides.length > 0 ? ((currentIndex % slides.length) + slides.length) % slides.length : 0;
  const media = slides[safeIndex];

  const clearAuthFallbackTimer = useCallback(() => {
    if (authFallbackTimerRef.current !== null) {
      window.clearTimeout(authFallbackTimerRef.current);
      authFallbackTimerRef.current = null;
    }
  }, []);

  const selectSlide = useCallback(
    (nextIdx: number) => {
      if (slides.length === 0) return;
      const normalized = ((nextIdx % slides.length) + slides.length) % slides.length;
      clearAuthFallbackTimer();
      authRetryCountRef.current = 0;
      setModalOpen(false);
      setModalBlocked(false);
      setMountTrailer(false);
      setIframeLoaded(false);
      setHasBridgeReply(false);
      setTrailerState("idle");
      setTrailerErrored(false);
      setTrailerProgress(0);
      setMuted(true);
      setTrailerEnabledByUser(false);
      if (controlledIndex === undefined) {
        setInternalIndex(normalized);
      }
      onActiveIndexChange?.(normalized);
    },
    [slides.length, controlledIndex, onActiveIndexChange, clearAuthFallbackTimer],
  );

  const compactActiveSynopsis = media
    ? cleanDescription(media.description).slice(0, 520) || null
    : null;

  const activeArtworkQuery = useQuery({
    queryKey: ["anime-artwork", media?.id ?? 0, media?.id ?? 0, media?.format ?? "TV", "full"],
    enabled: Boolean(media?.id),
    queryFn: () =>
      fetchAnimeArtworkFromAniList({
        data: {
          anilistId: media!.id,
          rootAniListId: media!.id,
          format: media!.format,
          synopsis: compactActiveSynopsis,
        },
      }),
    staleTime: 30 * 60_000,
    retry: 0,
  });

  const activeArtwork = activeArtworkQuery.data ?? null;

  const palette = useMemo(
    () => providedPalette ?? buildAnimeAtmosphericPalette(media?.coverImage.color),
    [providedPalette, media?.coverImage.color],
  );

  // Trailer availability & stable non-looping embed URL (emits "ended" when trailer finishes)
  const trailerId = media?.trailer?.id?.trim() ?? null;
  const trailerSite = media?.trailer?.site ?? undefined;
  const provider = trailerProvider(trailerSite);
  const hasTrailer = Boolean(trailerId && provider);
  const origin = getStandaloneOrigin();
  const externalTrailerUrl = buildExternalTrailerUrl(trailerSite, trailerId);

  const autoTrailerEnabled = shouldScheduleAutoTrailer({
    hasTrailer,
    dataSaver: preferences.dataSaver,
    backgroundTrailers: preferences.backgroundTrailers,
    userForced: trailerEnabledByUser,
  });

  const trailerUrl = useMemo(() => {
    if (!hasTrailer || !trailerId || !trailerSite) return null;
    if (preferences.dataSaver && !trailerEnabledByUser) return null;
    return buildStableTrailerEmbedUrl(
      { id: trailerId, site: trailerSite },
      {
        muted: true,
        controls: false,
        loop: false,
        ...(origin ? { origin } : {}),
      },
    );
  }, [hasTrailer, trailerId, trailerSite, preferences.dataSaver, trailerEnabledByUser, origin]);

  const modalTrailerUrl = useMemo(() => {
    if (!modalOpen || !hasTrailer || !trailerId || !trailerSite) return null;
    return buildStableTrailerEmbedUrl(
      { id: trailerId, site: trailerSite },
      {
        muted: false,
        controls: false,
        loop: false,
        ...(origin ? { origin } : {}),
      },
    );
  }, [modalOpen, hasTrailer, trailerId, trailerSite, origin]);

  // Scope trailer state strictly to the current media.id so slide transitions never leak stale state
  const sameSlide = activeTrailerMediaId === (media?.id ?? null);
  const effectiveMountTrailer = sameSlide && mountTrailer;
  const effectiveTrailerState = sameSlide ? trailerState : "idle";
  const effectiveTrailerErrored = sameSlide && trailerErrored;
  const effectiveTrailerProgress = sameSlide ? trailerProgress : 0;
  const effectiveAutoTrailerEnabled = sameSlide
    ? autoTrailerEnabled
    : shouldScheduleAutoTrailer({
        hasTrailer,
        dataSaver: preferences.dataSaver,
        backgroundTrailers: preferences.backgroundTrailers,
        userForced: false,
      });

  const mediaId = media?.id ?? null;

  // Reset trailer state on slide change, then launch after 5 seconds on the episode still
  useEffect(() => {
    clearAuthFallbackTimer();
    setActiveTrailerMediaId(mediaId);
    setModalBlocked(false);
    setMountTrailer(false);
    setIframeLoaded(false);
    setHasBridgeReply(false);
    setTrailerState("idle");
    setTrailerErrored(false);
    setTrailerProgress(0);
    setMuted(true);
    setTrailerEnabledByUser(false);
    authRetryCountRef.current = 0;

    if (mediaId === null || !hasTrailer) return undefined;
    if (preferences.dataSaver || !preferences.backgroundTrailers) return undefined;

    const delayMs = getAutoTrailerMountDelayMs({ userForced: false });
    const timer = window.setTimeout(() => {
      setMountTrailer(true);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      clearAuthFallbackTimer();
    };
  }, [
    mediaId,
    hasTrailer,
    preferences.backgroundTrailers,
    preferences.dataSaver,
    clearAuthFallbackTimer,
  ]);

  // Keep polling YouTube JS API `listening` handshake after iframe loads until it responds
  useEffect(() => {
    if (
      !effectiveMountTrailer ||
      !iframeLoaded ||
      !provider ||
      hasBridgeReply ||
      effectiveTrailerErrored
    ) {
      return undefined;
    }
    sendTrailerCommand(trailerFrameRef.current, provider, "listen");
    let attempts = 0;
    const id = window.setInterval(() => {
      attempts += 1;
      sendTrailerCommand(trailerFrameRef.current, provider, "listen");
      if (attempts >= 12) {
        window.clearInterval(id);
      }
    }, 350);
    return () => window.clearInterval(id);
  }, [effectiveMountTrailer, iframeLoaded, provider, hasBridgeReply, effectiveTrailerErrored]);

  // Slide advancement: strictly wait for the trailer to finish playing before advancing
  useEffect(() => {
    if (modalOpen) return undefined;

    const decision = resolveHeroAdvanceDecision({
      slideCount: slides.length,
      hasTrailer,
      autoTrailerEnabled: effectiveAutoTrailerEnabled,
      mountTrailer: effectiveMountTrailer,
      trailerState: effectiveTrailerState,
      trailerErrored: effectiveTrailerErrored,
      paused,
      muted,
    });

    if (decision.mode === "advance-now") {
      selectSlide(safeIndex + 1);
      return undefined;
    }

    if (decision.mode !== "timer") {
      return undefined;
    }

    const id = window.setTimeout(() => {
      selectSlide(safeIndex + 1);
    }, decision.delayMs);
    return () => window.clearTimeout(id);
  }, [
    modalOpen,
    slides.length,
    hasTrailer,
    effectiveAutoTrailerEnabled,
    effectiveMountTrailer,
    effectiveTrailerState,
    effectiveTrailerErrored,
    paused,
    muted,
    safeIndex,
    selectSlide,
  ]);

  // Pause trailer when Hero scrolls out of viewport or theater modal opens
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        setInViewport(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!effectiveMountTrailer || !iframeLoaded || !provider || effectiveTrailerErrored) return;
    if (!inViewport || modalOpen) {
      sendTrailerCommand(trailerFrameRef.current, provider, "pause");
      return;
    }
    if (effectiveTrailerState === "paused") {
      sendTrailerCommand(trailerFrameRef.current, provider, "play");
    }
  }, [
    inViewport,
    modalOpen,
    effectiveMountTrailer,
    iframeLoaded,
    provider,
    effectiveTrailerState,
    effectiveTrailerErrored,
  ]);

  // Close Theater modal on Escape and listen for embed restrictions on modal iframe
  useEffect(() => {
    if (!modalOpen) {
      setModalBlocked(false);
      setModalPaused(false);
      setModalMuted(false);
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModalOpen(false);
      }
    };
    const onModalMessage = (event: MessageEvent) => {
      if (!modalFrameRef.current || event.source !== modalFrameRef.current.contentWindow) {
        return;
      }
      const parsed = parseTrailerEvent(event.data);
      if (!parsed) return;
      if (parsed.type === "listen-ready" && provider) {
        sendTrailerCommand(modalFrameRef.current, provider, "listen");
      } else if (parsed.type === "error") {
        setModalBlocked(true);
      } else if (parsed.type === "state" && parsed.state === "playing") {
        setModalBlocked(false);
      } else if (parsed.type === "progress" && parsed.currentTime > 0) {
        setModalBlocked(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("message", onModalMessage);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("message", onModalMessage);
    };
  }, [modalOpen, provider]);

  // Listen for YouTube/Dailymotion playback, progress, error, and end events
  useEffect(() => {
    if (!effectiveMountTrailer || !provider) return undefined;
    const onMessage = (event: MessageEvent) => {
      if (trailerFrameRef.current && event.source !== trailerFrameRef.current.contentWindow) {
        return;
      }
      const parsed = parseTrailerEvent(event.data);
      if (!parsed) return;
      setHasBridgeReply(true);

      if (parsed.type === "listen-ready") {
        sendTrailerCommand(trailerFrameRef.current, provider, "listen");
        return;
      }

      if (parsed.type === "ready") {
        sendTrailerCommand(trailerFrameRef.current, provider, mutedRef.current ? "mute" : "unmute");
        sendTrailerCommand(trailerFrameRef.current, provider, "play");
        return;
      }

      if (parsed.type === "error") {
        if (parsed.reason === "auth" && authRetryCountRef.current < 1) {
          authRetryCountRef.current += 1;
          sendTrailerCommand(
            trailerFrameRef.current,
            provider,
            mutedRef.current ? "mute" : "unmute",
          );
          sendTrailerCommand(trailerFrameRef.current, provider, "play");
          // Fail fast if YouTube bot-auth does not clear within 1.2s instead of stalling 10s
          clearAuthFallbackTimer();
          authFallbackTimerRef.current = window.setTimeout(() => {
            setTrailerErrored(true);
            setTrailerState("idle");
            if (trailerEnabledByUserRef.current) {
              setModalOpen(true);
            }
          }, 1_200);
          return;
        }
        clearAuthFallbackTimer();
        setTrailerErrored(true);
        setTrailerState("idle");
        if (trailerEnabledByUserRef.current) {
          setModalOpen(true);
        }
        return;
      }

      if (parsed.type === "progress") {
        clearAuthFallbackTimer();
        const ratio = Math.max(0, Math.min(1, parsed.currentTime / parsed.duration));
        setTrailerProgress(ratio);
        if (parsed.duration > 1 && parsed.currentTime >= parsed.duration - 0.35) {
          setTrailerState("ended");
        } else if (parsed.currentTime > 0.05) {
          setTrailerState((prev) => (prev === "ended" ? prev : "playing"));
        }
        return;
      }

      if (parsed.state === "playing") {
        clearAuthFallbackTimer();
      }
      setTrailerState(parsed.state);
      if (parsed.currentTime !== undefined && parsed.duration && parsed.duration > 0) {
        setTrailerProgress(Math.max(0, Math.min(1, parsed.currentTime / parsed.duration)));
      }
      if (parsed.state === "playing" && !mutedRef.current) {
        sendTrailerCommand(trailerFrameRef.current, provider, "unmute");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [effectiveMountTrailer, provider, clearAuthFallbackTimer]);

  const baseBackdrop = useMemo(() => {
    if (!media) return { url: "", isLandscape: true };
    return resolveSlideEpisodeStill(media, null);
  }, [media]);

  const resolvedBackdrop = useMemo(() => {
    if (!media) return { url: "", isLandscape: true };
    if (failedBackdrops[media.id]) {
      const fallback =
        media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large ?? "";
      return { url: fallback, isLandscape: Boolean(media.bannerImage) };
    }
    return resolveSlideEpisodeStill(media, activeArtwork);
  }, [media, activeArtwork, failedBackdrops]);

  useEffect(() => {
    onActiveBackdropChange?.(resolvedBackdrop.url || null);
  }, [resolvedBackdrop.url, onActiveBackdropChange]);

  const handleTrailerLoad = () => {
    setIframeLoaded(true);
    const frame = trailerFrameRef.current;
    if (!frame || !provider) return;
    sendTrailerCommand(frame, provider, "listen");
    sendTrailerCommand(frame, provider, mutedRef.current ? "mute" : "unmute");
    sendTrailerCommand(frame, provider, "play");
  };

  const handleToggleMute = () => {
    if (!hasTrailer || !provider || !media) return;
    if (effectiveTrailerErrored) {
      setModalOpen(true);
      return;
    }
    if (!effectiveMountTrailer) {
      authRetryCountRef.current = 0;
      setActiveTrailerMediaId(media.id);
      setTrailerErrored(false);
      setTrailerEnabledByUser(true);
      setMountTrailer(true);
      setMuted(false);
      return;
    }
    const nextMuted = !muted;
    setMuted(nextMuted);
    sendTrailerCommand(trailerFrameRef.current, provider, nextMuted ? "mute" : "unmute");
    if (!nextMuted) {
      sendTrailerCommand(trailerFrameRef.current, provider, "play");
    }
  };

  const handleTrailerButtonClick = () => {
    if (!hasTrailer || !provider || !media) return;
    if (effectiveTrailerErrored) {
      setModalOpen(true);
      return;
    }
    if (!effectiveMountTrailer) {
      authRetryCountRef.current = 0;
      setActiveTrailerMediaId(media.id);
      setTrailerErrored(false);
      setTrailerEnabledByUser(true);
      setMountTrailer(true);
      setMuted(false);
      return;
    }
    if (effectiveTrailerState === "playing" && !muted) {
      setMuted(true);
      sendTrailerCommand(trailerFrameRef.current, provider, "mute");
      return;
    }
    if (effectiveTrailerState !== "playing") {
      setModalOpen(true);
      return;
    }
    setMuted(false);
    sendTrailerCommand(trailerFrameRef.current, provider, "unmute");
    sendTrailerCommand(trailerFrameRef.current, provider, "play");
  };

  if (!media) {
    return (
      <section className="relative h-[74vh] min-h-[540px] max-h-[760px] w-full animate-pulse bg-white/[0.03]" />
    );
  }

  const title = titleOf(media, preferences.titleFormat);
  const eps = episodeCount(media);
  const year = media.seasonYear ?? media.startDate?.year ?? null;
  const formatLabel = media.format ? (FORMAT_LABELS[media.format] ?? media.format) : "TV";
  const studio = media.studios?.nodes[0]?.name ?? null;
  const genres = media.genres.slice(0, 2).map((g) => genreLabel(g));
  const fallbackSynopsis = cleanDescription(media.description);
  const synopsis = activeArtwork?.synopsisFr?.trim() || fallbackSynopsis;
  const hideSynopsis = preferences.spoilerFree && !revealedSynopses[media.id];
  const showLogo = Boolean(activeArtwork?.logoUrl && !rejectedLogos[media.id]);
  const isVideoVisible =
    effectiveMountTrailer &&
    Boolean(trailerUrl) &&
    !effectiveTrailerErrored &&
    effectiveTrailerState === "playing" &&
    inViewport &&
    !modalOpen;

  const listEntry = watchList.find((item) => Number(item.animeId) === Number(media.id));
  const inList = Boolean(listEntry);
  const isFav = Boolean(listEntry?.isFavorite);

  const handleListToggle = () => {
    if (!activeProfileId) return;
    if (inList) {
      void removeFromWatchList(media.id);
      return;
    }
    void addToWatchList({
      animeId: media.id,
      title,
      coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
      status: "À voir",
      isFavorite: false,
      episode: 1,
      totalEpisodes: eps > 0 ? eps : 12,
      language: preferences.defaultLanguage,
    });
  };

  const handleFavoriteToggle = () => {
    if (!activeProfileId) return;
    if (!inList) {
      void addToWatchList({
        animeId: media.id,
        title,
        coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
        status: "Favoris",
        isFavorite: true,
        episode: 1,
        totalEpisodes: eps > 0 ? eps : 12,
        language: preferences.defaultLanguage,
      });
      return;
    }
    void updateWatchEntry(media.id, {
      isFavorite: !isFav,
      status: !isFav ? "Favoris" : "À voir",
    });
  };

  return (
    <>
      <section
        ref={heroRef}
        data-testid="home-cinema-hero"
        aria-label="Sélection à l'affiche"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="relative isolate flex min-h-[560px] w-full flex-col justify-end overflow-hidden bg-transparent pb-10 pt-28 sm:min-h-[620px] lg:min-h-[76vh] lg:max-h-[780px] lg:pb-14 lg:pt-32"
      >
        {/* ——— FOND PANORAMIQUE : Photo d'épisode HD + Bande-annonce sans UI YouTube ——— */}
        <div
          className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden"
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, #000 0%, #000 58%, rgba(0,0,0,0.84) 76%, rgba(0,0,0,0.4) 90%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, #000 0%, #000 58%, rgba(0,0,0,0.84) 76%, rgba(0,0,0,0.4) 90%, transparent 100%)",
          }}
        >
          {/* Couche 1 (fond z-0) : Bande-annonce auto-lancée recadrée (toujours peinte pour éviter le throttling Chrome sur opacity-0) */}
          {effectiveMountTrailer && trailerUrl && !effectiveTrailerErrored ? (
            <div
              key={`trailer-${media.id}`}
              data-testid="home-hero-background-trailer"
              data-trailer-playing={isVideoVisible ? "true" : "false"}
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-100"
            >
              <iframe
                ref={trailerFrameRef}
                title={`Bande-annonce ${title}`}
                src={trailerUrl}
                onLoad={handleTrailerLoad}
                tabIndex={-1}
                aria-hidden="true"
                allow="autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-[1.44] border-0"
              />
            </div>
          ) : null}

          {/* Couche 1.5 (filet de sécurité z-[5]) : Image SSR immédiate pour empêcher tout flash sombre pendant le chargement TVDB */}
          {baseBackdrop.url && baseBackdrop.url !== resolvedBackdrop.url ? (
            <img
              src={baseBackdrop.url}
              alt=""
              referrerPolicy="no-referrer"
              fetchPriority="high"
              className={cn(
                "absolute inset-0 z-[5] h-full w-full object-cover transition-opacity duration-700",
                baseBackdrop.isLandscape
                  ? "object-[68%_24%] sm:object-[72%_24%]"
                  : "scale-110 object-center opacity-55 blur-2xl",
                isVideoVisible ? "opacity-0" : "opacity-100",
              )}
            />
          ) : null}

          {/* Couche 2 (rideau z-10) : Capture d'épisode / scène HD toujours visible dès le SSR, sans AnimatePresence bloquant */}
          {resolvedBackdrop.url ? (
            <img
              key={media.id}
              src={resolvedBackdrop.url}
              alt=""
              referrerPolicy="no-referrer"
              fetchPriority="high"
              decoding="async"
              onError={() => setFailedBackdrops((prev) => ({ ...prev, [media.id]: true }))}
              className={cn(
                "absolute inset-0 z-10 h-full w-full object-cover transition-opacity duration-700",
                resolvedBackdrop.isLandscape
                  ? "object-[68%_24%] sm:object-[72%_24%]"
                  : "scale-110 object-center opacity-55 blur-2xl",
                isVideoVisible ? "opacity-0" : "opacity-100",
              )}
            />
          ) : null}

          {/* Voile atmosphérique latéral harmonisé avec la couleur de l'animé actif */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-20 transition-[background] duration-700"
            style={{
              background: `linear-gradient(90deg, ${palette.heroScrimColor}f5 0%, ${palette.heroScrimColor}de 30%, ${palette.heroScrimColor}75 58%, ${palette.heroScrimColor}1c 84%, transparent 100%)`,
            }}
          />
          {/* Voile bas doux pour la lisibilité */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 z-20 h-56 sm:h-44"
            style={{
              background: `linear-gradient(0deg, ${palette.heroScrimColor}e0 0%, ${palette.heroScrimColor}66 48%, transparent 100%)`,
            }}
          />
          {/* Doux voile supérieur pour la hotbar */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 z-20 h-32"
            style={{
              background: `linear-gradient(180deg, ${palette.heroScrimColor}bf 0%, ${palette.heroScrimColor}38 55%, transparent 100%)`,
            }}
          />
        </div>

        {/* ——— CONTENU PRINCIPAL + DOCK DE MINIATURES ARRONDIES EN BAS À DROITE ——— */}
        <div className="relative z-30 mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-4 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:px-10">
          <div className="max-w-xl lg:max-w-[590px]">
            <div key={media.id}>
              {/* Logo officiel transparent (Clearlogo) ou titre éditorial */}
              {showLogo && activeArtwork?.logoUrl ? (
                <div className="mb-4">
                  <h1 className="sr-only">{title}</h1>
                  <img
                    src={activeArtwork.logoUrl}
                    alt={title}
                    data-testid="home-hero-clearlogo"
                    referrerPolicy="no-referrer"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        if (img.naturalWidth / img.naturalHeight < 1.15) {
                          setRejectedLogos((prev) => ({ ...prev, [media.id]: true }));
                        }
                      }
                    }}
                    onError={() => setRejectedLogos((prev) => ({ ...prev, [media.id]: true }))}
                    className="max-h-20 w-auto max-w-[290px] select-none object-contain object-left drop-shadow-[0_10px_30px_rgba(0,0,0,0.65)] sm:max-h-24 sm:max-w-[360px] lg:max-h-28 lg:max-w-[430px]"
                  />
                </div>
              ) : (
                <h1 className="mb-3 font-display text-4xl font-bold leading-[1.04] tracking-[-0.03em] text-balance text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)] sm:text-5xl xl:text-[54px]">
                  {title}
                </h1>
              )}

              {/* Métadonnées compactes façon fiche animé */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-white/85 tabular-nums sm:text-[13px]">
                <span className="rounded-full border border-white/20 bg-white/[0.09] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-white/95 backdrop-blur-sm">
                  {formatLabel}
                </span>
                {media.averageScore ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-white">
                    <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                    {(media.averageScore / 10).toFixed(1).replace(".", ",")}
                  </span>
                ) : null}
                {year ? (
                  <>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span>{year}</span>
                  </>
                ) : null}
                {eps > 0 ? (
                  <>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span>{eps} épisodes</span>
                  </>
                ) : null}
                {studio ? (
                  <>
                    <span aria-hidden="true" className="hidden text-white/40 sm:inline">
                      ·
                    </span>
                    <span className="hidden text-white/78 sm:inline">{studio}</span>
                  </>
                ) : null}
                {genres.map((g) => (
                  <span key={g} className="hidden items-center gap-2.5 md:inline-flex">
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span className="text-white/78">{g}</span>
                  </span>
                ))}
              </div>

              {/* Synopsis en français (flouté avec bouton centré uniquement si Anti-Spoiler activé) */}
              {synopsis ? (
                <div className="relative mt-3.5 max-w-[560px]">
                  <p
                    data-testid="home-hero-synopsis"
                    data-blurred={hideSynopsis ? "true" : "false"}
                    aria-hidden={hideSynopsis || undefined}
                    className={cn(
                      "line-clamp-3 text-[13.5px] leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-[filter,opacity] duration-300 sm:text-sm",
                      hideSynopsis
                        ? "pointer-events-none select-none text-white/75 blur-[6px]"
                        : "text-white/84",
                    )}
                  >
                    {synopsis}
                  </p>
                  {hideSynopsis ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedSynopses((prev) => ({ ...prev, [media.id]: true }))
                        }
                        className="group inline-flex items-center gap-2 rounded-full border border-white/22 bg-[#0d1018]/75 px-4 py-2 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(0,0,0,0.75)] backdrop-blur-md transition-all hover:border-white/40 hover:bg-[#141824]/88 active:scale-[0.97]"
                      >
                        <Eye className="h-3.5 w-3.5 text-primary transition-transform group-hover:scale-110" />
                        <span>Afficher le synopsis</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Barre d'actions cinéma 100% arrondie (identique aux fiches animés) */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:flex-nowrap sm:gap-3">
              <Link
                to="/anime/$id"
                params={{ id: buildAnimeSlugParam(media.id, title) }}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] transition-all hover:bg-white active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                Regarder
              </Link>

              {hasTrailer ? (
                <button
                  type="button"
                  onClick={handleTrailerButtonClick}
                  aria-pressed={isVideoVisible && !muted}
                  className={cn(
                    "inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-5 text-sm font-medium backdrop-blur-md transition-all active:scale-[0.98]",
                    isVideoVisible && !muted
                      ? "border-white/45 bg-white/22 text-white"
                      : "border-white/18 bg-white/[0.08] text-white/95 hover:border-white/32 hover:bg-white/[0.15]",
                  )}
                >
                  <Tv className="h-4 w-4" />
                  {isVideoVisible && !muted ? "Couper le son" : "Bande-annonce"}
                </button>
              ) : null}

              {activeProfileId ? (
                <>
                  <button
                    type="button"
                    onClick={handleListToggle}
                    aria-label={inList ? "Retirer de Ma Liste" : "Ajouter à Ma Liste"}
                    aria-pressed={inList}
                    title={inList ? "Dans Ma Liste" : "Ajouter à Ma Liste"}
                    className={cn(
                      "grid h-11 w-11 shrink-0 place-items-center rounded-full border backdrop-blur-md transition-all active:scale-95",
                      inList
                        ? "border-primary/65 bg-primary/28 text-white"
                        : "border-white/18 bg-white/[0.08] text-white/90 hover:border-white/32 hover:bg-white/[0.16]",
                    )}
                  >
                    <Bookmark className={cn("h-4 w-4", inList && "fill-current text-primary")} />
                  </button>

                  <button
                    type="button"
                    onClick={handleFavoriteToggle}
                    aria-label={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
                    aria-pressed={isFav}
                    title={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
                    className={cn(
                      "grid h-11 w-11 shrink-0 place-items-center rounded-full border backdrop-blur-md transition-all active:scale-95",
                      isFav
                        ? "border-primary/65 bg-primary/28 text-primary"
                        : "border-white/18 bg-white/[0.08] text-white/90 hover:border-white/32 hover:bg-white/[0.16]",
                    )}
                  >
                    <Heart className={cn("h-4 w-4", isFav && "fill-primary text-primary")} />
                  </button>
                </>
              ) : (
                <Link
                  to="/ma-liste"
                  aria-label="Ma Liste"
                  title="Ma Liste"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white/90 backdrop-blur-md transition-all hover:border-white/32 hover:bg-white/[0.16] active:scale-95"
                >
                  <Bookmark className="h-4 w-4" />
                </Link>
              )}

              {hasTrailer && effectiveMountTrailer && !effectiveTrailerErrored ? (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={
                    muted
                      ? "Activer le son de la bande-annonce"
                      : "Couper le son de la bande-annonce"
                  }
                  title={muted ? "Activer le son" : "Couper le son"}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white/90 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/[0.16] hover:text-white active:scale-95"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              ) : null}
            </div>
          </div>

          {/* Sélecteur de slides en verre dépoli arrondi avec captures d'épisodes */}
          {slides.length > 1 ? (
            <div className="relative z-30 flex flex-col items-start gap-2.5 lg:items-end">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectSlide(safeIndex - 1)}
                  aria-label="Animé précédent"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white/85 backdrop-blur-md transition-all hover:border-white/36 hover:bg-white/[0.16] hover:text-white active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => selectSlide(safeIndex + 1)}
                  aria-label="Animé suivant"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white/85 backdrop-blur-md transition-all hover:border-white/36 hover:bg-white/[0.16] hover:text-white active:scale-95"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div
                role="group"
                aria-label="Changer d'animé à l'affiche"
                className="no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto rounded-[22px] border border-white/16 bg-white/[0.07] p-1.5 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.65)] backdrop-blur-xl"
              >
                {slides.map((item, idx) => {
                  const active = idx === safeIndex;
                  const slideArt = active ? activeArtwork : null;
                  const thumb = resolveSlideEpisodeStill(item, slideArt).url;
                  const itemTitle = titleOf(item, preferences.titleFormat);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`home-hero-thumb-${idx}`}
                      onClick={() => selectSlide(idx)}
                      aria-label={`Afficher ${itemTitle}`}
                      aria-pressed={active}
                      title={itemTitle}
                      className={cn(
                        "group relative h-12 w-20 shrink-0 cursor-pointer overflow-hidden rounded-2xl transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:h-14 sm:w-24",
                        active
                          ? "scale-[1.03] opacity-100 ring-2 ring-white/90 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.75)]"
                          : "opacity-55 ring-1 ring-white/14 hover:opacity-90",
                      )}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="h-full w-full bg-white/[0.06]" />
                      )}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute inset-x-2 bottom-1.5 h-[3px] overflow-hidden rounded-full transition-opacity duration-300",
                          active ? "bg-white/30 opacity-100" : "opacity-0",
                        )}
                      >
                        {active &&
                        effectiveAutoTrailerEnabled &&
                        !effectiveMountTrailer &&
                        !effectiveTrailerErrored ? (
                          <motion.span
                            key={`intro-${item.id}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{
                              duration: HERO_STILL_INTRO_MS / 1000,
                              ease: "linear",
                            }}
                            className="block h-full w-full origin-left rounded-full bg-white"
                          />
                        ) : active && isVideoVisible && effectiveTrailerProgress > 0 ? (
                          <span
                            className="block h-full rounded-full bg-white transition-[width] duration-300 ease-linear"
                            style={{
                              width: `${Math.max(4, Math.round(effectiveTrailerProgress * 100))}%`,
                            }}
                          />
                        ) : active ? (
                          <span className="block h-full w-full rounded-full bg-white" />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Modale Cinéma de secours si le lecteur intégré YouTube est restreint ou ouvert manuellement */}
      {modalOpen && modalTrailerUrl && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Bande-annonce — ${title}`}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-xl sm:p-8"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-4xl overflow-hidden rounded-[28px] border border-white/16 bg-[#0d1018]/95 p-4 shadow-[0_30px_90px_rgba(0,0,0,0.85)] sm:p-6"
              >
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-white/60 uppercase">
                      Bande-annonce officielle
                    </p>
                    <h2 className="mt-0.5 truncate font-display text-lg font-semibold text-white sm:text-xl">
                      {title}
                    </h2>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextPaused = !modalPaused;
                        setModalPaused(nextPaused);
                        if (provider) {
                          sendTrailerCommand(
                            modalFrameRef.current,
                            provider,
                            nextPaused ? "pause" : "play",
                          );
                        }
                      }}
                      aria-label={modalPaused ? "Reprendre la lecture" : "Mettre en pause"}
                      className="grid h-10 w-10 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white transition-all hover:border-white/35 hover:bg-white/[0.16]"
                    >
                      {modalPaused ? (
                        <Play className="h-4 w-4 fill-current" />
                      ) : (
                        <Pause className="h-4 w-4 fill-current" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextMuted = !modalMuted;
                        setModalMuted(nextMuted);
                        if (provider) {
                          sendTrailerCommand(
                            modalFrameRef.current,
                            provider,
                            nextMuted ? "mute" : "unmute",
                          );
                        }
                      }}
                      aria-label={modalMuted ? "Activer le son" : "Couper le son"}
                      className="grid h-10 w-10 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white transition-all hover:border-white/35 hover:bg-white/[0.16]"
                    >
                      {modalMuted ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    {externalTrailerUrl ? (
                      <a
                        href={externalTrailerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-4 text-xs font-semibold text-white transition-all hover:border-white/35 hover:bg-white/[0.15]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Ouvrir sur YouTube
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      aria-label="Fermer la bande-annonce"
                      className="grid h-10 w-10 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white transition-all hover:border-white/35 hover:bg-white/[0.16]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/12 bg-black select-none">
                  <iframe
                    ref={modalFrameRef}
                    title={`Lecteur bande-annonce ${title}`}
                    src={modalTrailerUrl}
                    onLoad={() => {
                      if (provider) {
                        sendTrailerCommand(modalFrameRef.current, provider, "listen");
                      }
                    }}
                    tabIndex={-1}
                    allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="pointer-events-none h-full w-full scale-[1.18] select-none border-0"
                  />
                  {modalBlocked && externalTrailerUrl ? (
                    <div
                      data-testid="hero-trailer-modal-fallback"
                      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 overflow-hidden bg-[#0a0c12]/90 p-6 text-center backdrop-blur-md"
                    >
                      {resolvedBackdrop.url ? (
                        <img
                          src={resolvedBackdrop.url}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-30 blur-sm"
                        />
                      ) : null}
                      <p className="max-w-md text-sm font-medium text-white/90">
                        YouTube restreint la lecture intégrée dans cet aperçu navigateur.
                      </p>
                      <a
                        href={externalTrailerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center gap-2 rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] transition-all hover:bg-white active:scale-[0.98]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Regarder sur YouTube
                      </a>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
