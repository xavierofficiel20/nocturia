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
  const id = encodeURIComponent(trailer.id);

  if (provider === "youtube") {
    return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&modestbranding=1&showinfo=0&iv_load_policy=3&disablekb=1&enablejsapi=1`;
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

export interface StableTrailerOptions {
  muted?: boolean;
  controls?: boolean;
  origin?: string;
}

/**
 * Builds a stable embed URL with JS API enabled so mute/unmute and play/pause
 * can be controlled via postMessage without ever reloading the iframe.
 */
export function buildStableTrailerEmbedUrl(
  trailer: MediaTrailer | null | undefined,
  options: StableTrailerOptions = {},
): string | null {
  if (!trailer) return null;
  const provider = trailerProvider(trailer.site);
  if (!provider) return null;

  const id = encodeURIComponent(trailer.id);
  const mute = options.muted === false ? 0 : 1;
  const controls = options.controls ? 1 : 0;

  if (provider === "youtube") {
    const params = new URLSearchParams({
      autoplay: "1",
      mute: String(mute),
      controls: String(controls),
      disablekb: controls ? "0" : "1",
      fs: controls ? "1" : "0",
      iv_load_policy: "3",
      modestbranding: "1",
      rel: "0",
      playsinline: "1",
      loop: "1",
      playlist: trailer.id,
      enablejsapi: "1",
    });
    if (options.origin) {
      params.set("origin", options.origin);
    }
    return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
  }

  return `https://www.dailymotion.com/embed/video/${id}?autoplay=1&mute=${mute}&controls=${controls}&loop=1&playsinline=1&api=postMessage`;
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

/**
 * Parses YouTube / Dailymotion iframe postMessage events into a normalized playback state.
 * Keeps background artwork visible whenever the trailer is paused or buffering so native
 * player chrome (pause icons, scrub bars) never bleeds through the Hero.
 */
export function parseTrailerMessage(raw: unknown): TrailerPlaybackState | null {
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

  // YouTube onStateChange or infoDelivery
  let ytState: number | null = null;
  if (payload["event"] === "onStateChange" && typeof payload["info"] === "number") {
    ytState = payload["info"];
  } else if (
    payload["event"] === "infoDelivery" &&
    payload["info"] &&
    typeof payload["info"] === "object" &&
    typeof (payload["info"] as Record<string, unknown>)["playerState"] === "number"
  ) {
    ytState = (payload["info"] as Record<string, unknown>)["playerState"] as number;
  }

  if (ytState !== null) {
    if (ytState === 1) return "playing";
    if (ytState === 2) return "paused";
    if (ytState === 3) return "buffering";
    if (ytState === 0) return "ended";
    return null;
  }

  // Dailymotion events
  const dmEvent = typeof payload["event"] === "string" ? payload["event"] : null;
  if (dmEvent === "playing" || dmEvent === "play") return "playing";
  if (dmEvent === "pause") return "paused";
  if (dmEvent === "waiting") return "buffering";
  if (dmEvent === "ended" || dmEvent === "video_end") return "ended";

  return null;
}
