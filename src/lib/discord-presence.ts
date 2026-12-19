/**
 * Nocturia — Discord Rich Presence (moteur pur partagé client / serveur / pont RPC)
 *
 * Construit les activités Discord (`type: 3` Watching -> "Regarde <Titre>")
 * avec code épisode (`S01E01 · Titre`), synopsis tronqué à 128 caractères,
 * pochette + badge lecture/pause et horodatage temps écoulé.
 */

export const DISCORD_ACTIVITY_TYPE_WATCHING = 3 as const;
export const DISCORD_FIELD_MAX_LENGTH = 128;
export const DISCORD_PRESENCE_TTL_MS = 120_000;
export const DISCORD_PRESENCE_EVENT = "nocturia:discord-presence";
export const DISCORD_LOCAL_BRIDGE_URL = "http://127.0.0.1:6469/presence";

export type DiscordPlaybackState = "playing" | "paused";

export interface DiscordPresenceInput {
  animeId: number;
  animeTitle: string;
  season: number;
  episode: number;
  isMovie?: boolean | undefined;
  episodeTitle?: string | null | undefined;
  synopsis?: string | null | undefined;
  showSynopsis?: boolean | undefined;
  coverImage?: string | null | undefined;
  playbackState: DiscordPlaybackState;
  progressSeconds?: number | undefined;
  durationSeconds?: number | undefined;
  pageUrl?: string | null | undefined;
  siteUrl?: string | null | undefined;
  nowMs?: number | undefined;
}

export interface DiscordRichPresenceActivity {
  type: typeof DISCORD_ACTIVITY_TYPE_WATCHING;
  name: string;
  details: string;
  details_url?: string | undefined;
  state?: string | undefined;
  state_url?: string | undefined;
  timestamps?: {
    start?: number | undefined;
    end?: number | undefined;
  };
  assets: {
    large_image?: string | undefined;
    large_text: string;
    large_url?: string | undefined;
    small_image: "play" | "pause";
    small_text: string;
  };
  buttons?: Array<{ label: string; url: string }> | undefined;
}

export interface StoredDiscordPresence {
  discordId: string;
  animeId: number;
  animeTitle: string;
  season: number;
  episode: number;
  isMovie: boolean;
  episodeTitle: string | null;
  synopsis: string | null;
  coverImage: string | null;
  playbackState: DiscordPlaybackState;
  progressSeconds: number;
  durationSeconds: number | null;
  pageUrl: string | null;
  siteUrl: string | null;
  updatedAt: number;
  activity: DiscordRichPresenceActivity;
}

export const SAMPLE_DISCORD_PRESENCE_INPUT: DiscordPresenceInput = {
  animeId: 154587,
  animeTitle: "Frieren",
  season: 1,
  episode: 1,
  isMovie: false,
  episodeTitle: "La fin de l'aventure",
  synopsis:
    "Himmel le Brave et ses compagnons ont terrassé le roi des démons. Alors que la foule en liesse les accueille à la capitale, ils choisissent de prendre des chemins différents.",
  showSynopsis: true,
  coverImage:
    "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg",
  playbackState: "playing",
  progressSeconds: 27,
  durationSeconds: 1440,
  pageUrl: "https://nocturia.app/anime/154587",
  siteUrl: "https://nocturia.app/",
};

export function sanitizePresenceText(value: unknown, maxLength = DISCORD_FIELD_MAX_LENGTH): string {
  if (typeof value !== "string") return "";
  const collapsed = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!collapsed) return "";
  if (collapsed.length <= maxLength) return collapsed;
  const sliceLen = Math.max(1, maxLength - 3);
  const clipped = collapsed.slice(0, sliceLen);
  const lastSpace = clipped.lastIndexOf(" ");
  const clean = lastSpace > sliceLen * 0.65 ? clipped.slice(0, lastSpace) : clipped;
  return `${clean.replace(/[.,;:\-\s]+$/, "")}...`;
}

export function sanitizePresenceHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatEpisodeCode(season: number, episode: number): string {
  const safeSeason = Math.max(0, Math.floor(Number.isFinite(season) ? season : 1));
  const safeEpisode = Math.max(1, Math.floor(Number.isFinite(episode) ? episode : 1));
  if (safeSeason === 0) {
    return `SP${String(safeEpisode).padStart(2, "0")}`;
  }
  return `S${String(safeSeason).padStart(2, "0")}E${String(safeEpisode).padStart(2, "0")}`;
}

export function formatPresenceDetails(params: {
  season: number;
  episode: number;
  isMovie?: boolean | undefined;
  episodeTitle?: string | null | undefined;
  animeTitle: string;
}): string {
  if (params.isMovie) {
    const cleanTitle = sanitizePresenceText(params.animeTitle, 110);
    return sanitizePresenceText(`Film · ${cleanTitle || "Long-métrage"}`, DISCORD_FIELD_MAX_LENGTH);
  }
  const code = formatEpisodeCode(params.season, params.episode);
  const cleanEpTitle = sanitizePresenceText(params.episodeTitle, 108);
  if (!cleanEpTitle) return code;
  return sanitizePresenceText(`${code} · ${cleanEpTitle}`, DISCORD_FIELD_MAX_LENGTH);
}

