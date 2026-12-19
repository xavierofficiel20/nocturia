"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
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
import {
  buildEpisodeNumbers,
  buildHeiwaEmbedUrl,
  findDisplayTargetForTmdb,
  resolveCumulativeSeasonOneEpisode,
  type DisplaySeason,
  type HeiwaPlayerLang,
  type ResolvedTmdbSeason,
} from "@/lib/heiwa-seasons";
import { EpisodeSelectorPanel } from "@/components/nocturia/EpisodeSelectorPanel";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { DiscordPresenceCard } from "@/components/nocturia/DiscordPresenceCard";
import { useDiscordRichPresence } from "@/hooks/useDiscordRichPresence";
import type { DiscordPlaybackState } from "@/lib/discord-presence";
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
  rootSeasons: {
    anilistId?: number | undefined;
    season: number;
    episodeCount: number;
    name?: string | undefined;
    year?: number | undefined;
    status?: string | null | undefined;
    expectedEpisodes?: number | null | undefined;
  }[];
  rootTitle: { romaji: string | null; english: string | null; native: string | null };
  rootSynonyms: string[];
  rootYear: number | null;
  targetSeason: number;
  coverImage: string | null;
  synopsis?: string | null | undefined;
  totalEpisodes: number;
  historyProgress: { season: number; episode: number; progressSeconds?: number } | null;
  isWatchHistoryReady: boolean;
}

const EMBED_SITE =
  (import.meta.env["VITE_HEIWA_SITE_ID"] as string | undefined)?.trim() || "pk_ugCpAa3QbiMFjy7x";
const HEIWA_ORIGIN = "https://heiwastream.fr";
const EPISODE_CHUNK_SIZE = 50;

