import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  FastForward,
  Gauge,
  Languages,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  Server,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Timer,
  X,
} from "lucide-react";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import { useTV } from "@/lib/tv-context";
import { useProfile } from "@/lib/profiles";
import { setGlobalSleepTimer } from "@/lib/nocturia-extras";
import {
  getPlayerVideoFilterCss,
  PLAYER_VIDEO_FILTERS,
  type PlayerVideoFilterId,
} from "@/lib/nocturia-wave2";
import type { TVSubtitleSize, TVSubtitleStyle } from "@/lib/tv-utils";
import { cn } from "@/lib/utils";

const EMBED_SITE = "pk_ugCpAa3QbiMFjy7x";
const HEIWA_ORIGIN = "https://heiwastream.fr";

const SERVERS = [
  { id: "heiwa-1", label: "Serveur Principal (HD)" },
  { id: "heiwa-2", label: "Serveur Miroir 2 (Rapide)" },
  { id: "heiwa-3", label: "Serveur Secours" },
] as const;

const QUALITIES = ["Auto", "1080p", "720p", "480p"] as const;
const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
const AUDIO_TRACKS = ["VOSTFR", "VF", "VO"] as const;

interface TVVideoPlayerProps {
  animeId: number;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
    userPreferred?: string | null;
  };
  format: string | null;
  seasonYear: number | null;
  startYear: number | null;
  synonyms: string[] | null;
  rootAniListId: number;
  rootSeasons: { season: number; episodeCount: number; name?: string | undefined }[];
  rootTitle: { romaji: string | null; english: string | null; native: string | null };
  rootSynonyms: string[];
  rootYear: number | null;
  targetSeason: number;
  coverImage: string | null;
  season: number;
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF" | "VO";
  onLanguageChange: (lang: "VOSTFR" | "VF" | "VO") => void;
  onEpisodeChange: (nextEp: number) => void;
}

function formatClockSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TVVideoPlayer({
  animeId,
  title,
  format,
  seasonYear,
  startYear,
  synonyms,
  rootAniListId,
  rootSeasons,
  rootTitle,
  rootSynonyms,
  rootYear,
  targetSeason,
  coverImage,
  season,
  episode,
  totalEpisodes,
  language,
  onLanguageChange,
  onEpisodeChange,
}: TVVideoPlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const { settings, updateSettings, pushFocusTrap, popFocusTrap, playSound } = useTV();
  const { addToHistory } = useProfile();

  const stageRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const sideCloseRef = useRef<HTMLButtonElement>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(24 * 60);
  const [seekPreview, setSeekPreview] = useState<string | null>(null);
  const [sideMenuOpen, setSideMenuOpen] = useState(false);
  const [serverId, setServerId] = useState<(typeof SERVERS)[number]["id"]>("heiwa-1");
  const [quality, setQuality] = useState<(typeof QUALITIES)[number]>("Auto");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [videoFilter, setVideoFilter] = useState<PlayerVideoFilterId>("standard");
  const [sleepMin, setSleepMin] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [nextEpCountdown, setNextEpCountdown] = useState<number | null>(null);

  const { data: resolution, isLoading } = useQuery({
    queryKey: [
      "heiwa",
      "fribb-embed",
      animeId,
      rootAniListId,
      targetSeason,
      format,
      seasonYear,
      startYear,
    ],
    queryFn: () =>
      findHeiwaAnimeFromAniList({
        data: {
          anilistId: animeId,
          title,
          format,
          seasonYear,
          startYear,
          synonyms,
          rootAniListId,
          aniListSeasons: rootSeasons,
          rootTitle,
          rootSynonyms,
          rootYear,
          targetSeason,
        },
      }),
    staleTime: 1000 * 60 * 30,
  });

  const matched = resolution?.matched ? resolution.anime : null;
  const embedUrl = matched
    ? matched.type === "movie"
      ? `${HEIWA_ORIGIN}/embed/movie/${matched.tmdb}?site=${EMBED_SITE}`
      : `${HEIWA_ORIGIN}/embed/tv/${matched.tmdb}/${String(season).padStart(2, "0")}/${String(episode).padStart(2, "0")}?site=${EMBED_SITE}`
    : null;

  // Reset elapsed timer when episode changes & record watch history
  useEffect(() => {
    setElapsedSeconds(0);
    setNextEpCountdown(null);
    setIsPlaying(true);
    void addToHistory({
      animeId,
      title: displayTitle,
      coverImage,
      season,
      episode,
      totalEpisodes: totalEpisodes || 12,
      language,
    });
  }, [addToHistory, animeId, coverImage, displayTitle, episode, language, season, totalEpisodes]);

  // Listen to player postMessage time updates when available
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== HEIWA_ORIGIN) return;
      try {
        const data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (!data || typeof data !== "object") return;
        const current = Number((data as Record<string, unknown>)["currentTime"]);
        const dur = Number((data as Record<string, unknown>)["duration"]);
        if (Number.isFinite(current) && current >= 0) setElapsedSeconds(current);
        if (Number.isFinite(dur) && dur > 30) setDurationSeconds(dur);
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Gentle simulated playback timer when playing so TV HUD stays live
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => Math.min(durationSeconds, prev + speed));
    }, 1000);
    return () => window.clearInterval(id);
  }, [durationSeconds, isPlaying, speed]);

  // Trigger next episode countdown near end of episode
  useEffect(() => {
    if (
      episode < totalEpisodes &&
      durationSeconds > 60 &&
      elapsedSeconds >= durationSeconds - 15 &&
      nextEpCountdown === null
    ) {
      setNextEpCountdown(10);
    }
  }, [durationSeconds, elapsedSeconds, episode, nextEpCountdown, totalEpisodes]);

  useEffect(() => {
    if (nextEpCountdown === null) return;
    if (nextEpCountdown <= 0) {
      setNextEpCountdown(null);
      if (episode < totalEpisodes) onEpisodeChange(episode + 1);
      return;
    }
    const id = window.setTimeout(() => {
      setNextEpCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [episode, nextEpCountdown, onEpisodeChange, totalEpisodes]);

  // Send postMessage control command to embed when supported + show TV seek feedback
  const postToIframe = useCallback((payload: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(payload, HEIWA_ORIGIN);
    } catch {
      // ignore cross-origin restrictions
    }
  }, []);

  const flashSeekPreview = useCallback((msg: string) => {
    setSeekPreview(msg);
    window.setTimeout(() => {
      setSeekPreview((cur) => (cur === msg ? null : cur));
    }, 1500);
  }, []);

  const handleTogglePlay = useCallback(() => {
    playSound("select");
    setIsPlaying((prev) => {
      const next = !prev;
      postToIframe({ type: next ? "play" : "pause" });
      flashSeekPreview(next ? "Lecture" : "Pause");
      return next;
    });
  }, [flashSeekPreview, playSound, postToIframe]);

  const handleSeek = useCallback(
    (deltaSec: number, label?: string) => {
      playSound("move");
      setElapsedSeconds((prev) => {
        const target = Math.max(0, Math.min(durationSeconds, prev + deltaSec));
        postToIframe({ type: "seek", time: target });
        flashSeekPreview(
          label
            ? `${label} → ${formatClockSeconds(target)}`
            : `${deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`} · ${formatClockSeconds(target)}`,
        );
        return target;
      });
    },
    [durationSeconds, flashSeekPreview, playSound, postToIframe],
  );

  // Listen for TV remote media keys (MediaPlayPause, MediaFastForward, MediaRewind, ChannelUp/Down)
  useEffect(() => {
    const onMediaKey = (e: Event) => {
      const key = (e as CustomEvent<{ key: string }>).detail?.key;
      if (key === "MediaPlayPause") handleTogglePlay();
      else if (key === "MediaFastForward") handleSeek(10);
      else if (key === "MediaRewind") handleSeek(-10);
      else if (key === "MediaTrackNext" || key === "ChannelUp") {
        if (episode < totalEpisodes) onEpisodeChange(episode + 1);
      } else if (key === "MediaTrackPrevious" || key === "ChannelDown") {
        if (episode > 1) onEpisodeChange(episode - 1);
      }
    };
    window.addEventListener("nocturia:tv-media-key", onMediaKey);
    return () => window.removeEventListener("nocturia:tv-media-key", onMediaKey);
  }, [episode, handleSeek, handleTogglePlay, onEpisodeChange, totalEpisodes]);

  // Focus trap for side menu + Back cancels next episode countdown or side menu
  useEffect(() => {
    if (!sideMenuOpen && nextEpCountdown === null) return;
    if (sideMenuOpen) {
      pushFocusTrap("tv-player-menu");
      window.setTimeout(() => sideCloseRef.current?.focus({ preventScroll: true }), 40);
    }
    const onBack = (e: Event) => {
      if (nextEpCountdown !== null) {
        e.preventDefault();
        setNextEpCountdown(null);
        flashSeekPreview("Lecture automatique annulée");
        return;
      }
      if (sideMenuOpen) {
        e.preventDefault();
        setSideMenuOpen(false);
      }
    };
    window.addEventListener("nocturia:tv-back", onBack);
    return () => {
      window.removeEventListener("nocturia:tv-back", onBack);
      if (sideMenuOpen) popFocusTrap("tv-player-menu");
    };
  }, [flashSeekPreview, nextEpCountdown, popFocusTrap, pushFocusTrap, sideMenuOpen]);

  const handleFullscreen = () => {
    playSound("select");
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  };

  const cycleSleep = () => {
    playSound("select");
    const steps = [0, 15, 30, 60];
    const next = steps[(steps.indexOf(sleepMin) + 1) % steps.length] ?? 0;
    setSleepMin(next);
    setGlobalSleepTimer(next);
    flashSeekPreview(next > 0 ? `Minuteur sommeil : ${next} min` : "Minuteur désactivé");
  };

  const progressPct =
    durationSeconds > 0 ? Math.min(100, (elapsedSeconds / durationSeconds) * 100) : 0;
  const filterCss = getPlayerVideoFilterCss(videoFilter);
  const inIntroWindow = elapsedSeconds >= 0 && elapsedSeconds <= 210;
  const inOutroWindow = durationSeconds > 180 && elapsedSeconds >= durationSeconds - 120;

  return (
    <div
      ref={stageRef}
      data-tv-section="tv-player-stage"
      className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-black shadow-2xl"
    >
      {/* Video Frame */}
      <div
        className="relative aspect-video w-full bg-black"
        style={filterCss !== "none" ? { filter: filterCss } : undefined}
      >
        {isLoading ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#09090d]">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-base font-medium text-muted-foreground">
              Chargement du flux TV pour S{season} · Épisode {episode}…
            </p>
          </div>
        ) : embedUrl ? (
          <iframe
            ref={iframeRef}
            key={`${embedUrl}#${serverId}#${reloadNonce}`}
            src={embedUrl}
            title={`${displayTitle} S${season}E${episode}`}
            scrolling="no"
            allow="autoplay; fullscreen; picture-in-picture"
            className="h-full w-full border-0 bg-[#09090d]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#0c0c12] p-8 text-center">
            <p className="font-serif text-2xl font-medium text-foreground">
              Source vidéo en cours de synchronisation
            </p>
            <p className="text-sm text-muted-foreground">
              Essaie un autre serveur dans le menu Options TV ou recharge le lecteur.
            </p>
          </div>
        )}

        {/* Seek / Action Toast Preview */}
        {seekPreview ? (
          <div className="pointer-events-none absolute left-1/2 top-6 z-20 -translate-x-1/2 rounded-2xl border border-white/20 bg-black/85 px-5 py-2.5 font-mono text-base font-semibold text-white shadow-xl">
            {seekPreview}
          </div>
        ) : null}

        {/* Skip Intro / Outro Quick Floating Button */}
        {inIntroWindow ? (
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-player-skip-intro"
            onClick={() => handleSeek(85, "Intro passée")}
            className="tv-focusable absolute bottom-5 right-5 z-20 inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-black/80 px-5 text-sm font-bold text-white shadow-xl"
          >
            <FastForward className="h-4 w-4 text-primary" />
            <span>Passer l'intro (+1m25)</span>
          </button>
        ) : inOutroWindow && episode < totalEpisodes ? (
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-player-skip-outro"
            onClick={() => {
              playSound("select");
              onEpisodeChange(episode + 1);
            }}
            className="tv-focusable absolute bottom-5 right-5 z-20 inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-xl"
          >
            <SkipForward className="h-4 w-4" />
            <span>Passer l'outro → Ép. {episode + 1}</span>
          </button>
        ) : null}

        {/* Next Episode Auto-Countdown Overlay */}
        {nextEpCountdown !== null && episode < totalEpisodes ? (
          <div className="absolute bottom-6 right-6 z-30 w-96 rounded-2xl border border-primary/50 bg-[#0c0c14]/95 p-5 shadow-2xl">
            <p className="font-mono text-xs text-primary">
              Épisode suivant dans {nextEpCountdown}s
            </p>
            <p className="mt-1 font-serif text-xl font-medium text-white">
              Épisode {episode + 1} · {displayTitle}
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  playSound("select");
                  setNextEpCountdown(null);
                  onEpisodeChange(episode + 1);
                }}
                className="tv-focusable h-11 flex-1 rounded-xl bg-primary text-sm font-bold text-primary-foreground"
              >
                Lancer maintenant
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  playSound("back");
                  setNextEpCountdown(null);
                }}
                className="tv-focusable h-11 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white"
              >
                Annuler
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* 10-Foot TV Transport Bar (100% D-Pad operable) */}
      <div className="border-t border-white/[0.1] bg-[#0c0c12] px-6 py-4">
        {/* Progress bar & timecodes */}
        <div className="mb-3.5 flex items-center gap-4">
          <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
            {formatClockSeconds(elapsedSeconds)}
          </span>
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatClockSeconds(durationSeconds)}
          </span>
        </div>

        {/* Large TV Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-prev"
              disabled={episode <= 1}
              onClick={() => {
                playSound("select");
                onEpisodeChange(Math.max(1, episode - 1));
              }}
              aria-label="Épisode précédent"
              className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 text-sm font-semibold text-foreground disabled:opacity-35"
            >
              <SkipBack className="h-4 w-4" />
              <span>Ép. préc.</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-rw"
              onClick={() => handleSeek(-10)}
              aria-label="Reculer de 10 secondes"
              className="tv-focusable inline-flex h-12 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 font-mono text-sm font-semibold text-foreground"
            >
              <Rewind className="h-4 w-4" />
              <span>-10s</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-play"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? "Mettre en pause" : "Reprendre la lecture"}
              className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>{isPlaying ? "Pause" : "Lecture"}</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-ff"
              onClick={() => handleSeek(10)}
              aria-label="Avancer de 10 secondes"
              className="tv-focusable inline-flex h-12 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 font-mono text-sm font-semibold text-foreground"
            >
              <span>+10s</span>
              <FastForward className="h-4 w-4" />
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-next"
              disabled={episode >= totalEpisodes}
              onClick={() => {
                playSound("select");
                onEpisodeChange(Math.min(totalEpisodes, episode + 1));
              }}
              aria-label="Épisode suivant"
              className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 text-sm font-semibold text-foreground disabled:opacity-35"
            >
              <span>Ép. suiv.</span>
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {episode < totalEpisodes ? (
              <button
                type="button"
                data-tv-focusable="true"
                data-tv-id="tv-player-countdown-test"
                onClick={() => {
                  playSound("select");
                  setNextEpCountdown(8);
                }}
                className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-semibold text-muted-foreground"
              >
                <span>Enchaîner Ép. {episode + 1}</span>
              </button>
            ) : null}

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-options"
              onClick={() => {
                playSound("select");
                setSideMenuOpen(true);
              }}
              className="tv-focusable inline-flex h-12 items-center gap-2 rounded-xl border border-primary/45 bg-primary/18 px-5 text-sm font-semibold text-foreground"
            >
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              <span>
                Options ({language} · {quality} · {speed}x)
              </span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-reload"
              onClick={() => {
                playSound("select");
                setReloadNonce((n) => n + 1);
                flashSeekPreview("Rechargement du lecteur…");
              }}
              aria-label="Recharger le lecteur"
              className="tv-focusable grid h-12 w-12 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-foreground"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-player-fullscreen"
              onClick={handleFullscreen}
              aria-label="Plein écran"
              className="tv-focusable grid h-12 w-12 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-foreground"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* TV Player Side Menu Drawer (Server, Quality, Audio/Subs, Speed, Video Filter, Sleep Timer) */}
      {sideMenuOpen ? (
        <div
          data-tv-trap="tv-player-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Options du lecteur TV"
          className="fixed inset-0 z-[85] flex justify-end bg-black/75"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSideMenuOpen(false);
          }}
        >
          <div
            className={cn(
              "flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-white/[0.12] p-7 shadow-2xl",
              settings.performanceMode ? "bg-[#0e0e15]" : "bg-[#0d0d14]/96 backdrop-blur-2xl",
            )}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div>
                  <p className="font-mono text-xs text-primary">
                    S{season} · Épisode {episode}
                  </p>
                  <h3 className="mt-1 font-serif text-2xl font-medium text-foreground">
                    Options de lecture
                  </h3>
                </div>
                <button
                  ref={sideCloseRef}
                  type="button"
                  data-tv-focusable="true"
                  data-tv-autofocus="true"
                  onClick={() => {
                    playSound("back");
                    setSideMenuOpen(false);
                  }}
                  aria-label="Fermer les options du lecteur"
                  className="tv-focusable grid h-11 w-11 place-items-center rounded-xl border border-white/[0.14] bg-white/[0.06] text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Serveur / Source */}
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <Server className="h-3.5 w-3.5 text-primary" />
                  Serveur / Source
                </p>
                <div className="space-y-2">
                  {SERVERS.map((srv) => (
                    <button
                      key={srv.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        setServerId(srv.id);
                        setReloadNonce((n) => n + 1);
                        flashSeekPreview(srv.label);
                      }}
                      className={cn(
                        "tv-focusable flex h-11 w-full items-center justify-between rounded-xl border px-4 text-sm font-semibold",
                        serverId === srv.id
                          ? "border-primary bg-primary/20 text-foreground"
                          : "border-white/[0.1] bg-background/60 text-muted-foreground",
                      )}
                    >
                      <span>{srv.label}</span>
                      {serverId === srv.id ? (
                        <span className="font-mono text-xs text-primary">ACTIF</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio & Langue */}
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <Languages className="h-3.5 w-3.5 text-primary" />
                  Piste Audio / Sous-titres
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {AUDIO_TRACKS.map((track) => (
                    <button
                      key={track}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        onLanguageChange(track);
                        flashSeekPreview(`Piste ${track}`);
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border text-sm font-semibold",
                        language === track
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-foreground",
                      )}
                    >
                      {track}
                    </button>
                  ))}
                </div>
              </div>

              {/* Qualité */}
              <div>
                <p className="mb-2 font-mono text-xs text-muted-foreground">Qualité vidéo</p>
                <div className="grid grid-cols-4 gap-2">
                  {QUALITIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        setQuality(q);
                        postToIframe({ type: "quality", quality: q });
                        flashSeekPreview(`Qualité : ${q}`);
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border font-mono text-xs font-semibold",
                        quality === q
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-foreground",
                      )}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Vitesse de lecture */}
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <Gauge className="h-3.5 w-3.5 text-primary" />
                  Vitesse de lecture
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        setSpeed(sp);
                        postToIframe({ type: "playbackRate", rate: sp });
                        flashSeekPreview(`Vitesse ${sp}x`);
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border font-mono text-xs font-semibold",
                        speed === sp
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-foreground",
                      )}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Sous-titres TV */}
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <Subtitles className="h-3.5 w-3.5 text-primary" />
                  Taille & Style sous-titres
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(["normal", "large", "xlarge"] as TVSubtitleSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        updateSettings({ subtitleSize: sz });
                      }}
                      className={cn(
                        "tv-focusable h-10 rounded-xl border text-xs font-semibold",
                        settings.subtitleSize === sz
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-foreground",
                      )}
                    >
                      {sz === "normal" ? "Normal" : sz === "large" ? "Grand" : "Très grand"}
                    </button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(["classic", "cinema", "high-contrast"] as TVSubtitleStyle[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        updateSettings({ subtitleStyle: st });
                      }}
                      className={cn(
                        "tv-focusable h-10 rounded-xl border text-xs font-semibold",
                        settings.subtitleStyle === st
                          ? "border-primary bg-primary/25 text-white"
                          : "border-white/[0.1] bg-background/60 text-muted-foreground",
                      )}
                    >
                      {st === "classic" ? "Classique" : st === "cinema" ? "Cinéma" : "Contraste+"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Étalonnage & Minuteur */}
              <div>
                <p className="mb-2 font-mono text-xs text-muted-foreground">Étalonnage image</p>
                <div className="flex flex-wrap gap-2">
                  {PLAYER_VIDEO_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        setVideoFilter(f.id);
                      }}
                      className={cn(
                        "tv-focusable h-10 rounded-xl border px-3.5 text-xs font-semibold",
                        videoFilter === f.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-foreground",
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={cycleSleep}
                className="tv-focusable flex h-12 w-full items-center justify-between rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-sm font-semibold text-foreground"
              >
                <span className="inline-flex items-center gap-2">
                  <Timer className="h-4 w-4 text-primary" />
                  Minuteur de sommeil
                </span>
                <span className="font-mono text-xs text-primary">
                  {sleepMin > 0 ? `${sleepMin} min` : "Désactivé"}
                </span>
              </button>
            </div>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                playSound("back");
                setSideMenuOpen(false);
              }}
              className="tv-focusable mt-6 h-12 w-full rounded-2xl bg-primary text-sm font-bold text-primary-foreground"
            >
              Retour à la vidéo
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
