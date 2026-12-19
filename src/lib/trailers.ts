export interface MediaTrailer {
  id: string;
  site: string;
}

export type TrailerProvider = "youtube" | "dailymotion";

export function trailerProvider(site: string | undefined): TrailerProvider | null {
  const normalized = site?.trim().toLowerCase();
  if (normalized === "youtube") return "youtube";
  if (normalized === "dailymotion") return "dailymotion";
  return null;
}

export function trailerEmbedUrl(
  trailer: MediaTrailer | null | undefined,
  muted: boolean,
): string | null {
  if (!trailer) return null;
  const provider = trailerProvider(trailer.site);
  if (!provider) return null;
  const cleanId = trailer.id.trim();
  if (!cleanId) return null;
  const id = encodeURIComponent(cleanId);

  if (provider === "youtube") {
    return `https://www.youtube.com/embed/${id}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&modestbranding=1&showinfo=0&iv_load_policy=3&disablekb=1&enablejsapi=1&widgetid=1`;
  }

  return `https://www.dailymotion.com/embed/video/${id}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playsinline=1`;
}

export function setTrailerMuted(
  frame: HTMLIFrameElement | null,
  provider: TrailerProvider | null,
  muted: boolean,
) {
  sendTrailerCommand(frame, provider, muted ? "mute" : "unmute");
}

export type TrailerCommand = "mute" | "unmute" | "play" | "pause" | "listen";
export type TrailerPlaybackState = "playing" | "paused" | "buffering" | "ended";

export type TrailerBridgeEvent =
  | { type: "listen-ready" }
  | { type: "ready" }
  | { type: "error"; code: number; reason?: string }
  | {
      type: "state";
      state: TrailerPlaybackState;
      currentTime?: number | undefined;
      duration?: number | undefined;
    }
  | {
      type: "progress";
      currentTime: number;
      duration: number;
    };

export interface StableTrailerOptions {
  muted?: boolean;
  controls?: boolean;
  loop?: boolean;
  origin?: string;
}

/**
 * Builds a stable embed URL with JS API enabled so mute/unmute and play/pause
 * can be controlled via postMessage without ever reloading the iframe.
 * Uses www.youtube.com (with widgetid=1) instead of youtube-nocookie.com so browser
 * sessions do not hit anonymous bot-auth blocks and widget handshakes connect immediately.
 * Pass `loop: false` when callers want natural `ended` events instead of infinite looping.
 */
export function buildStableTrailerEmbedUrl(
  trailer: MediaTrailer | null | undefined,
  options: StableTrailerOptions = {},
): string | null {
  if (!trailer) return null;
  const provider = trailerProvider(trailer.site);
  if (!provider) return null;

  const cleanId = trailer.id.trim();
  if (!cleanId) return null;
  const id = encodeURIComponent(cleanId);
  const mute = options.muted === false ? 0 : 1;
  const controls = options.controls ? 1 : 0;
  const shouldLoop = options.loop !== false;

  if (provider === "youtube") {
    const params = new URLSearchParams({
      autoplay: "1",
      mute: String(mute),
      controls: String(controls),
      disablekb: controls ? "0" : "1",
      fs: controls ? "1" : "0",
      showinfo: "0",
      iv_load_policy: "3",
      modestbranding: "1",
      rel: "0",
      playsinline: "1",
      enablejsapi: "1",
      widgetid: "1",
    });
    if (shouldLoop) {
      params.set("loop", "1");
      params.set("playlist", cleanId);
    }
    if (options.origin) {
      params.set("origin", options.origin);
    }
    return `https://www.youtube.com/embed/${id}?${params.toString()}`;
  }

  return `https://www.dailymotion.com/embed/video/${id}?autoplay=1&mute=${mute}&controls=${controls}&loop=${shouldLoop ? 1 : 0}&playsinline=1&api=postMessage`;
}

