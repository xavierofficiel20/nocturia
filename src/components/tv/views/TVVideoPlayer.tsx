import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tv } from "lucide-react";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import { buildHeiwaEmbedUrl } from "@/lib/heiwa-seasons";
import { useProfile } from "@/lib/profiles";
import { useDiscordRichPresence } from "@/hooks/useDiscordRichPresence";
import type { DiscordPlaybackState } from "@/lib/discord-presence";

const EMBED_SITE =
  (import.meta.env["VITE_HEIWA_SITE_ID"] as string | undefined)?.trim() || "pk_ugCpAa3QbiMFjy7x";
const HEIWA_ORIGIN = "https://heiwastream.fr";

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
  rootSeasons: {
    anilistId?: number | undefined;
    season: number;
    episodeCount: number;
    name?: string | undefined;
  }[];
  rootTitle: { romaji: string | null; english: string | null; native: string | null };
  rootSynonyms: string[];
  rootYear: number | null;
  targetSeason: number;
  coverImage: string | null;
  synopsis?: string | null | undefined;
  season: number;
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF" | "VO";
}

function parsePositiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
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
  synopsis,
  season,
  episode,
  totalEpisodes,
  language,
}: TVVideoPlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const { addToHistory } = useProfile();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [gutterPx, setGutterPx] = useState(0);
  const [liveSeason, setLiveSeason] = useState(season);
  const [liveEpisode, setLiveEpisode] = useState(episode);
  const [liveProgressSec, setLiveProgressSec] = useState(0);
  const [playbackState, setPlaybackState] = useState<DiscordPlaybackState>("playing");

  // Match AnimePlayer's edge-to-edge scrollbar-gutter compensation for HeiwaStream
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
    ? buildHeiwaEmbedUrl({
        origin: HEIWA_ORIGIN,
        siteKey: EMBED_SITE,
        tmdbId: matched.tmdb,
        type: matched.type,
        season,
        episode,
        lang: language.toLowerCase() as "vostfr" | "vf" | "vo",
      })
    : null;

  // Record initial watch history and keep syncing whenever HeiwaStream changes episode
  useEffect(() => {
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

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== HEIWA_ORIGIN) return;
      try {
        const data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (!data || typeof data !== "object") return;
        const record = data as Record<string, unknown>;
        const eventName = String(
          record["heiwa"] ?? record["event"] ?? record["type"] ?? "",
        ).toLowerCase();
        if (eventName === "play") setPlaybackState("playing");
        if (eventName === "pause" || eventName === "ended") setPlaybackState("paused");
        const nextSeason = parsePositiveInt(record["season"]);
        const nextEpisode = parsePositiveInt(record["episode"]);
        const progressSeconds = Number(
          record["position"] ?? record["currentTime"] ?? record["progressSeconds"],
        );
        if (Number.isFinite(progressSeconds) && progressSeconds >= 0) {
          setLiveProgressSec(Math.floor(progressSeconds));
        }
        if (nextSeason && nextEpisode) {
          setLiveSeason(nextSeason);
          setLiveEpisode(nextEpisode);
          void addToHistory({
            animeId,
            title: displayTitle,
            coverImage,
            season: nextSeason,
            episode: nextEpisode,
            totalEpisodes: totalEpisodes || 12,
            language,
            progressSeconds:
              Number.isFinite(progressSeconds) && progressSeconds >= 0 ? progressSeconds : 0,
          });
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [addToHistory, animeId, coverImage, displayTitle, language, totalEpisodes]);

  useDiscordRichPresence({
    active: Boolean(matched && embedUrl),
    animeId,
    animeTitle: displayTitle,
    season: liveSeason,
    episode: liveEpisode,
    isMovie: matched?.type === "movie",
    synopsis: synopsis ?? null,
    coverImage,
    playbackState,
    progressSeconds: liveProgressSec,
  });

  return (
    <div
      data-tv-section="tv-player-stage"
      className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-black shadow-2xl"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        {isLoading ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#09090d]">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-base font-medium text-muted-foreground">
              Chargement du lecteur HeiwaStream…
            </p>
          </div>
        ) : embedUrl ? (
          <iframe
            ref={iframeRef}
            key={embedUrl}
            src={embedUrl}
            title={`${displayTitle} S${season}E${episode}`}
            scrolling="no"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; fullscreen; picture-in-picture"
            style={gutterPx > 0 ? { width: `calc(100% + ${gutterPx}px)` } : undefined}
            className="h-full w-full border-0 bg-[#09090d]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#0c0c12] p-8 text-center">
            <Tv className="mb-1 h-10 w-10 text-muted-foreground" />
            <p className="font-serif text-2xl font-medium text-foreground">
              Source vidéo introuvable
            </p>
            <p className="text-sm text-muted-foreground">
              Aucun flux HeiwaStream disponible pour « {displayTitle} ».
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
