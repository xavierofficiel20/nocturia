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
  if (!frame || !provider) return;

  if (provider === "youtube") {
    frame.contentWindow?.postMessage(
      JSON.stringify({
        event: "command",
        func: muted ? "mute" : "unMute",
        args: [],
      }),
      "*",
    );
    return;
  }

  frame.contentWindow?.postMessage({ method: muted ? "mute" : "unmute", value: muted }, "*");
}
