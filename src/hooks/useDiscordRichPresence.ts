import { useContext, useEffect, useMemo, useRef } from "react";
import { AuthContext } from "@/lib/auth";
import { useThemePreferences } from "@/lib/theme";
import {
  buildDiscordRichPresenceActivity,
  publishBrowserDiscordPresence,
  type BrowserDiscordPresenceSnapshot,
  type DiscordPlaybackState,
  type DiscordRichPresenceActivity,
} from "@/lib/discord-presence";

export interface UseDiscordRichPresenceParams {
  active: boolean;
  animeId: number;
  animeTitle: string;
  season: number;
  episode: number;
  isMovie?: boolean | undefined;
  episodeTitle?: string | null | undefined;
  synopsis?: string | null | undefined;
  coverImage?: string | null | undefined;
  playbackState: DiscordPlaybackState;
  progressSeconds?: number | undefined;
  durationSeconds?: number | undefined;
}

export interface UseDiscordRichPresenceResult {
  isActive: boolean;
  isEnabledInSettings: boolean;
  isDiscordConnected: boolean;
  activity: DiscordRichPresenceActivity | null;
}

const HEARTBEAT_INTERVAL_MS = 30_000;

function sendClearPresence(useBeacon = false) {
  if (typeof window === "undefined") return;
  if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    try {
      const blob = new Blob([JSON.stringify({ active: false })], {
        type: "application/json",
      });
      navigator.sendBeacon("/api/discord/presence", blob);
      return;
    } catch {
      // fall through to fetch
    }
  }
  void fetch("/api/discord/presence", {
    method: "DELETE",
    credentials: "include",
    keepalive: true,
    headers: { "X-Requested-With": "Nocturia-Client" },
  }).catch(() => {
    // ignore network errors during unload or offline mode
  });
}

/**
 * Synchronise automatiquement la Discord Rich Presence pendant le visionnage d'un animé :
 * - Actif uniquement quand le compte Discord est connecté ET l'option est activée dans Paramètres.
 * - Met à jour `/api/discord/presence` + le contrat navigateur (`window.__NOCTURIA_PRESENCE__` / `<meta>`).
 * - Efface immédiatement l'activité dès que l'utilisateur quitte le lecteur ou désactive l'option.
 */
