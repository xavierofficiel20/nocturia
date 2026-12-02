"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import { RefreshCw, Tv } from "lucide-react";
import { useProfile } from "@/lib/profiles";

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
  const { activeProfileId, addToHistory } = useProfile();
  const [initialProgress, setInitialProgress] = useState<PlaybackProgress | null>(null);
  const [isProgressReady, setIsProgressReady] = useState(false);
  const [currentProgress, setCurrentProgress] = useState<PlaybackProgress | null>(null);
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
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-10">
      <div className="relative w-full aspect-video overflow-hidden rounded-xl">
        <iframe
          ref={iframeRef}
          key={embedUrl}
          src={embedUrl}
          title={displayTitle}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          onLoad={resumeSavedProgress}
          style={{ width: "calc(100% + 2px)", height: "100%", border: 0 }}
          className="absolute inset-0 -left-[1px] block h-full border-0"
        />
      </div>
      {matched.type === "tv" ? (
        <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
          En cours : Saison {currentProgress?.season} · Épisode {currentProgress?.episode}
        </p>
      ) : null}
      <section className="mt-5 rounded-xl border border-line bg-surface/70 p-4 sm:p-5">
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
            <dd className="mt-1 font-mono font-medium text-foreground">{matched.tmdb}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

export default AnimePlayer;
