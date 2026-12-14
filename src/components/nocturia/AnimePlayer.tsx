"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import {
  BookmarkPlus,
  Check,
  Clock,
  EyeOff,
  Focus,
  Keyboard,
  Lightbulb,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Tv,
  Users,
} from "lucide-react";
import { buildHeiwaIframeSandbox, isSuspiciousAdUrl, type AdShieldLevel } from "@/lib/nocturia-pro";
import { useProfile } from "@/lib/profiles";
import { useSiteConfig } from "@/lib/site-config";
import { useThemePreferences } from "@/lib/theme";
import { addEpisodeMoment, setGlobalSleepTimer } from "@/lib/nocturia-extras";
import {
  AMBIENT_GLOW_PRESETS,
  getAmbientGlowHex,
  getPlayerVideoFilterCss,
  PLAYER_SHORTCUTS,
  PLAYER_VIDEO_FILTERS,
  type AmbientGlowPresetId,
  type PlayerVideoFilterId,
} from "@/lib/nocturia-wave2";
import { cn } from "@/lib/utils";

interface PlaybackProgress {
  season: number;
  episode: number;
  updatedAt: number;
  progressSeconds?: number | undefined;
  durationSeconds?: number | undefined;
}

interface AnimePlayerProps {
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
  totalEpisodes: number;
  historyProgress: { season: number; episode: number; progressSeconds?: number } | null;
  isWatchHistoryReady: boolean;
}

const EMBED_SITE = "pk_ugCpAa3QbiMFjy7x";
const HEIWA_ORIGIN = "https://heiwastream.fr";

function validPositiveInteger(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

function validNonNegativeNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function getStoredProgress(animeId: number): PlaybackProgress | null {
  if (typeof window === "undefined") return null;

  for (const key of [`nocturia_progress_${animeId}`, `nocturia_watch_progress_${animeId}`]) {
    try {
      const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
      if (!value || typeof value !== "object") continue;
      const stored = value as Record<string, unknown>;
      const season = validPositiveInteger(stored["season"]);
      const episode = validPositiveInteger(stored["episode"]);
      if (season && episode) {
        return {
          season,
          episode,
          updatedAt: typeof stored["updatedAt"] === "number" ? stored["updatedAt"] : 0,
          progressSeconds:
            typeof stored["progressSeconds"] === "number" ? stored["progressSeconds"] : undefined,
          durationSeconds:
            typeof stored["durationSeconds"] === "number" ? stored["durationSeconds"] : undefined,
        };
      }
    } catch (error) {
      console.warn("[AnimePlayer] Impossible de lire la progression locale:", error);
    }
  }
  return null;
}

function readMessage(value: unknown): Record<string, unknown> | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
}

function getEmbedUrl(tmdbId: number, type: "tv" | "movie", progress: PlaybackProgress): string {
  if (type === "movie") {
    return `${HEIWA_ORIGIN}/embed/movie/${tmdbId}?site=${EMBED_SITE}`;
  }
  return `${HEIWA_ORIGIN}/embed/tv/${tmdbId}/${String(progress.season).padStart(2, "0")}/${String(progress.episode).padStart(2, "0")}?site=${EMBED_SITE}`;
}