function validPositiveInteger(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

function validSeasonInteger(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function readEpisodePosition(tmdbId: number, season: number, episode: number): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(`nocturia_ep_pos_${tmdbId}_${season}_${episode}`);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 5 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function writeEpisodePosition(tmdbId: number, season: number, episode: number, seconds: number) {
  if (typeof window === "undefined" || !Number.isFinite(seconds) || seconds < 0) return;
  try {
    window.localStorage.setItem(
      `nocturia_ep_pos_${tmdbId}_${season}_${episode}`,
      String(Math.floor(seconds)),
    );
  } catch {
    // ignore storage errors
  }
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
  synopsis,
  totalEpisodes,
  historyProgress,
  isWatchHistoryReady,
}: AnimePlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const {
    activeProfileId,
    addToHistory,
    watchList = [],
    addToWatchList,
    updateWatchEntry,
  } = useProfile();
  const { siteConfig } = useSiteConfig();
  const { preferences, setPlayerToolbarVisible, setDiscordRichPresence } = useThemePreferences();

  const [embedTarget, setEmbedTarget] = useState<{ season: number; episode: number } | null>(null);
  const [isProgressReady, setIsProgressReady] = useState(false);
  const [currentProgress, setCurrentProgress] = useState<PlaybackProgress | null>(null);
  const [selectedSeasonView, setSelectedSeasonView] = useState<number>(
    validPositiveInteger(targetSeason) ?? 1,
  );
  const [episodeChunkIndex, setEpisodeChunkIndex] = useState(0);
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
  // Conforme à https://heiwastream.fr/docs/api-regles : par défaut aucun `sandbox` bloquant
  // afin de ne pas interrompre la lecture au bout de quelques minutes ni bloquer les événements.
  const [adShieldLevel, setAdShieldLevel] = useState<AdShieldLevel>(() => {
    if (typeof window === "undefined") return "off";
    try {
      const saved = window.localStorage.getItem("nocturia:ad-shield-level");
      if (saved === "strict" || saved === "balanced" || saved === "off") return saved;
    } catch {
      // ignore storage errors
    }
    return "off";
  });
  const [blockedPopupsCount, setBlockedPopupsCount] = useState(0);
  const [preferredLang, setPreferredLang] = useState<HeiwaPlayerLang | "auto">("auto");
  const [hasLiveAmbientColors, setHasLiveAmbientColors] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<DiscordPlaybackState>("playing");
  const [discordPanelOpen, setDiscordPanelOpen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const ambientStageRef = useRef<HTMLDivElement>(null);
  const stageFrameRef = useRef<HTMLDivElement>(null);
  const episodeGridRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<PlaybackProgress | null>(null);
  const savedProgressRef = useRef<PlaybackProgress | null>(null);
  const embedTargetRef = useRef<{ season: number; episode: number } | null>(null);
  const heiwaReadyRef = useRef(false);
  const resumedOnFirstPlayRef = useRef(false);
  const healedErrorKeysRef = useRef<Set<string>>(new Set());
  const savedProfileRef = useRef<string | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Bouclier parent-side : intercepte toute tentative d'ouverture de pop-up publicitaire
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
      // ignore read-only window.open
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

  // Compense le `scrollbar-gutter: stable` interne de l'embed HeiwaStream sur desktop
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
  const seasonsSource = resolution?.matched
    ? (resolution.seasonsSource ?? "estimated")
    : "estimated";

  // Initialise la saison et l'épisode une fois l'historique ET le mapping TMDB/HeiwaStream prêts
  useEffect(() => {
    if (!isWatchHistoryReady || isLoading || isProgressReady) return;

    let localProgress: PlaybackProgress | null = null;
    try {
      localProgress = getStoredProgress(animeId);
    } catch (err) {
      console.warn("[AnimePlayer] Impossible d'accéder au stockage local:", err);
    }

    const cloudSeason = validSeasonInteger(historyProgress?.season);
    const cloudEpisode = validPositiveInteger(historyProgress?.episode);
    const saved =
      cloudSeason !== null && cloudEpisode
        ? {
            season: cloudSeason,
            episode: cloudEpisode,
            updatedAt: 0,
            progressSeconds: historyProgress?.progressSeconds,
          }
        : localProgress;

    const resolvedInitialSeason =
      validSeasonInteger(resolution?.matched ? resolution.initialSeason : targetSeason) ?? 1;
    const resolvedInitialEpisode =
      validPositiveInteger(resolution?.matched ? resolution.initialEpisode : 1) ?? 1;

    // Si une progression sauvegardée pointe sur une saison qui n'existe pas dans la liste résolue
    // (ex. ancienne sauvegarde S2E1 sur Jujutsu Kaisen alors que TMDB/HeiwaStream n'a que S1),
    // on la recale proprement sur la saison/épisode valide résolu.
    const availableSeasonNums =
      resolution?.matched && Array.isArray(resolution.seasons) && resolution.seasons.length > 0
        ? new Set(resolution.seasons.map((s) => s.season))
        : null;
    const savedIsValid = saved && (!availableSeasonNums || availableSeasonNums.has(saved.season));

    const next: PlaybackProgress = savedIsValid
      ? saved
      : {
          season: resolvedInitialSeason,
          episode: resolvedInitialEpisode,
          updatedAt: Date.now(),
        };

    const nextTarget = { season: next.season, episode: next.episode };
    const initialDisplayMatch =
      resolution?.matched && Array.isArray(resolution.displaySeasons)
        ? findDisplayTargetForTmdb(resolution.displaySeasons, next.season, next.episode)
        : null;
    progressRef.current = next;
    savedProgressRef.current = next;
    embedTargetRef.current = nextTarget;
    heiwaReadyRef.current = false;
    resumedOnFirstPlayRef.current = false;
    setEmbedTarget(nextTarget);
    setCurrentProgress(next);
    setSelectedSeasonView(initialDisplayMatch?.displaySeason ?? next.season);
    setEpisodeChunkIndex(
      Math.floor(((initialDisplayMatch?.displayEpisode ?? next.episode) - 1) / EPISODE_CHUNK_SIZE),
    );
    setIsProgressReady(true);
  }, [
    animeId,
    historyProgress,
    isLoading,
    isProgressReady,
    isWatchHistoryReady,
    resolution,
    targetSeason,
  ]);

  // Liste unifiée des saisons TMDB / HeiwaStream (inclut épisodes exacts API v1 + saison 0 spéciaux)
  const resolvedSeasons = useMemo<ResolvedTmdbSeason[]>(() => {
    const rawFromResolution =
      resolution?.matched && Array.isArray(resolution.seasons) && resolution.seasons.length > 0
        ? resolution.seasons
        : null;

    const base: ResolvedTmdbSeason[] = rawFromResolution
      ? rawFromResolution.map((s) => ({
          season: Math.max(0, Math.floor(Number.isFinite(s.season) ? s.season : 1)),
          episodeCount: Math.max(1, Math.floor(s.episodeCount) || 1),
          name: s.name ?? (s.season === 0 ? "Spéciaux" : `Saison ${s.season}`),
          languages: s.languages,
          year: s.year,
          status: s.status,
          expectedEpisodes: s.expectedEpisodes,
          episodes: s.episodes,
          anilistId: s.anilistId,
        }))
      : rootSeasons.length > 0
        ? rootSeasons.map((s) => ({
            season: Math.max(1, Math.floor(s.season) || 1),
            episodeCount: Math.max(1, Math.floor(s.episodeCount) || 1),
            name: s.name ?? `Saison ${s.season}`,
            year: s.year,
            status: s.status,
            expectedEpisodes: s.expectedEpisodes,
          }))
        : [
            {
              season: Math.max(1, currentProgress?.season ?? targetSeason ?? 1),
              episodeCount: Math.max(1, totalEpisodes || 1),
              name: `Saison ${Math.max(1, currentProgress?.season ?? targetSeason ?? 1)}`,
            },
          ];

    const bySeason = new Map<number, ResolvedTmdbSeason>();
    for (const s of base) {
      const existing = bySeason.get(s.season);
      if (!existing) {
        bySeason.set(s.season, { ...s });
      } else {
        existing.episodeCount = Math.max(existing.episodeCount, s.episodeCount);
        if (!existing.episodes && s.episodes) existing.episodes = s.episodes;
      }
    }

    const activeSeason = currentProgress?.season;
    if (activeSeason !== undefined && !bySeason.has(activeSeason)) {
      bySeason.set(activeSeason, {
        season: activeSeason,
        episodeCount: Math.max(1, currentProgress?.episode ?? 1, totalEpisodes || 1),
        name: activeSeason === 0 ? "Spéciaux" : `Saison ${activeSeason}`,
      });
    }

    return [...bySeason.values()].sort((a, b) => {
      if (a.season === 0 && b.season !== 0) return 1;
      if (b.season === 0 && a.season !== 0) return -1;
      return a.season - b.season;
    });
  }, [
    currentProgress?.episode,
    currentProgress?.season,
    resolution,
    rootSeasons,
    targetSeason,
    totalEpisodes,
  ]);

  // Saisons d'affichage (vraies saisons Saison 1, Saison 2... avec miniatures 16:9, titres français, durées et cible TMDB exacte)
  const displaySeasons = useMemo<DisplaySeason[]>(() => {
    if (
      resolution?.matched &&
      Array.isArray(resolution.displaySeasons) &&
      resolution.displaySeasons.length > 0
    ) {
      return resolution.displaySeasons;
    }
    return resolvedSeasons.map((s) => {
      const nums = buildEpisodeNumbers(
        s.episodeCount,
        currentProgress?.season === s.season ? currentProgress.episode : 1,
        s.episodes,
      );
      const detailMap = new Map((s.episodes ?? []).map((ep) => [ep.episode, ep]));
      return {
        displaySeason: s.season,
        name: s.season === 0 ? "Spéciaux" : `Saison ${s.season}`,
        ...(s.year ? { year: s.year } : {}),
        episodeCount: nums.length,
        thumbnail: null,
        anilistId: s.anilistId ?? null,
        episodes: nums.map((epNum, idx) => {
          const detail = detailMap.get(epNum);
          return {
            displayEpisode: idx + 1,
            tmdbSeason: s.season,
            tmdbEpisode: epNum,
            title: detail?.title ?? null,
            thumbnail: null,
            runtime: null,
            airDate: detail?.airDate ?? null,
            ...(detail?.languages?.length ? { languages: detail.languages } : {}),
          };
        }),
      };
    });
  }, [currentProgress?.episode, currentProgress?.season, resolution, resolvedSeasons]);

  const activeDisplayTarget = useMemo(() => {
    if (!currentProgress) return null;
    return findDisplayTargetForTmdb(
      displaySeasons,
      currentProgress.season,
      currentProgress.episode,
    );
  }, [currentProgress, displaySeasons]);

  const currentDisplaySeason = activeDisplayTarget?.displaySeason ?? currentProgress?.season ?? 1;
  const currentDisplayEpisode =
    activeDisplayTarget?.displayEpisode ?? currentProgress?.episode ?? 1;
  const activeEpisodeMeta = activeDisplayTarget?.episode ?? null;

  const activeDisplaySeasonMeta = useMemo<DisplaySeason>(() => {
    return (
      displaySeasons.find((s) => s.displaySeason === selectedSeasonView) ??
      displaySeasons.find((s) => s.displaySeason === currentDisplaySeason) ??
      displaySeasons[0] ?? {
        displaySeason: 1,
        name: "Saison 1",
        episodeCount: Math.max(1, totalEpisodes || 1),
        thumbnail: null,
        episodes: Array.from({ length: Math.max(1, totalEpisodes || 1) }, (_, idx) => ({
          displayEpisode: idx + 1,
          tmdbSeason: 1,
          tmdbEpisode: idx + 1,
        })),
      }
    );
  }, [currentDisplaySeason, displaySeasons, selectedSeasonView, totalEpisodes]);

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
      } catch (err) {
        console.error("[AnimePlayer] Impossible d'enregistrer la progression locale:", err);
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

  // Sélection manuelle d'un épisode dans l'interface Nocturia :
  // - Conforme à https://heiwastream.fr/docs/api-evenements : si le lecteur est déjà `ready`,
  //   envoie `postMessage({ heiwa: "episode", season, episode })` sans recharger l'iframe.
  // - Sinon met à jour l'URL de l'iframe directement (fonctionne même sur domaine non déclaré).
  const handleSelectEpisode = useCallback(
    (season: number, episode: number) => {
      const safeSeason = Math.max(0, Math.floor(Number.isFinite(season) ? season : 1));
      const safeEpisode = Math.max(1, Math.floor(Number.isFinite(episode) ? episode : 1));
      const nextTarget = { season: safeSeason, episode: safeEpisode };
      const savedPos = matched ? readEpisodePosition(matched.tmdb, safeSeason, safeEpisode) : 0;
      const nextProgress: PlaybackProgress = {
        season: safeSeason,
        episode: safeEpisode,
        updatedAt: Date.now(),
        progressSeconds: savedPos,
      };
      setPlayerError(null);
      resumedOnFirstPlayRef.current = false;

      // Recale la saison d'affichage et la plage d'épisodes correspondantes
      const displayMatch = findDisplayTargetForTmdb(displaySeasons, safeSeason, safeEpisode);
      setSelectedSeasonView(displayMatch?.displaySeason ?? safeSeason);
      const displayEpNum = displayMatch?.displayEpisode ?? safeEpisode;
      setEpisodeChunkIndex(Math.floor((displayEpNum - 1) / EPISODE_CHUNK_SIZE));

      if (heiwaReadyRef.current && iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(
          { heiwa: "episode", season: safeSeason, episode: safeEpisode },
          HEIWA_ORIGIN,
        );
      } else {
        embedTargetRef.current = nextTarget;
        setEmbedTarget(nextTarget);
      }

      persistProgress(nextProgress, true);
    },
    [displaySeasons, matched, persistProgress],
  );

  // Navigation Épisode précédent / suivant (parcourt toutes les saisons d'affichage dans l'ordre)
  const adjacentEpisodes = useMemo(() => {
    if (!currentProgress || displaySeasons.length === 0) {
      return {
        prev: null as { season: number; episode: number } | null,
        next: null as { season: number; episode: number } | null,
      };
    }
    const flat = displaySeasons.flatMap((s) => s.episodes);
    const currentIdx = flat.findIndex(
      (ep) =>
        ep.tmdbSeason === currentProgress.season && ep.tmdbEpisode === currentProgress.episode,
    );
    if (currentIdx < 0) {
      return { prev: null, next: null };
    }
    const prevEp = currentIdx > 0 ? flat[currentIdx - 1] : null;
    const nextEp = currentIdx < flat.length - 1 ? flat[currentIdx + 1] : null;
    return {
      prev: prevEp ? { season: prevEp.tmdbSeason, episode: prevEp.tmdbEpisode } : null,
      next: nextEp ? { season: nextEp.tmdbSeason, episode: nextEp.tmdbEpisode } : null,
    };
  }, [currentProgress, displaySeasons]);

  // N'envoie le postMessage de reprise QUE si la cible enregistrée diffère de l'URL de l'iframe
  const syncIframeEpisodeIfNeeded = useCallback(() => {
    const saved = savedProgressRef.current;
    const loaded = embedTargetRef.current;
    if (!saved || !loaded) return;
    if (saved.season === loaded.season && saved.episode === loaded.episode) return;
    iframeRef.current?.contentWindow?.postMessage(
      { heiwa: "episode", season: Number(saved.season), episode: Number(saved.episode) },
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

  // Écoute officielle des événements HeiwaStream (https://heiwastream.fr/docs/api-evenements & /docs/api-ambiance)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== HEIWA_ORIGIN || event.source !== iframeRef.current?.contentWindow)
        return;
      const data = readMessage(event.data);
      if (!data) return;

      const nested = readMessage(data["data"]);
      const payload = nested ? { ...data, ...nested } : data;
      const eventName = String(
        payload["heiwa"] ?? payload["event"] ?? payload["type"] ?? "",
      ).toLowerCase();

      // 1. Mode ambiant officiel (`colors=1`) : met à jour directement les variables CSS sans re-render React 4×/s
      if (eventName === "colors") {
        if (payload["available"] === true) {
          const average = typeof payload["average"] === "string" ? payload["average"] : null;
          const top = typeof payload["top"] === "string" ? payload["top"] : average;
          const right = typeof payload["right"] === "string" ? payload["right"] : average;
          const bottom = typeof payload["bottom"] === "string" ? payload["bottom"] : average;
          const left = typeof payload["left"] === "string" ? payload["left"] : average;
          if (average && top && right && bottom && left) {
            const stageWrap = ambientStageRef.current;
            if (stageWrap) {
              stageWrap.style.setProperty("--amb-avg", average);
              stageWrap.style.setProperty("--amb-top", top);
              stageWrap.style.setProperty("--amb-right", right);
              stageWrap.style.setProperty("--amb-bottom", bottom);
              stageWrap.style.setProperty("--amb-left", left);
            }
            const frame = stageFrameRef.current;
            if (frame) {
              frame.style.boxShadow = `0 -40px 100px -16px ${top}, 44px 0 100px -16px ${right}, 0 40px 100px -16px ${bottom}, -44px 0 100px -16px ${left}`;
              frame.style.transition = "box-shadow 0.6s linear";
            }
            setHasLiveAmbientColors(true);
          }
        } else if (payload["available"] === false) {
          const frame = stageFrameRef.current;
          if (frame) {
            frame.style.boxShadow = "";
          }
          setHasLiveAmbientColors(false);
        }
        return;
      }

      // 2. Lecteur prêt : active le pilotage postMessage sans rechargement
      if (eventName === "ready") {
        heiwaReadyRef.current = true;
        setPlayerError(null);
        syncIframeEpisodeIfNeeded();
        return;
      }

      // 3. Reprise à la seconde enregistrée au PREMIER `play` (cf. /docs/api-evenements : jamais sur `ready`)
      if (eventName === "play") {
        setPlayerError(null);
        setPlaybackState("playing");
        if (!resumedOnFirstPlayRef.current) {
          resumedOnFirstPlayRef.current = true;
          const cur = progressRef.current;
          const resumeSec =
            cur?.progressSeconds && cur.progressSeconds >= 5
              ? Math.floor(cur.progressSeconds)
              : cur && matched
                ? readEpisodePosition(matched.tmdb, cur.season, cur.episode)
                : 0;
          if (resumeSec >= 5) {
            iframeRef.current?.contentWindow?.postMessage(
              { heiwa: "seek", position: resumeSec },
              HEIWA_ORIGIN,
            );
          }
        }
        return;
      }

      if (eventName === "pause") {
        setPlaybackState("paused");
        return;
      }

      // 4. Fin d'épisode : passage automatique à la saison suivante si dernier épisode de la saison
      if (eventName === "ended") {
        setPlaybackState("paused");
        const cur = progressRef.current;
        if (cur && adjacentEpisodes.next && adjacentEpisodes.next.season !== cur.season) {
          handleSelectEpisode(adjacentEpisodes.next.season, adjacentEpisodes.next.episode);
        }
        return;
      }

      // 5. Événement `error` : auto-réparation si saison > 1 en mode estimé (ex. S2E1 -> S1E25)
      if (eventName === "error") {
        const cur = progressRef.current;
        if (cur && seasonsSource !== "heiwa_api" && cur.season > 1) {
          const healKey = `${cur.season}:${cur.episode}`;
          if (!healedErrorKeysRef.current.has(healKey)) {
            const fallbackEp = resolveCumulativeSeasonOneEpisode(
              resolvedSeasons,
              cur.season,
              cur.episode,
            );
            if (fallbackEp) {
              healedErrorKeysRef.current.add(healKey);
              handleSelectEpisode(1, fallbackEp);
              return;
            }
          }
        }
        setPlayerError("Cet épisode n’est pas disponible sur HeiwaStream pour le moment.");
        return;
      }

      // 6. Progression (`time`) ou changement d'épisode (`episode`)
      const season = validSeasonInteger(payload["season"] ?? payload["saison"] ?? payload["s"]);
      const episode = validPositiveInteger(payload["episode"] ?? payload["ep"] ?? payload["e"]);
      const previous = progressRef.current;
      const progressSeconds = validNonNegativeNumber(
        payload["position"] ?? payload["currentTime"] ?? payload["time"],
      );
      const durationSeconds = validNonNegativeNumber(payload["duration"]);
      if (!previous || (season === null && !episode && progressSeconds === null)) return;

      const next: PlaybackProgress = {
        season: season ?? previous.season,
        episode: episode ?? previous.episode,
        progressSeconds: progressSeconds ?? previous.progressSeconds,
        durationSeconds: durationSeconds ?? previous.durationSeconds,
        updatedAt: Date.now(),
      };
      const episodeChanged = next.season !== previous.season || next.episode !== previous.episode;
      if (episodeChanged) {
        setPlayerError(null);
        resumedOnFirstPlayRef.current = false;
        const displayMatch = findDisplayTargetForTmdb(displaySeasons, next.season, next.episode);
        setSelectedSeasonView(displayMatch?.displaySeason ?? next.season);
        const displayEpNum = displayMatch?.displayEpisode ?? next.episode;
        setEpisodeChunkIndex(Math.floor((displayEpNum - 1) / EPISODE_CHUNK_SIZE));
      } else if (progressSeconds !== null && matched) {
        writeEpisodePosition(matched.tmdb, next.season, next.episode, progressSeconds);
      }
      persistProgress(next, episodeChanged);
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    adjacentEpisodes.next,
    displaySeasons,
    handleSelectEpisode,
    matched,
    persistProgress,
    resolvedSeasons,
    seasonsSource,
    syncIframeEpisodeIfNeeded,
  ]);

  useEffect(
    () => () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    },
    [],
  );

  // Garde l'épisode actif visible dans la grille (sans faire défiler toute la page)
  useEffect(() => {
    const container = episodeGridRef.current;
    if (!container || !currentProgress) return;
    const activeBtn = container.querySelector<HTMLElement>('button[aria-current="true"]');
    if (!activeBtn) return;
    const targetTop =
      activeBtn.offsetTop -
      container.offsetTop -
      container.clientHeight / 2 +
      activeBtn.clientHeight / 2;
    if (Number.isFinite(targetTop)) {
      container.scrollTop = Math.max(0, targetTop);
    }
  }, [currentProgress, selectedSeasonView, episodeChunkIndex]);

  // Chronomètre discret de la séance en cours
  useEffect(() => {
    const id = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Raccourcis clavier lecteur : L (Lumières), G (Éclairage), F (Focus), W (Cinéma)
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
    if (existing && updateWatchEntry) {
      void updateWatchEntry(animeId, {
        episode: Math.max(existing.episode, ep),
        status: reachedEnd ? "Terminés" : "En cours",
      });
    } else if (addToWatchList) {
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
    matched && embedTarget
      ? buildHeiwaEmbedUrl({
          origin: HEIWA_ORIGIN,
          siteKey: EMBED_SITE,
          tmdbId: matched.tmdb,
          type: matched.type,
          season: embedTarget.season,
          episode: embedTarget.episode,
          lang: preferredLang === "auto" ? undefined : preferredLang,
          colors: ambientGlow && glowPreset === "auto",
          hideInternalEpisodes: seasonsSource === "heiwa_api",
        })
      : null;

  const discordPresence = useDiscordRichPresence({
    active: Boolean(matched && isProgressReady && !playerError),
    animeId,
    animeTitle: displayTitle,
    season: currentDisplaySeason,
    episode: currentDisplayEpisode,
    isMovie: matched?.type === "movie",
    episodeTitle: activeEpisodeMeta?.title ?? null,
    synopsis: activeEpisodeMeta?.overview ?? synopsis ?? null,
    coverImage,
    playbackState,
    progressSeconds: currentProgress?.progressSeconds ?? sessionSeconds,
    durationSeconds: currentProgress?.durationSeconds,
  });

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
        <h2 className="font-display text-xl font-semibold text-foreground">
          Erreur de résolution du lecteur
        </h2>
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
        <h2 className="font-display text-xl font-semibold text-foreground">
          Source vidéo introuvable
        </h2>
        <p className="mt-2 text-muted-foreground">
          Aucun flux vidéo compatible n’a été trouvé pour « {displayTitle} ».
        </p>
      </div>
    );
  }

  const showEpisodePanel = matched.type === "tv" && !focusMode;
  const sideBySideEpisodes = showEpisodePanel && !wide;

  return (
    <div
      data-testid="anime-player-shell"
      data-player-width={wide ? "cinema" : "normal"}
      className="mx-auto w-full max-w-[1440px] py-2 transition-all duration-300"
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
        <div className="mb-3.5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {matched.type === "tv" ? (
              <p className="font-mono text-foreground/90 tabular-nums" aria-live="polite">
                En cours :{" "}
                {currentDisplaySeason === 0 ? "Spéciaux" : `Saison ${currentDisplaySeason}`} ·
                Épisode {currentDisplayEpisode}
              </p>
            ) : (
              <p className="font-mono text-foreground/90">Film · {displayTitle}</p>
            )}
            {activeEpisodeMeta?.title ? (
              <span className="max-w-[260px] truncate text-xs text-muted-foreground sm:max-w-[360px]">
                {activeEpisodeMeta.title}
              </span>
            ) : null}
            {preferences.showPlayerSessionTimer ? (
              <span className="hidden items-center gap-1 font-mono text-[11px] text-muted-foreground/80 tabular-nums sm:inline-flex">
                <Clock className="h-3 w-3 text-primary" />
                Séance {sessionLabel}
              </span>
            ) : null}
          </div>

          <div className="no-scrollbar -mx-4 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {toolbarVisible ? (
              <>
                <button
                  type="button"
                  onClick={() => setAmbientGlow((v) => !v)}
                  aria-pressed={ambientGlow}
                  title="Éclairage cinéma (G)"
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                    ambientGlow
                      ? "border-primary/45 bg-primary/20 text-foreground"
                      : "border-white/[0.1] bg-white/[0.05] text-muted-foreground hover:border-white/25 hover:text-foreground",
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
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                    lightsOff
                      ? "border-primary/50 bg-primary text-primary-foreground"
                      : "border-white/[0.1] bg-white/[0.05] text-foreground/90 hover:border-white/25 hover:bg-white/[0.09]",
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
                    "hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95 sm:inline-flex",
                    focusMode
                      ? "border-primary/50 bg-primary/20 text-foreground"
                      : "border-white/[0.1] bg-white/[0.05] text-foreground/90 hover:border-white/25 hover:bg-white/[0.09]",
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
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                    sleepMinutes > 0
                      ? "border-primary/50 bg-primary/20 text-foreground"
                      : "border-white/[0.1] bg-white/[0.05] text-foreground/90 hover:border-white/25 hover:bg-white/[0.09]",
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
                      "hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95 lg:inline-flex",
                      wide
                        ? "border-primary/50 bg-primary/20 text-foreground"
                        : "border-white/[0.1] bg-white/[0.05] text-foreground/90 hover:border-white/25 hover:bg-white/[0.09]",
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
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                    episodeMarked
                      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                      : "border-white/[0.1] bg-white/[0.05] text-foreground/90 hover:border-primary/45 hover:bg-white/[0.09]",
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
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                    studioOpen || videoFilter !== "standard" || glowPreset !== "auto"
                      ? "border-primary/50 bg-primary/20 text-foreground"
                      : "border-white/[0.1] bg-white/[0.05] text-foreground/90 hover:border-white/25 hover:bg-white/[0.09]",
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
                    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                    adShieldLevel === "strict"
                      ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                      : adShieldLevel === "balanced"
                        ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                        : "border-white/[0.1] bg-white/[0.05] text-muted-foreground hover:border-white/25 hover:text-foreground",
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
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-foreground/90 backdrop-blur-md transition-colors hover:border-white/25 hover:bg-white/[0.09] active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Recharger</span>
                </button>
                {discordPresence.isDiscordConnected ? (
                  <button
                    type="button"
                    onClick={() => setDiscordPanelOpen((v) => !v)}
                    aria-expanded={discordPanelOpen}
                    aria-pressed={discordPresence.isActive}
                    data-testid="player-discord-presence-toggle"
                    title={
                      discordPresence.isActive
                        ? "Discord Rich Presence active — cliquer pour voir ou désactiver"
                        : "Discord Rich Presence désactivée — cliquer pour réactiver"
                    }
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium backdrop-blur-md transition-colors active:scale-95",
                      discordPresence.isActive
                        ? "border-[#5865f2]/55 bg-[#5865f2]/20 text-white"
                        : "border-white/[0.1] bg-white/[0.05] text-muted-foreground hover:border-white/25 hover:text-foreground",
                    )}
                  >
                    <DiscordIcon className="h-3.5 w-3.5 text-[#9aa5ff]" />
                    <span>{discordPresence.isActive ? "Discord · Actif" : "Discord · Off"}</span>
                  </button>
                ) : null}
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
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-muted-foreground backdrop-blur-md transition-colors hover:border-white/25 hover:bg-white/[0.09] hover:text-foreground active:scale-95"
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

        {/* Panneau Discord Rich Presence en direct */}
        {toolbarVisible &&
        discordPanelOpen &&
        discordPresence.isDiscordConnected &&
        discordPresence.activity ? (
          <div className="mb-4 flex flex-col gap-4 rounded-2xl border border-[#5865f2]/25 bg-[#12101c]/85 p-4 shadow-[0_24px_64px_-28px_rgba(0,0,0,0.72)] backdrop-blur-2xl md:flex-row md:items-center md:justify-between">
            <DiscordPresenceCard
              animeTitle={discordPresence.activity.name}
              details={discordPresence.activity.details}
              synopsis={
                preferences.discordRichPresenceShowSynopsis
                  ? (discordPresence.activity.state ?? null)
                  : null
              }
              coverImage={discordPresence.activity.assets.large_image ?? coverImage}
              playbackState={playbackState}
              elapsedSeconds={currentProgress?.progressSeconds ?? sessionSeconds}
              buttons={discordPresence.activity.buttons}
              disabled={!preferences.discordRichPresence}
              className="w-full max-w-[440px]"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDiscordRichPresence(!preferences.discordRichPresence)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold transition-all active:scale-[0.98]",
                  preferences.discordRichPresence
                    ? "border border-white/15 bg-white/[0.07] text-white/90 hover:bg-white/[0.14]"
                    : "bg-[#5865f2] text-white hover:bg-[#4752c4]",
                )}
              >
                <DiscordIcon className="h-3.5 w-3.5" />
                {preferences.discordRichPresence
                  ? "Désactiver la Rich Presence"
                  : "Activer la Rich Presence"}
              </button>
              <a
                href="/parametres"
                className="inline-flex h-10 items-center rounded-full border border-white/14 bg-white/[0.05] px-4 text-xs font-medium text-white/80 transition-colors hover:border-white/30 hover:text-white"
              >
                Paramètres Discord
              </a>
            </div>
          </div>
        ) : null}

        {/* Panneau Studio Cinéma pliable */}
        {toolbarVisible && studioOpen ? (
          <div className="mb-4 grid gap-4 rounded-2xl border border-white/[0.11] bg-white/[0.05] p-4 shadow-[0_24px_64px_-28px_rgba(0,0,0,0.72)] backdrop-blur-2xl lg:grid-cols-3">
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
                        "h-8 rounded-lg px-3 text-xs font-medium transition-colors",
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
                        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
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
                  className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-background/80 px-3 text-xs text-foreground outline-hidden focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={!momentDraft.trim()}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground disabled:opacity-40"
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
                  Isole le lecteur via sandbox natif (bloque pop-ups et redirections). Passe en «
                  Désactivé » uniquement si un serveur refuse la lecture.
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
                      "h-8 rounded-lg px-3 text-xs font-medium transition-colors",
                      adShieldLevel === mode.id
                        ? mode.id === "off"
                          ? "bg-white/15 text-foreground"
                          : "bg-emerald-500 font-semibold text-black"
                        : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* Mise en page Cinéma : Lecteur + Sélecteur Saisons & Épisodes côte à côte */}
        {/* Scène lecteur + panneau épisodes + grand fond cinéma ambiant dynamique */}
        <div
          ref={ambientStageRef}
          data-testid="cinema-ambient-backdrop"
          data-ambient-live={
            hasLiveAmbientColors && ambientGlow && glowPreset === "auto" ? "true" : "false"
          }
          className={cn(
            "relative isolate grid gap-5",
            sideBySideEpisodes ? "lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start" : "",
          )}
        >
          {/* Grand halo cinéma plein arrière-plan alimenté en direct par `colors=1` (top, right, bottom, left, average) */}
          {ambientGlow ? (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute -inset-x-8 -inset-y-10 -z-10 overflow-visible transform-gpu transition-opacity duration-500 sm:-inset-x-14 sm:-inset-y-12",
                ambientOpacityClass,
              )}
            >
              {/* Couche live dynamique HeiwaStream (remplace le fond statique dès que les couleurs vidéo arrivent) */}
              {glowPreset === "auto" ? (
                <div
                  className={cn(
                    "absolute inset-0 transition-opacity duration-700",
                    hasLiveAmbientColors ? "opacity-100" : "opacity-0",
                  )}
                  style={{
                    background:
                      "radial-gradient(62% 55% at 50% 0%, var(--amb-top, transparent), transparent 72%), radial-gradient(55% 65% at 100% 50%, var(--amb-right, transparent), transparent 72%), radial-gradient(62% 55% at 50% 100%, var(--amb-bottom, transparent), transparent 72%), radial-gradient(55% 65% at 0% 50%, var(--amb-left, transparent), transparent 72%), radial-gradient(75% 75% at 50% 50%, var(--amb-avg, transparent), transparent 78%)",
                    filter: "blur(56px) saturate(1.35)",
                    transition: "opacity 0.7s ease",
                  }}
                />
              ) : null}

              {/* Couche de repli cinéma (capture de l'épisode actif ou affiche) avant la lecture ou si available: false */}
              {(activeEpisodeMeta?.thumbnail || coverImage) && glowPreset === "auto" ? (
                <img
                  src={activeEpisodeMeta?.thumbnail || coverImage || ""}
                  alt=""
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    "h-full w-full scale-105 rounded-[2.5rem] object-cover blur-[54px] saturate-140 transition-opacity duration-700",
                    hasLiveAmbientColors ? "opacity-0" : "opacity-50",
                  )}
                />
              ) : glowPreset !== "auto" ? (
                <div
                  className="absolute inset-0 rounded-[2.5rem] opacity-55 blur-[52px]"
                  style={{
                    background: customGlowHex
                      ? `radial-gradient(ellipse at 50% 50%, ${customGlowHex}99, transparent 72%)`
                      : "radial-gradient(ellipse at 50% 50%, color-mix(in oklab, var(--primary) 72%, transparent), transparent 72%)",
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {/* Colonne lecteur */}
          <div className="min-w-0">
            <div className="relative">
              <div
                ref={stageFrameRef}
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
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="autoplay; fullscreen; picture-in-picture"
                  onLoad={syncIframeEpisodeIfNeeded}
                  className="block h-full w-full border-0 bg-[#09090d]"
                  style={
                    gutterPx > 0
                      ? { width: `calc(100% + ${gutterPx}px)`, maxWidth: "none" }
                      : undefined
                  }
                />
              </div>
            </div>

            {playerError ? (
              <p
                role="status"
                className="mt-2.5 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200"
              >
                {playerError}
              </p>
            ) : null}

            {/* Barre rapide Épisode précédent / suivant */}
            {matched.type === "tv" && !focusMode ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!adjacentEpisodes.prev}
                  onClick={() =>
                    adjacentEpisodes.prev &&
                    handleSelectEpisode(adjacentEpisodes.prev.season, adjacentEpisodes.prev.episode)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.11] bg-white/[0.05] px-3.5 text-xs font-medium text-foreground/90 backdrop-blur-md transition-colors hover:border-white/25 hover:bg-white/[0.1] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Épisode précédent</span>
                </button>

                <button
                  type="button"
                  disabled={!adjacentEpisodes.next}
                  onClick={() =>
                    adjacentEpisodes.next &&
                    handleSelectEpisode(adjacentEpisodes.next.season, adjacentEpisodes.next.episode)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.16] bg-white/[0.09] px-3.5 text-xs font-semibold text-foreground backdrop-blur-md transition-colors hover:border-white/30 hover:bg-white/[0.14] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <span>Épisode suivant</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {/* Panneau Saisons & Épisodes enrichi (vraies saisons + miniatures 16:9 + titres français + durées) */}
          {showEpisodePanel ? (
            <EpisodeSelectorPanel
              displaySeasons={displaySeasons}
              activeSeasonMeta={activeDisplaySeasonMeta}
              currentTmdbSeason={currentProgress?.season ?? 1}
              currentTmdbEpisode={currentProgress?.episode ?? 1}
              currentDisplaySeason={currentDisplaySeason}
              currentDisplayEpisode={currentDisplayEpisode}
              onSelectDisplaySeason={(seasonNum) => {
                setSelectedSeasonView(seasonNum);
                setEpisodeChunkIndex(0);
              }}
              onSelectEpisode={handleSelectEpisode}
              preferredLang={preferredLang}
              onSelectLang={(lang) => {
                heiwaReadyRef.current = false;
                setPreferredLang(lang);
              }}
              sideBySide={sideBySideEpisodes}
              fallbackCover={coverImage}
              episodeChunkIndex={episodeChunkIndex}
              onSelectChunkIndex={setEpisodeChunkIndex}
              episodeGridRef={episodeGridRef}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default AnimePlayer;