export function useDiscordRichPresence(
  params: UseDiscordRichPresenceParams,
): UseDiscordRichPresenceResult {
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const isAuthenticated = Boolean(authCtx?.isAuthenticated && user);
  const { preferences } = useThemePreferences();

  const isDiscordConnected = Boolean(isAuthenticated && user);
  const isEnabledInSettings = preferences.discordRichPresence;
  const showSynopsis = preferences.discordRichPresenceShowSynopsis;
  const shouldBroadcast = Boolean(
    params.active && isDiscordConnected && isEnabledInSettings && params.animeId > 0,
  );

  const progressSeconds = Math.max(
    0,
    Math.floor(Number.isFinite(params.progressSeconds) ? (params.progressSeconds ?? 0) : 0),
  );
  const durationSeconds =
    typeof params.durationSeconds === "number" &&
    Number.isFinite(params.durationSeconds) &&
    params.durationSeconds > 0
      ? Math.floor(params.durationSeconds)
      : undefined;

  // Bucket progress to 5s increments for activity memoization so timestamps don't thrash every tick
  const quantizedProgress = Math.floor(progressSeconds / 5) * 5;

  const activity = useMemo<DiscordRichPresenceActivity | null>(() => {
    if (!params.active || params.animeId <= 0) return null;
    return buildDiscordRichPresenceActivity({
      animeId: params.animeId,
      animeTitle: params.animeTitle,
      season: params.season,
      episode: params.episode,
      isMovie: params.isMovie,
      episodeTitle: params.episodeTitle,
      synopsis: params.synopsis,
      showSynopsis,
      coverImage: params.coverImage,
      playbackState: params.playbackState,
      progressSeconds: quantizedProgress,
      durationSeconds,
      pageUrl: typeof window !== "undefined" ? window.location.href : null,
    });
  }, [
    durationSeconds,
    params.active,
    params.animeId,
    params.animeTitle,
    params.coverImage,
    params.episode,
    params.episodeTitle,
    params.isMovie,
    params.playbackState,
    params.season,
    params.synopsis,
    quantizedProgress,
    showSynopsis,
  ]);

  const wasBroadcastingRef = useRef(false);
  const latestPayloadRef = useRef<Record<string, unknown> | null>(null);

  // Maintain latest payload ref for periodic heartbeat without resetting interval on every second
  useEffect(() => {
    if (!shouldBroadcast || !activity) {
      latestPayloadRef.current = null;
      return;
    }
    latestPayloadRef.current = {
      active: true,
      animeId: params.animeId,
      animeTitle: params.animeTitle,
      season: params.season,
      episode: params.episode,
      isMovie: Boolean(params.isMovie),
      episodeTitle: params.episodeTitle ?? null,
      synopsis: showSynopsis ? (params.synopsis ?? null) : null,
      showSynopsis,
      coverImage: params.coverImage ?? null,
      playbackState: params.playbackState,
      progressSeconds,
      durationSeconds: durationSeconds ?? null,
      pageUrl: typeof window !== "undefined" ? window.location.href : null,
    };
  }, [
    activity,
    durationSeconds,
    params.animeId,
    params.animeTitle,
    params.coverImage,
    params.episode,
    params.episodeTitle,
    params.isMovie,
    params.playbackState,
    params.season,
    params.synopsis,
    progressSeconds,
    shouldBroadcast,
    showSynopsis,
  ]);

  // Publish on state/episode changes + clear when disabled
  useEffect(() => {
    if (!shouldBroadcast || !activity) {
      if (wasBroadcastingRef.current) {
        wasBroadcastingRef.current = false;
        publishBrowserDiscordPresence(null);
        sendClearPresence(false);
      }
      return;
    }

    wasBroadcastingRef.current = true;
    const now = Date.now();
    const snapshot: BrowserDiscordPresenceSnapshot = {
      active: true,
      animeId: params.animeId,
      animeTitle: params.animeTitle,
      season: params.season,
      episode: params.episode,
      isMovie: Boolean(params.isMovie),
      episodeTitle: params.episodeTitle ?? null,
      synopsis: showSynopsis ? (params.synopsis ?? null) : null,
      coverImage: params.coverImage ?? null,
      playbackState: params.playbackState,
      progressSeconds,
      durationSeconds: durationSeconds ?? null,
      updatedAt: now,
      activity,
    };
    publishBrowserDiscordPresence(snapshot);

    const postUpdate = () => {
      const payload = latestPayloadRef.current;
      if (!payload) return;
      void fetch("/api/discord/presence", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "Nocturia-Client",
        },
        body: JSON.stringify(payload),
      }).catch(() => {
        // ignore transient network errors
      });
    };

    postUpdate();
    const heartbeat = window.setInterval(postUpdate, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.clearInterval(heartbeat);
    };
  }, [
    activity,
    durationSeconds,
    params.animeId,
    params.animeTitle,
    params.coverImage,
    params.episode,
    params.episodeTitle,
    params.isMovie,
    params.playbackState,
    params.season,
    params.synopsis,
    progressSeconds,
    shouldBroadcast,
    showSynopsis,
  ]);

  // Clear presence cleanly on unmount or tab close
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPageHide = () => {
      if (wasBroadcastingRef.current) {
        wasBroadcastingRef.current = false;
        publishBrowserDiscordPresence(null);
        sendClearPresence(true);
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (wasBroadcastingRef.current) {
        wasBroadcastingRef.current = false;
        publishBrowserDiscordPresence(null);
        sendClearPresence(false);
      }
    };
  }, []);

  return {
    isActive: shouldBroadcast && Boolean(activity),
    isEnabledInSettings,
    isDiscordConnected,
    activity,
  };
}