export function formatPresenceElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function buildDiscordRichPresenceActivity(
  input: DiscordPresenceInput,
): DiscordRichPresenceActivity {
  const nowMs = input.nowMs ?? Date.now();
  const safeTitle = sanitizePresenceText(input.animeTitle, 96) || "Nocturia";
  const details = formatPresenceDetails({
    season: input.season,
    episode: input.episode,
    isMovie: input.isMovie,
    episodeTitle: input.episodeTitle,
    animeTitle: safeTitle,
  });

  const showSynopsis = input.showSynopsis !== false;
  const state = showSynopsis
    ? sanitizePresenceText(input.synopsis, DISCORD_FIELD_MAX_LENGTH) || undefined
    : undefined;

  const progressSec = Math.max(
    0,
    Math.floor(Number.isFinite(input.progressSeconds) ? (input.progressSeconds ?? 0) : 0),
  );
  const durationSec =
    typeof input.durationSeconds === "number" &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds > 0
      ? Math.floor(input.durationSeconds)
      : null;

  const nowSec = Math.floor(nowMs / 1000);
  const startSec = Math.max(0, nowSec - progressSec);
  const endSec =
    durationSec && durationSec > progressSec ? nowSec + (durationSec - progressSec) : undefined;

  const coverUrl = sanitizePresenceHttpUrl(input.coverImage);
  const animeUrl = sanitizePresenceHttpUrl(input.pageUrl);
  let resolvedSiteUrl = sanitizePresenceHttpUrl(input.siteUrl);
  if (!resolvedSiteUrl && animeUrl) {
    try {
      resolvedSiteUrl = `${new URL(animeUrl).origin}/`;
    } catch {
      resolvedSiteUrl = null;
    }
  }
  const isPlaying = input.playbackState === "playing";

  const buttons: Array<{ label: string; url: string }> = [];
  if (animeUrl) {
    buttons.push({ label: "Voir l'animé", url: animeUrl });
  }
  if (resolvedSiteUrl && resolvedSiteUrl !== animeUrl) {
    buttons.push({ label: "Ouvrir Nocturia", url: resolvedSiteUrl });
  }

  return {
    type: DISCORD_ACTIVITY_TYPE_WATCHING,
    name: safeTitle,
    details,
    ...(animeUrl ? { details_url: animeUrl } : {}),
    ...(state ? { state } : {}),
    ...(state && resolvedSiteUrl ? { state_url: resolvedSiteUrl } : {}),
    ...(isPlaying
      ? {
          timestamps: {
            start: startSec,
            ...(endSec ? { end: endSec } : {}),
          },
        }
      : {}),
    assets: {
      ...(coverUrl ? { large_image: coverUrl } : {}),
      large_text: safeTitle,
      ...(animeUrl ? { large_url: animeUrl } : {}),
      small_image: isPlaying ? "play" : "pause",
      small_text: isPlaying ? "Lecture sur Nocturia" : "En pause sur Nocturia",
    },
    ...(buttons.length > 0 ? { buttons: buttons.slice(0, 2) } : {}),
  };
}

export function isPresenceExpired(updatedAt: number, nowMs = Date.now()): boolean {
  return !Number.isFinite(updatedAt) || nowMs - updatedAt > DISCORD_PRESENCE_TTL_MS;
}

export interface BrowserDiscordPresenceSnapshot {
  active: boolean;
  animeId?: number | undefined;
  animeTitle?: string | undefined;
  season?: number | undefined;
  episode?: number | undefined;
  isMovie?: boolean | undefined;
  episodeTitle?: string | null | undefined;
  synopsis?: string | null | undefined;
  coverImage?: string | null | undefined;
  playbackState?: DiscordPlaybackState | undefined;
  progressSeconds?: number | undefined;
  durationSeconds?: number | null | undefined;
  updatedAt: number;
  activity: DiscordRichPresenceActivity | null;
}

declare global {
  interface Window {
    __NOCTURIA_PRESENCE__?: BrowserDiscordPresenceSnapshot | null;
  }
}

/**
 * Publie l'activité courante sur `window.__NOCTURIA_PRESENCE__`, via un CustomEvent
 * et dans `<meta name="nocturia:presence">` pour permettre aux extensions (ex. PreMiD)
 * ou au pont Discord Desktop de lire instantanément l'épisode en cours.
 */
export function publishBrowserDiscordPresence(snapshot: BrowserDiscordPresenceSnapshot | null) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  window.__NOCTURIA_PRESENCE__ = snapshot;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="nocturia:presence"]');
  if (snapshot?.active && snapshot.activity) {
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "nocturia:presence";
      document.head.appendChild(meta);
    }
    meta.content = JSON.stringify({
      animeId: snapshot.animeId,
      animeTitle: snapshot.animeTitle,
      season: snapshot.season,
      episode: snapshot.episode,
      details: snapshot.activity.details,
      state: snapshot.activity.state ?? "",
      playbackState: snapshot.playbackState ?? "playing",
      progressSeconds: snapshot.progressSeconds ?? 0,
      coverImage: snapshot.coverImage ?? "",
      updatedAt: snapshot.updatedAt,
    });
  } else if (meta) {
    meta.remove();
  }

  window.dispatchEvent(
    new CustomEvent<BrowserDiscordPresenceSnapshot | null>(DISCORD_PRESENCE_EVENT, {
      detail: snapshot,
    }),
  );
}