function AnimePlayer({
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
  totalEpisodes,
  historyProgress,
  isWatchHistoryReady,
}: AnimePlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const { activeProfileId, addToHistory, watchList, addToWatchList, updateWatchEntry } =
    useProfile();
  const { siteConfig } = useSiteConfig();
  const { preferences, setPlayerToolbarVisible } = useThemePreferences();
  const [initialProgress, setInitialProgress] = useState<PlaybackProgress | null>(null);
  const [isProgressReady, setIsProgressReady] = useState(false);
  const [currentProgress, setCurrentProgress] = useState<PlaybackProgress | null>(null);
  const [lightsOff, setLightsOff] = useState(preferences.playerLightsOff);
  const [ambientGlow, setAmbientGlow] = useState(
    preferences.playerAmbientGlow && siteConfig.playerAmbientGlowDefault && !preferences.dataSaver,
  );
  const [wide, setWide] = useState(
    siteConfig.playerCinemaModeAvailable &&
      (preferences.playerWidth === "cinema" || siteConfig.playerDefaultWidth === "theater"),
  );
  const [focusMode, setFocusMode] = useState(preferences.playerFocusMode);
  const [toolbarVisible, setToolbarVisible] = useState(preferences.playerToolbarVisible);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [studioOpen, setStudioOpen] = useState(false);
  const [videoFilter, setVideoFilter] = useState<PlayerVideoFilterId>("standard");
  const [glowPreset, setGlowPreset] = useState<AmbientGlowPresetId>("auto");
  const [momentDraft, setMomentDraft] = useState("");
  const [momentSaved, setMomentSaved] = useState(false);
  const [episodeMarked, setEpisodeMarked] = useState(false);
  const [gutterPx, setGutterPx] = useState(0);
  const [adShieldLevel, setAdShieldLevel] = useState<AdShieldLevel>(() => {
    if (typeof window === "undefined") return "strict";
    try {
      const saved = window.localStorage.getItem("nocturia:ad-shield-level");
      if (saved === "strict" || saved === "balanced" || saved === "off") return saved;
    } catch {
      // ignore storage errors
    }
    return "strict";
  });
  const [blockedPopupsCount, setBlockedPopupsCount] = useState(0);

  const updateAdShieldLevel = useCallback((next: AdShieldLevel) => {
    setAdShieldLevel(next);
    try {
      window.localStorage.setItem("nocturia:ad-shield-level", next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const cycleAdShieldLevel = useCallback(() => {
    const order: AdShieldLevel[] = ["strict", "balanced", "off"];
    const next = order[(order.indexOf(adShieldLevel) + 1) % order.length] ?? "strict";
    updateAdShieldLevel(next);
  }, [adShieldLevel, updateAdShieldLevel]);

  // Bouclier parent-side : intercepte toute tentative d'ouverture de pop-up/pop-under publicitaire
  useEffect(() => {
    if (typeof window === "undefined" || adShieldLevel === "off") return;
    const nativeOpen = window.open;
    const guardedOpen: typeof window.open = function guardedWindowOpen(url, target, features) {
      const urlStr = typeof url === "string" ? url : url instanceof URL ? url.toString() : "";
      const sameOrigin =
        urlStr.startsWith("/") || (urlStr !== "" && urlStr.startsWith(window.location.origin));
      if (!sameOrigin && (adShieldLevel === "strict" || !urlStr || isSuspiciousAdUrl(urlStr))) {
        setBlockedPopupsCount((count) => count + 1);
        return null;
      }
      return nativeOpen.call(window, url, target, features);
    };
    try {
      window.open = guardedOpen;
    } catch {
      // ignore read-only window.open in restricted environments
    }
    return () => {
      try {
        if (window.open === guardedOpen) {
          window.open = nativeOpen;
        }
      } catch {
        // ignore
      }
    };
  }, [adShieldLevel]);

  // HeiwaStream's embed CSS sets `html { scrollbar-gutter: stable }` globally,
  // reserving a ~15px black strip on the right edge on classic scrollbar devices (pointer: fine).
  // Extending the iframe width by that exact scrollbar width lets the video fill 100% edge-to-edge
  // while the parent's `overflow-hidden` clips only the empty black gutter.
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const updateGutter = () => {
      const isCoarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      if (isCoarse) {
        setGutterPx(0);
        return;
      }
      const probe = document.createElement("div");
      probe.style.cssText =
        "position:fixed;top:-9999px;left:-9999px;width:100px;height:100px;overflow:auto;scrollbar-gutter:stable;scrollbar-width:auto;visibility:hidden;pointer-events:none;";
      document.body.appendChild(probe);
      const width = Math.max(0, probe.offsetWidth - probe.clientWidth);
      document.body.removeChild(probe);
      setGutterPx(width);
    };
    updateGutter();
    window.addEventListener("resize", updateGutter);
    return () => window.removeEventListener("resize", updateGutter);
  }, []);

  useEffect(() => {
    setToolbarVisible(preferences.playerToolbarVisible);
    if (!preferences.playerToolbarVisible) {
      setStudioOpen(false);
    }
  }, [preferences.playerToolbarVisible]);

  useEffect(() => {
    if (!siteConfig.playerCinemaModeAvailable) {
      setWide(false);
    } else if (siteConfig.playerDefaultWidth === "theater") {
      setWide(true);
    }
  }, [siteConfig.playerCinemaModeAvailable, siteConfig.playerDefaultWidth]);

  useEffect(() => {
    if (!siteConfig.playerAmbientGlowDefault) {
      setAmbientGlow(false);
    }
  }, [siteConfig.playerAmbientGlowDefault]);

  const toggleToolbarVisibility = () => {
    const next = !toolbarVisible;
    setToolbarVisible(next);
    if (!next) setStudioOpen(false);
    setPlayerToolbarVisible(next);
  };
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const progressRef = useRef<PlaybackProgress | null>(null);
  const savedProgressRef = useRef<PlaybackProgress | null>(null);
  const savedProfileRef = useRef<string | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    data: resolution,
    isLoading,
    isError,
    error,
  } = useQuery({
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
          rootYear,
          rootAniListId,
          aniListSeasons: rootSeasons,
          targetSeason,
          synonyms,
          rootTitle,
          rootSynonyms,
        },
      }),
    enabled: animeId > 0,
    staleTime: 1000 * 60 * 60 * 24,
    retry: 1,
  });

  const matched = resolution?.matched ? resolution.anime : null;

  useEffect(() => {
    if (!isWatchHistoryReady || isProgressReady) return;

    let localProgress: PlaybackProgress | null = null;
    try {
      localProgress = getStoredProgress(animeId);
    } catch (error) {
      console.warn("[AnimePlayer] Impossible d'accéder au stockage local:", error);
    }

    const cloudSeason = validPositiveInteger(historyProgress?.season);
    const cloudEpisode = validPositiveInteger(historyProgress?.episode);
    const saved =
      cloudSeason && cloudEpisode
        ? {
            season: cloudSeason,
            episode: cloudEpisode,
            updatedAt: 0,
            progressSeconds: historyProgress?.progressSeconds,
          }
        : localProgress;
    const next = saved ?? {
      season: validPositiveInteger(targetSeason) ?? 1,
      episode: 1,
      updatedAt: Date.now(),
    };

    progressRef.current = next;
    savedProgressRef.current = next;
    setInitialProgress(next);
    setCurrentProgress(next);
    setIsProgressReady(true);
  }, [animeId, historyProgress, isProgressReady, isWatchHistoryReady, targetSeason]);

  const syncHistory = useCallback(
    (progress: PlaybackProgress) => {
      if (!activeProfileId) return;
      void addToHistory({
        animeId,
        title: displayTitle,
        coverImage,
        season: progress.season,
        episode: progress.episode,
        totalEpisodes,
        language: "VOSTFR",
        progressSeconds: progress.progressSeconds ?? 0,
      });
    },
    [activeProfileId, addToHistory, animeId, coverImage, displayTitle, totalEpisodes],
  );

  const persistProgress = useCallback(
    (progress: PlaybackProgress, immediate: boolean) => {
      progressRef.current = progress;
      savedProgressRef.current = progress;
      setCurrentProgress(progress);

      try {
        const value = JSON.stringify(progress);
        window.localStorage.setItem(`nocturia_progress_${animeId}`, value);
        window.localStorage.setItem(`nocturia_watch_progress_${animeId}`, value);
      } catch (error) {
        console.error("[AnimePlayer] Impossible d'enregistrer la progression locale:", error);
      }

      if (immediate) {
        if (syncTimerRef.current) {
          clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        syncHistory(progress);
      } else if (!syncTimerRef.current) {
        syncTimerRef.current = setTimeout(() => {
          syncTimerRef.current = null;
          const latest = progressRef.current;
          if (latest) syncHistory(latest);
        }, 5000);
      }
    },
    [animeId, syncHistory],
  );

  const resumeSavedProgress = useCallback(() => {
    const saved = savedProgressRef.current;
    if (!saved || (saved.season <= 1 && saved.episode <= 1)) return;
    iframeRef.current?.contentWindow?.postMessage(
      { heiwa: "episode", season: saved.season, episode: saved.episode },
      HEIWA_ORIGIN,
    );
  }, []);

  useEffect(() => {
    if (
      !isProgressReady ||
      !matched ||
      !activeProfileId ||
      savedProfileRef.current === activeProfileId
    )
      return;
    savedProfileRef.current = activeProfileId;
    const progress = progressRef.current;
    if (progress) syncHistory(progress);
  }, [activeProfileId, isProgressReady, matched, syncHistory]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== HEIWA_ORIGIN || event.source !== iframeRef.current?.contentWindow)
        return;
      const data = readMessage(event.data);
      if (!data) return;

      const nested = readMessage(data["data"]);
      const payload = nested ? { ...data, ...nested } : data;
      const eventName = String(
        payload["event"] ?? payload["type"] ?? payload["heiwa"] ?? "",
      ).toLowerCase();
      if (eventName === "ready") resumeSavedProgress();

      const season = validPositiveInteger(payload["season"] ?? payload["saison"] ?? payload["s"]);
      const episode = validPositiveInteger(payload["episode"] ?? payload["ep"] ?? payload["e"]);
      const previous = progressRef.current;
      const progressSeconds = validNonNegativeNumber(
        payload["currentTime"] ?? payload["time"] ?? payload["position"],
      );
      const durationSeconds = validNonNegativeNumber(payload["duration"]);
      if (!previous || (!season && !episode && progressSeconds === null)) return;

      const next = {
        season: season ?? previous.season,
        episode: episode ?? previous.episode,
        progressSeconds: progressSeconds ?? previous.progressSeconds,
        durationSeconds: durationSeconds ?? previous.durationSeconds,
        updatedAt: Date.now(),
      };
      const episodeChanged = next.season !== previous.season || next.episode !== previous.episode;
      persistProgress(next, episodeChanged);
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [persistProgress, resumeSavedProgress]);

  useEffect(
    () => () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    },
    [],
  );

  // Chronomètre discret de la séance en cours
  useEffect(() => {
    const id = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Raccourcis clavier lecteur : L (Lumières), G (Éclairage), F (Focus)
  useEffect(() => {
    if (!preferences.keyboardShortcuts || !siteConfig.playerKeyboardShortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "l") setLightsOff((v) => !v);
      else if (k === "g") setAmbientGlow((v) => !v);
      else if (k === "f") setFocusMode((v) => !v);
      else if (k === "w" && siteConfig.playerCinemaModeAvailable) setWide((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    preferences.keyboardShortcuts,
    siteConfig.playerCinemaModeAvailable,
    siteConfig.playerKeyboardShortcuts,
  ]);

  const handleMarkEpisodeWatched = () => {
    const ep = currentProgress?.episode ?? 1;
    const existing = watchList.find((w) => w.animeId === animeId);
    const total = totalEpisodes > 0 ? totalEpisodes : (existing?.totalEpisodes ?? 12);
    const reachedEnd = total > 0 && ep >= total;
    if (existing) {
      void updateWatchEntry(animeId, {
        episode: Math.max(existing.episode, ep),
        status: reachedEnd ? "Terminés" : "En cours",
      });
    } else {
      void addToWatchList({
        animeId,
        title: displayTitle,
        coverImage: coverImage ?? null,
        status: reachedEnd ? "Terminés" : "En cours",
        episode: ep,
        totalEpisodes: total,
        language: preferences.defaultLanguage ?? "VOSTFR",
        isFavorite: false,
      });
    }
    setEpisodeMarked(true);
    window.setTimeout(() => setEpisodeMarked(false), 2000);
  };

  const handleSaveMoment = () => {
    const clean = momentDraft.trim();
    if (!clean) return;
    addEpisodeMoment(animeId, currentProgress?.episode ?? 1, clean);
    setMomentDraft("");
    setMomentSaved(true);
    window.setTimeout(() => setMomentSaved(false), 2000);
  };

  const customGlowHex = getAmbientGlowHex(glowPreset);
  const videoFilterCss = getPlayerVideoFilterCss(videoFilter);

  const cycleSleepTimer = () => {
    const steps = [0, 15, 30, 45, 60];
    const next = steps[(steps.indexOf(sleepMinutes) + 1) % steps.length] ?? 0;
    setSleepMinutes(next);
    setGlobalSleepTimer(next);
  };

  const sessionMins = Math.floor(sessionSeconds / 60);
  const sessionLabel =
    sessionMins >= 60
      ? `${Math.floor(sessionMins / 60)}h ${String(sessionMins % 60).padStart(2, "0")}`
      : `${String(sessionMins).padStart(2, "0")}:${String(sessionSeconds % 60).padStart(2, "0")}`;

  const ambientOpacityClass =
    preferences.ambientIntensity === "intense"
      ? lightsOff
        ? "opacity-100"
        : "opacity-90"
      : preferences.ambientIntensity === "doux"
        ? lightsOff
          ? "opacity-65"
          : "opacity-45"
        : lightsOff
          ? "opacity-95"
          : "opacity-70";

  const embedUrl =
    matched && initialProgress ? getEmbedUrl(matched.tmdb, matched.type, initialProgress) : null;

  if (isLoading || !isProgressReady) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-center text-muted-foreground">
        Préparation du lecteur…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <RefreshCw className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
        <h2 className="text-xl font-semibold text-foreground">Erreur de résolution du lecteur</h2>
        <p className="mt-2 text-muted-foreground">
          {error instanceof Error ? error.message : "Impossible de résoudre cet animé."}
        </p>
      </div>
    );
  }

  if (!embedUrl || !matched) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <Tv className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
        <h2 className="text-xl font-semibold text-foreground">Source vidéo introuvable</h2>
        <p className="mt-2 text-muted-foreground">
          Aucun identifiant TMDB Fribb n’a été trouvé pour « {displayTitle} ».
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="anime-player-shell"
      data-player-width={wide ? "cinema" : "normal"}
      className={cn(
        "mx-auto w-full px-4 py-8 transition-all duration-300 sm:px-8",
        wide ? "max-w-[1440px]" : "max-w-6xl",
      )}
    >
      {/* Voile Lumières Éteintes façon salle obscure */}
      {lightsOff ? (
        <button
          type="button"
          aria-label="Rallumer les lumières"
          onClick={() => setLightsOff(false)}
          className="fixed inset-0 z-40 bg-black/88 backdrop-blur-xs transition-opacity"
        />
      ) : null}

      <div className={cn("relative", lightsOff && "z-50")}>
        {/* Barre d'outils salle de projection */}
        <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {matched.type === "tv" ? (
              <p className="font-mono tabular-nums" aria-live="polite">
                En cours : Saison {currentProgress?.season} · Épisode {currentProgress?.episode}
              </p>
            ) : (
              <p className="font-mono">Film · {displayTitle}</p>
            )}
            {preferences.showPlayerSessionTimer ? (
              <span className="hidden items-center gap-1 font-mono text-[11px] text-muted-foreground/80 tabular-nums sm:inline-flex">
                <Clock className="h-3 w-3 text-primary" />
                Séance {sessionLabel}
              </span>
            ) : null}
          </div>
          <div className="no-scrollbar -mx-4 flex flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {toolbarVisible ? (
              <>
                <button
                  type="button"
                  onClick={() => setAmbientGlow((v) => !v)}
                  aria-pressed={ambientGlow}
                  title="Éclairage cinéma (G)"
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:h-9",
                    ambientGlow
                      ? "border-primary/45 bg-primary/18 text-foreground"
                      : "border-white/[0.11] bg-surface text-muted-foreground hover:border-white/25 hover:text-foreground",
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>Éclairage</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightsOff((v) => !v)}
                  aria-pressed={lightsOff}
                  title="Tamiser les lumières (L)"
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:h-9",
                    lightsOff
                      ? "border-primary/50 bg-primary text-primary-foreground"
                      : "border-white/[0.11] bg-surface text-foreground/90 hover:border-white/25",
                  )}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {lightsOff ? "Rallumer" : "Lumières"}
                </button>
                <button
                  type="button"
                  onClick={() => setFocusMode((v) => !v)}
                  aria-pressed={focusMode}
                  title="Mode Focus (F)"
                  className={cn(
                    "hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:inline-flex",
                    focusMode
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.11] bg-surface text-foreground/90 hover:border-white/25",
                  )}
                >
                  <Focus className="h-3.5 w-3.5 text-primary" />
                  Focus
                </button>
                <button
                  type="button"
                  onClick={cycleSleepTimer}
                  title="Minuteur de sommeil"
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:h-9",
                    sleepMinutes > 0
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.11] bg-surface text-foreground/90 hover:border-white/25",
                  )}
                >
                  <Timer className="h-3.5 w-3.5 text-primary" />
                  <span className="font-mono tabular-nums">
                    {sleepMinutes > 0 ? `${sleepMinutes}m` : "Sommeil"}
                  </span>
                </button>
                {siteConfig.playerCinemaModeAvailable ? (
                  <button
                    type="button"
                    onClick={() => setWide((v) => !v)}
                    aria-pressed={wide}
                    className={cn(
                      "hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 lg:inline-flex",
                      wide
                        ? "border-primary/50 bg-primary/18 text-foreground"
                        : "border-white/[0.11] bg-surface text-foreground/90 hover:border-white/25",
                    )}
                  >
                    {wide ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                    {wide ? "Standard" : "Cinéma"}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleMarkEpisodeWatched}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:h-9",
                    episodeMarked
                      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                      : "border-white/[0.11] bg-surface text-foreground/90 hover:border-primary/45",
                  )}
                >
                  <Check className="h-3.5 w-3.5 text-primary" />
                  <span>{episodeMarked ? "Ép. enregistré" : "Marquer vu"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioOpen((v) => !v)}
                  aria-expanded={studioOpen}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:h-9",
                    studioOpen || videoFilter !== "standard" || glowPreset !== "auto"
                      ? "border-primary/50 bg-primary/18 text-foreground"
                      : "border-white/[0.11] bg-surface text-foreground/90 hover:border-white/25",
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                  <span>Studio</span>
                </button>
                <button
                  type="button"
                  onClick={cycleAdShieldLevel}
                  aria-pressed={adShieldLevel !== "off"}
                  data-testid="ad-shield-toggle"
                  title={
                    adShieldLevel === "strict"
                      ? "Bouclier Anti-Pub Strict actif (pop-ups et redirections bloqués dans le lecteur)"
                      : adShieldLevel === "balanced"
                        ? "Bouclier Anti-Pub Équilibré actif (pop-ups bloqués)"
                        : "Bouclier Anti-Pub désactivé — cliquer pour réactiver"
                  }
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95 sm:h-9",
                    adShieldLevel === "strict"
                      ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                      : adShieldLevel === "balanced"
                        ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                        : "border-white/[0.11] bg-surface text-muted-foreground hover:border-white/25 hover:text-foreground",
                  )}
                >
                  {adShieldLevel === "off" ? (
                    <ShieldOff className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  <span>
                    {adShieldLevel === "strict"
                      ? "Anti-Pub"
                      : adShieldLevel === "balanced"
                        ? "Anti-Pub · Doux"
                        : "Anti-Pub · Off"}
                  </span>
                  {blockedPopupsCount > 0 && adShieldLevel !== "off" ? (
                    <span className="font-mono text-[10px] tabular-nums opacity-85">
                      ({blockedPopupsCount})
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  aria-label="Recharger le lecteur"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.11] bg-surface px-3.5 text-xs font-semibold text-foreground/90 transition-colors hover:border-white/25 active:scale-95 sm:h-9"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Recharger</span>
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={toggleToolbarVisibility}
              aria-expanded={toolbarVisible}
              aria-label={
                toolbarVisible ? "Masquer les outils du lecteur" : "Afficher les outils du lecteur"
              }
              title={
                toolbarVisible ? "Masquer les outils du lecteur" : "Afficher les outils du lecteur"
              }
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.11] bg-white/[0.04] px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground active:scale-95 sm:h-9"
            >
              {toolbarVisible ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Masquer</span>
                </>
              ) : (
                <>
                  <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                  <span>Afficher les outils</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Panneau Studio Cinéma pliable : Filtres d'image, Halo ambiant, Marque-page, Raccourcis */}
        {toolbarVisible && studioOpen ? (
          <div className="mb-4 grid gap-4 rounded-2xl border border-white/[0.1] bg-surface/92 p-4 backdrop-blur-xl lg:grid-cols-3">
            <div>
              <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                Étalonnage image
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PLAYER_VIDEO_FILTERS.map((preset) => {
                  const active = videoFilter === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setVideoFilter(preset.id)}
                      title={preset.desc}
                      className={cn(
                        "h-8 rounded-full px-3 text-xs font-medium transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                Teinte du halo cinéma
              </p>
              <div className="flex flex-wrap gap-1.5">
                {AMBIENT_GLOW_PRESETS.map((preset) => {
                  const active = glowPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setGlowPreset(preset.id);
                        if (!ambientGlow) setAmbientGlow(true);
                      }}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                        active
                          ? "border-white/30 bg-white/[0.1] text-foreground"
                          : "border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                      )}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: preset.swatchHex }}
                      />
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                Noter un moment culte (Ép. {currentProgress?.episode ?? 1})
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveMoment();
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={momentDraft}
                  onChange={(e) => setMomentDraft(e.target.value)}
                  placeholder="Ex. 14:20 combat final incroyable…"
                  aria-label="Note de moment culte"
                  maxLength={120}
                  className="h-9 min-w-0 flex-1 rounded-full border border-white/[0.12] bg-background/80 px-3.5 text-xs text-foreground outline-hidden focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={!momentDraft.trim()}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                >
                  {momentSaved ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  )}
                  {momentSaved ? "Ajouté" : "Noter"}
                </button>
              </form>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-foreground/80">
                  <Keyboard className="h-3 w-3 text-primary" />
                  Raccourcis :
                </span>
                {PLAYER_SHORTCUTS.map((s) => (
                  <span key={s.key}>
                    <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                      {s.key}
                    </kbd>{" "}
                    {s.label.split(" ")[0]}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-3.5 sm:flex-row sm:items-center sm:justify-between lg:col-span-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Bouclier Anti-Pub HeiwaStream
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Isole le lecteur via sandbox natif (bloque 100 % des pop-ups, onglets pub et
                  redirections forcées). Passe en « Off » uniquement si un serveur refuse la
                  lecture.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "strict", label: "Strict" },
                    { id: "balanced", label: "Équilibré" },
                    { id: "off", label: "Désactivé" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updateAdShieldLevel(mode.id)}
                    className={cn(
                      "h-8 rounded-full px-3 text-xs font-medium transition-colors",
                      adShieldLevel === mode.id
                        ? mode.id === "off"
                          ? "bg-white/15 text-foreground"
                          : "bg-emerald-500 text-black font-semibold"
                        : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
                <a
                  href={`/watch-party?animeId=${animeId}&title=${encodeURIComponent(displayTitle)}&season=${currentProgress?.season ?? targetSeason}&episode=${currentProgress?.episode ?? 1}&total=${totalEpisodes}${coverImage ? `&cover=${encodeURIComponent(coverImage)}` : ""}`}
                  className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-primary/25"
                >
                  <Users className="h-3.5 w-3.5 text-primary" />
                  Watch Party
                </a>
              </div>
            </div>
          </div>
        ) : null}

        {/* Scène de projection avec éclairage cinéma (Ambilight) autour du lecteur */}
        <div className="relative">
          {ambientGlow ? (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute -inset-4 -z-10 transform-gpu transition-opacity duration-500 sm:-inset-7",
                ambientOpacityClass,
              )}
            >
              {coverImage && glowPreset === "auto" ? (
                <img
                  src={coverImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full scale-105 rounded-[2rem] object-cover opacity-55 blur-[42px] saturate-140"
                />
              ) : (
                <div
                  className="absolute inset-0 rounded-[2rem] opacity-50 blur-[44px]"
                  style={{
                    background: customGlowHex
                      ? `radial-gradient(ellipse at 50% 50%, ${customGlowHex}99, transparent 72%)`
                      : "radial-gradient(ellipse at 50% 50%, color-mix(in oklab, var(--primary) 72%, transparent), transparent 72%)",
                  }}
                />
              )}
            </div>
          ) : null}

          <div
            data-testid="anime-player-stage"
            className={cn(
              "relative aspect-video w-full overflow-hidden rounded-2xl border bg-black transition-all duration-500",
              ambientGlow
                ? "border-white/[0.16] shadow-[0_30px_90px_-18px_color-mix(in_oklab,var(--primary)_45%,rgba(0,0,0,0.95))]"
                : "border-white/[0.1] shadow-[0_28px_70px_-18px_rgba(0,0,0,0.85)]",
            )}
            style={videoFilterCss !== "none" ? { filter: videoFilterCss } : undefined}
          >
            <iframe
              ref={iframeRef}
              key={`${embedUrl}#${reloadNonce}#${adShieldLevel}`}
              src={embedUrl}
              title={displayTitle}
              scrolling="no"
              sandbox={buildHeiwaIframeSandbox(adShieldLevel)}
              referrerPolicy="origin"
              allow="autoplay; fullscreen; picture-in-picture"
              onLoad={resumeSavedProgress}
              className="block h-full w-full border-0 bg-[#09090d]"
              style={
                gutterPx > 0 ? { width: `calc(100% + ${gutterPx}px)`, maxWidth: "none" } : undefined
              }
            />
          </div>
        </div>
      </div>

      {!focusMode ? (
        <section className="mt-5 rounded-2xl border border-line bg-surface/70 p-4 sm:p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Informations
          </h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Titre</dt>
              <dd className="mt-1 truncate font-medium text-foreground">{displayTitle}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Format</dt>
              <dd className="mt-1 font-medium text-foreground">
                {matched.type === "tv" ? "Série TV" : "Film"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">TMDB</dt>
              <dd className="mt-1 font-mono font-medium text-foreground tabular-nums">
                {matched.tmdb}
              </dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}

export default AnimePlayer;
