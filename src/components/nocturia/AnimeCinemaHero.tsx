"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Clock,
  Eye,
  Heart,
  Play,
  Share2,
  Star,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  formatAiringCountdown,
  STATUS_LABELS,
  titleOf,
  type MediaDetail,
} from "@/lib/anilist";
import { formatResumeBadge, type AnimeArtworkResult } from "@/lib/anime-artwork";
import { buildAnimeAtmosphericPalette, type AnimeAtmosphericPalette } from "@/lib/anime-palette";
import {
  buildStableTrailerEmbedUrl,
  parseTrailerEvent,
  sendTrailerCommand,
  trailerProvider,
  type TrailerPlaybackState,
} from "@/lib/trailers";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface AnimeCinemaHeroProps {
  media: MediaDetail;
  artwork?: AnimeArtworkResult | null | undefined;
  palette?: AnimeAtmosphericPalette | undefined;
  seasonCount: number;
  inList: boolean;
  isFavorite: boolean;
  shared: boolean;
  resumeInfo?:
    | {
        season: number;
        episode: number;
        progressRatio: number;
      }
    | null
    | undefined;
  onWatchClick: () => void;
  onListToggle: () => void;
  onFavoriteToggle: () => void;
  onShare: () => void;
}

export function AnimeCinemaHero({
  media,
  artwork,
  palette: providedPalette,
  seasonCount,
  inList,
  isFavorite,
  shared,
  resumeInfo,
  onWatchClick,
  onListToggle,
  onFavoriteToggle,
  onShare,
}: AnimeCinemaHeroProps) {
  const { preferences } = useThemePreferences();
  const [logoRejected, setLogoRejected] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [revealSynopsis, setRevealSynopsis] = useState(false);

  // Zero-chrome background trailer state
  const [mountTrailer, setMountTrailer] = useState(false);
  const [trailerEnabledByUser, setTrailerEnabledByUser] = useState(false);
  const [trailerState, setTrailerState] = useState<TrailerPlaybackState | "idle">("idle");
  const [muted, setMuted] = useState(true);
  const [inViewport, setInViewport] = useState(true);

  const heroRef = useRef<HTMLElement>(null);
  const trailerFrameRef = useRef<HTMLIFrameElement>(null);

  const title = titleOf(media, preferences.titleFormat);
  const total = episodeCount(media);
  const airingCountdown = formatAiringCountdown(media.nextAiringEpisode?.timeUntilAiring);
  const hideSynopsis = preferences.spoilerFree && !revealSynopsis;
  const fallbackSynopsis = useMemo(() => cleanDescription(media.description), [media.description]);
  const synopsis = artwork?.synopsisFr?.trim() || fallbackSynopsis;

  const palette = useMemo(
    () => providedPalette ?? buildAnimeAtmosphericPalette(media.coverImage.color),
    [providedPalette, media.coverImage.color],
  );

  // Reset image/trailer guards when navigating between anime
  const artworkLogoUrl = artwork?.logoUrl ?? null;
  const artworkBackdropUrl = artwork?.backdropUrl ?? null;
  useEffect(() => {
    setLogoRejected(false);
  }, [artworkLogoUrl, media.id]);

  useEffect(() => {
    setBackdropFailed(false);
  }, [artworkBackdropUrl, media.id]);

  useEffect(() => {
    setRevealSynopsis(false);
  }, [media.id]);

  const posterImage = media.coverImage.extraLarge ?? media.coverImage.large ?? "";
  const preferredBackdrop = !backdropFailed
    ? (artworkBackdropUrl ?? media.bannerImage ?? posterImage)
    : (media.bannerImage ?? posterImage);
  const isLandscapeArt = Boolean((!backdropFailed && artworkBackdropUrl) || media.bannerImage);

  const showLogo = Boolean(artworkLogoUrl && !logoRejected);

  // Trailer availability & stable embed URL (never reloads on mute/unmute)
  const provider = trailerProvider(media.trailer?.site);
  const hasTrailer = Boolean(media.trailer?.id && provider);
  const origin = typeof window !== "undefined" ? window.location.origin : undefined;

  const trailerUrl = useMemo(() => {
    if (!hasTrailer || !media.trailer) return null;
    if (preferences.dataSaver && !trailerEnabledByUser) return null;
    return buildStableTrailerEmbedUrl(media.trailer, {
      muted: true,
      controls: false,
      ...(origin ? { origin } : {}),
    });
  }, [hasTrailer, media.trailer, preferences.dataSaver, trailerEnabledByUser, origin]);

  // Auto-mount background trailer cleanly after initial paint (respecting dataSaver & reduced-motion)
  useEffect(() => {
    setMountTrailer(false);
    setTrailerState("idle");
    setMuted(true);
    setTrailerEnabledByUser(false);

    if (!hasTrailer) return undefined;
    if (preferences.dataSaver || !preferences.backgroundTrailers) return undefined;
    if (typeof window === "undefined") return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const timer = window.setTimeout(() => {
      setMountTrailer(true);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [media.id, hasTrailer, preferences.backgroundTrailers, preferences.dataSaver]);

  // Pause background trailer automatically when hero scrolls out of view (e.g. watching episode below)
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        setInViewport(visible);
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mountTrailer || !provider) return;
    if (!inViewport) {
      sendTrailerCommand(trailerFrameRef.current, provider, "pause");
      return;
    }
    if (trailerState === "paused") {
      sendTrailerCommand(trailerFrameRef.current, provider, "play");
    }
  }, [inViewport, mountTrailer, provider, trailerState]);

  // Listen for YouTube / Dailymotion playback state events so we ONLY crossfade the video in
  // while it is actively playing — zero YouTube buttons, zero loading spinner, zero end screen!
  useEffect(() => {
    if (!mountTrailer || !provider) return undefined;
    const onMessage = (event: MessageEvent) => {
      if (trailerFrameRef.current && event.source !== trailerFrameRef.current.contentWindow) {
        return;
      }
      const parsed = parseTrailerEvent(event.data);
      if (!parsed) return;
      if (parsed.type === "listen-ready") {
        sendTrailerCommand(trailerFrameRef.current, provider, "listen");
        return;
      }
      if (parsed.type === "ready") {
        sendTrailerCommand(trailerFrameRef.current, provider, muted ? "mute" : "unmute");
        sendTrailerCommand(trailerFrameRef.current, provider, "play");
        return;
      }
      if (parsed.type === "progress") {
        if (parsed.currentTime > 0.05) {
          setTrailerState((prev) => (prev === "ended" ? prev : "playing"));
        }
        return;
      }
      if (parsed.type === "error") {
        setTrailerState("idle");
        return;
      }
      setTrailerState(parsed.state);
      if (parsed.state === "playing" && !muted) {
        sendTrailerCommand(trailerFrameRef.current, provider, "unmute");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [mountTrailer, provider, muted]);

  const handleTrailerLoad = () => {
    const frame = trailerFrameRef.current;
    if (!frame || !provider) return;
    sendTrailerCommand(frame, provider, "listen");
    sendTrailerCommand(frame, provider, muted ? "mute" : "unmute");
    sendTrailerCommand(frame, provider, "play");
    window.setTimeout(() => sendTrailerCommand(trailerFrameRef.current, provider, "listen"), 500);
    window.setTimeout(() => sendTrailerCommand(trailerFrameRef.current, provider, "listen"), 1200);
  };

  const handleToggleMute = () => {
    if (!hasTrailer || !provider) return;
    if (!mountTrailer) {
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
    if (!hasTrailer || !provider) return;
    if (!mountTrailer) {
      setTrailerEnabledByUser(true);
      setMountTrailer(true);
      setMuted(false);
      return;
    }
    if (trailerState === "playing" && !muted) {
      setMuted(true);
      sendTrailerCommand(trailerFrameRef.current, provider, "mute");
      return;
    }
    setMuted(false);
    sendTrailerCommand(trailerFrameRef.current, provider, "play");
    sendTrailerCommand(trailerFrameRef.current, provider, "unmute");
  };

  const isVideoVisible =
    mountTrailer && Boolean(trailerUrl) && trailerState === "playing" && inViewport;

  const year = media.seasonYear ?? media.startDate?.year ?? null;
  const formatLabel = media.format ? (FORMAT_LABELS[media.format] ?? media.format) : "TV";
  const seasonMeta =
    media.format === "MOVIE"
      ? "Film"
      : seasonCount > 1
        ? `${seasonCount} saisons`
        : total > 0
          ? `${total} épisodes`
          : null;
  const statusLabel = media.status ? (STATUS_LABELS[media.status] ?? media.status) : null;
  const studio = media.studios?.nodes[0]?.name ?? null;

  const watchCtaLabel = resumeInfo
    ? `Reprendre ${formatResumeBadge(resumeInfo.season, resumeInfo.episode)}`
    : "Regarder";

  return (
    <section
      ref={heroRef}
      data-testid="anime-cinema-hero"
      className="relative isolate flex min-h-[460px] flex-col justify-end overflow-hidden bg-transparent pb-10 pt-24 sm:min-h-[520px] lg:min-h-[570px] lg:pb-12 lg:pt-28"
    >
      {/* ——— FOND PANORAMIQUE : Bannière HD + Bande-annonce avec fondu transparent fluide ——— */}
      <div
        className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden"
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, #000 0%, #000 54%, rgba(0,0,0,0.82) 72%, rgba(0,0,0,0.38) 88%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, #000 0%, #000 54%, rgba(0,0,0,0.82) 72%, rgba(0,0,0,0.38) 88%, transparent 100%)",
        }}
      >
        {/* Couche 1 (z-0) : Vidéo bande-annonce en fond (toujours peinte pour éviter le throttling Chrome sur opacity-0) */}
        {mountTrailer && trailerUrl ? (
          <div
            data-testid="hero-background-trailer"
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
              className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-[1.36] border-0"
            />
          </div>
        ) : null}

        {/* Couche 2 (rideau z-10) : Image clé HD masquant tout chargement YouTube jusqu'à lecture active */}
        {preferredBackdrop ? (
          <img
            src={preferredBackdrop}
            alt=""
            referrerPolicy="no-referrer"
            fetchPriority="high"
            onError={() => setBackdropFailed(true)}
            className={cn(
              "absolute inset-0 z-10 h-full w-full object-cover transition-opacity duration-1000",
              isLandscapeArt
                ? "object-[72%_20%] sm:object-[76%_22%]"
                : "scale-110 object-center opacity-55 blur-2xl",
              isVideoVisible ? "opacity-0" : "opacity-100",
            )}
          />
        ) : null}

        {/* Voile atmosphérique latéral harmonisé avec le dégradé de la page */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-20"
          style={{
            background: `linear-gradient(90deg, ${palette.heroScrimColor}f5 0%, ${palette.heroScrimColor}e0 30%, ${palette.heroScrimColor}78 58%, ${palette.heroScrimColor}1f 84%, transparent 100%)`,
          }}
        />
        {/* Voile bas doux pour garantir une lisibilité parfaite même sur mobile */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 z-20 h-56 sm:h-40"
          style={{
            background: `linear-gradient(0deg, ${palette.heroScrimColor}d9 0%, ${palette.heroScrimColor}66 48%, transparent 100%)`,
          }}
        />
        {/* Doux voile supérieur pour le contraste de la barre de navigation */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 z-20 h-28"
          style={{
            background: `linear-gradient(180deg, ${palette.heroScrimColor}b8 0%, ${palette.heroScrimColor}38 55%, transparent 100%)`,
          }}
        />
      </div>

      {/* ——— CONTENU PRINCIPAL BAS-GAUCHE (Logo officiel + métadonnées + actions en 1 ligne) ——— */}
      <div className="relative z-20 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10">
        <div className="max-w-xl lg:max-w-[580px]">
          {/* Logo officiel transparent (Clearlogo) ou titre éditorial de repli */}
          {showLogo && artworkLogoUrl ? (
            <div className="mb-4">
              <h1 className="sr-only">{title}</h1>
              <img
                src={artworkLogoUrl}
                alt={title}
                data-testid="anime-hero-clearlogo"
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    const ratio = img.naturalWidth / img.naturalHeight;
                    if (ratio < 1.15) {
                      setLogoRejected(true);
                    }
                  }
                }}
                onError={() => setLogoRejected(true)}
                className="max-h-20 w-auto max-w-[290px] select-none object-contain object-left drop-shadow-[0_10px_30px_rgba(0,0,0,0.65)] sm:max-h-24 sm:max-w-[360px] lg:max-h-28 lg:max-w-[430px]"
              />
            </div>
          ) : (
            <h1 className="mb-3 font-display text-4xl font-bold leading-[1.04] tracking-[-0.03em] text-balance text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)] sm:text-5xl xl:text-[54px]">
              {title}
            </h1>
          )}

          {/* Métadonnées compactes (format · ★ note · année · saisons · studio) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-white/85 tabular-nums sm:text-[13px]">
            <span className="rounded border border-white/20 bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-white/95 backdrop-blur-sm">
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
            {seasonMeta ? (
              <>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span>{seasonMeta}</span>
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
            {statusLabel && media.status === "RELEASING" ? (
              <>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="text-primary">{statusLabel}</span>
              </>
            ) : null}
          </div>

          {airingCountdown && media.nextAiringEpisode ? (
            <p className="mt-2 inline-flex items-center gap-1.5 font-mono text-[11.5px] text-primary tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              Épisode {media.nextAiringEpisode.episode} dans {airingCountdown}
            </p>
          ) : null}

          {/* Synopsis en français (visible par défaut, flouté avec bouton centré si Anti-Spoiler est activé dans les paramètres) */}
          {synopsis ? (
            <div className="relative mt-3.5 max-w-[560px]">
              <p
                data-testid="anime-hero-synopsis"
                data-blurred={hideSynopsis ? "true" : "false"}
                aria-hidden={hideSynopsis || undefined}
                className={cn(
                  "line-clamp-3 text-[13.5px] leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-[filter,opacity] duration-300 sm:text-sm",
                  hideSynopsis
                    ? "pointer-events-none select-none text-white/75 blur-[6px]"
                    : "text-white/82",
                )}
              >
                {synopsis}
              </p>
              {hideSynopsis ? (
                <div className="absolute inset-0 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setRevealSynopsis(true)}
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

        {/* Barre d'actions cinéma : alignée sur une seule rangée sans jamais renvoyer Partager à la ligne */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:flex-nowrap sm:gap-3">
          <button
            type="button"
            onClick={onWatchClick}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] transition-all hover:bg-white active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            {watchCtaLabel}
          </button>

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

          <button
            type="button"
            onClick={onListToggle}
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
            onClick={onFavoriteToggle}
            aria-label={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            aria-pressed={isFavorite}
            title={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            className={cn(
              "grid h-11 w-11 shrink-0 place-items-center rounded-full border backdrop-blur-md transition-all active:scale-95",
              isFavorite
                ? "border-primary/65 bg-primary/28 text-primary"
                : "border-white/18 bg-white/[0.08] text-white/90 hover:border-white/32 hover:bg-white/[0.16]",
            )}
          >
            <Heart className={cn("h-4 w-4", isFavorite && "fill-primary text-primary")} />
          </button>

          <button
            type="button"
            onClick={onShare}
            aria-label="Partager cet animé"
            title={shared ? "Lien copié" : "Partager"}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white/90 backdrop-blur-md transition-all hover:border-white/32 hover:bg-white/[0.16] active:scale-95"
          >
            {shared ? <Check className="h-4 w-4 text-primary" /> : <Share2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Barre de progression discrète sous le bouton Reprendre */}
        {resumeInfo ? (
          <div className="mt-4 max-w-[240px]" aria-label="Progression de lecture">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/18">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{
                  width: `${Math.max(6, Math.min(100, Math.round(resumeInfo.progressRatio * 100)))}%`,
                }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Contrôle audio discret en bas à droite (uniquement quand une bande-annonce est disponible) */}
      {hasTrailer && mountTrailer ? (
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={
            muted ? "Activer le son de la bande-annonce" : "Couper le son de la bande-annonce"
          }
          title={muted ? "Activer le son" : "Couper le son"}
          className="absolute bottom-8 right-5 z-20 grid h-10 w-10 place-items-center rounded-full border border-white/18 bg-white/[0.08] text-white/90 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/[0.16] hover:text-white active:scale-95 sm:right-8 lg:bottom-10 lg:right-10"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      ) : null}
    </section>
  );
}