export function sendTrailerCommand(
  frame: HTMLIFrameElement | null,
  provider: TrailerProvider | null,
  command: TrailerCommand,
) {
  if (!frame?.contentWindow || !provider) return;

  if (provider === "youtube") {
    if (command === "listen") {
      frame.contentWindow.postMessage(
        JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
        "*",
      );
      return;
    }

    const funcMap: Record<Exclude<TrailerCommand, "listen">, string> = {
      mute: "mute",
      unmute: "unMute",
      play: "playVideo",
      pause: "pauseVideo",
    };
    frame.contentWindow.postMessage(
      JSON.stringify({
        event: "command",
        func: funcMap[command],
        args: [],
      }),
      "*",
    );
    return;
  }

  // Dailymotion postMessage API
  if (command === "listen") return;
  if (command === "mute" || command === "unmute") {
    frame.contentWindow.postMessage({ method: command, value: command === "mute" }, "*");
    return;
  }
  frame.contentWindow.postMessage({ method: command }, "*");
}

function mapYouTubeState(ytState: number): TrailerPlaybackState | null {
  if (ytState === 1) return "playing";
  if (ytState === 2) return "paused";
  if (ytState === 3) return "buffering";
  if (ytState === 0) return "ended";
  return null;
}

/**
 * Parses YouTube / Dailymotion iframe postMessage events into structured playback, progress,
 * ready, or error notifications so callers can hide native chrome until active playback begins
 * and advance when trailers finish naturally.
 */
export function parseTrailerEvent(raw: unknown): TrailerBridgeEvent | null {
  let payload: Record<string, unknown> | null = null;

  if (typeof raw === "string") {
    if (!raw.startsWith("{")) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  } else if (raw && typeof raw === "object") {
    payload = raw as Record<string, unknown>;
  }

  if (!payload) return null;

  if (payload["event"] === "readyToListen") {
    return { type: "listen-ready" };
  }

  if (payload["event"] === "onReady") {
    return { type: "ready" };
  }

  if (payload["event"] === "onError") {
    const code = typeof payload["info"] === "number" ? payload["info"] : 0;
    return { type: "error", code };
  }

  // YouTube onStateChange, initialDelivery, or infoDelivery
  if (payload["event"] === "onStateChange" && typeof payload["info"] === "number") {
    const mapped = mapYouTubeState(payload["info"]);
    return mapped ? { type: "state", state: mapped } : null;
  }

  if (
    (payload["event"] === "infoDelivery" || payload["event"] === "initialDelivery") &&
    payload["info"] &&
    typeof payload["info"] === "object"
  ) {
    const info = payload["info"] as Record<string, unknown>;
    const currentTime =
      typeof info["currentTime"] === "number" && Number.isFinite(info["currentTime"])
        ? info["currentTime"]
        : undefined;
    const duration =
      typeof info["duration"] === "number" && Number.isFinite(info["duration"])
        ? info["duration"]
        : undefined;

    if (typeof info["playerState"] === "number") {
      const mapped = mapYouTubeState(info["playerState"]);
      if (mapped) {
        return { type: "state", state: mapped, currentTime, duration };
      }
    }

    const videoData =
      info["videoData"] && typeof info["videoData"] === "object"
        ? (info["videoData"] as Record<string, unknown>)
        : null;
    const errorCode =
      videoData && typeof videoData["errorCode"] === "string" ? videoData["errorCode"].trim() : "";
    if (errorCode && (info["playerState"] === -1 || videoData?.["isPlayable"] === false)) {
      return { type: "error", code: 0, reason: errorCode };
    }

    if (currentTime !== undefined && duration !== undefined && duration > 0) {
      return { type: "progress", currentTime, duration };
    }
  }

  // Dailymotion events
  const dmEvent = typeof payload["event"] === "string" ? payload["event"] : null;
  if (dmEvent === "playing" || dmEvent === "play") return { type: "state", state: "playing" };
  if (dmEvent === "pause") return { type: "state", state: "paused" };
  if (dmEvent === "waiting") return { type: "state", state: "buffering" };
  if (dmEvent === "ended" || dmEvent === "video_end") return { type: "state", state: "ended" };
  if (dmEvent === "error") return { type: "error", code: 0 };

  return null;
}

/**
 * Parses YouTube / Dailymotion iframe postMessage events into a normalized playback state.
 * Keeps background artwork visible whenever the trailer is paused or buffering so native
 * player chrome (pause icons, scrub bars) never bleeds through the Hero.
 */
export function parseTrailerMessage(raw: unknown): TrailerPlaybackState | null {
  const event = parseTrailerEvent(raw);
  return event?.type === "state" ? event.state : null;
}
