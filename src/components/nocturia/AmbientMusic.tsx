import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

const AMBIENT_TRACK_SRC = "/assets/aistudio/atlasaudio-calm-621544_bb0fbb1a.mp3";
const AMBIENT_VOLUME = 0.12;
const FADE_DURATION_MS = 450;
const MUTED_STORAGE_KEY = "nocturia:ambient-music-muted";

function isAnimeDetailPath(pathname: string): boolean {
  return pathname === "/anime" || pathname.startsWith("/anime/");
}

export function AmbientMusic({ pathname }: { pathname: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [awaitingGesture, setAwaitingGesture] = useState(false);

  const onAnimeSheet = isAnimeDetailPath(pathname);
  const shouldPlay = prefsLoaded && !onAnimeSheet && !muted;

  const stopFade = useCallback(() => {
    if (fadeRafRef.current !== null) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const fadeVolumeTo = useCallback(
    (audio: HTMLAudioElement, targetVolume: number, onComplete?: () => void) => {
      stopFade();
      const startVolume = audio.volume;
      const delta = targetVolume - startVolume;
      if (Math.abs(delta) < 0.002) {
        audio.volume = targetVolume;
        onComplete?.();
        return;
      }

      const startTime = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / FADE_DURATION_MS);
        const nextVolume = Math.max(0, Math.min(1, startVolume + delta * progress));
        audio.volume = nextVolume;
        if (progress < 1) {
          fadeRafRef.current = requestAnimationFrame(step);
        } else {
          fadeRafRef.current = null;
          onComplete?.();
        }
      };
      fadeRafRef.current = requestAnimationFrame(step);
    },
    [stopFade],
  );

  const attemptPlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return false;
    try {
      const wasPaused = audio.paused;
      if (wasPaused) {
        audio.volume = 0;
        await audio.play();
      }
      setIsPlaying(true);
      setAwaitingGesture(false);
      if (wasPaused || (fadeRafRef.current === null && audio.volume < AMBIENT_VOLUME)) {
        fadeVolumeTo(audio, AMBIENT_VOLUME);
      }
      return true;
    } catch {
      setIsPlaying(false);
      setAwaitingGesture(true);
      return false;
    }
  }, [fadeVolumeTo]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(MUTED_STORAGE_KEY) === "true") {
        setMuted(true);
      }
    } catch {
      // Ignore storage failures in private browsing
    }
    setPrefsLoaded(true);

    const audio = new Audio(AMBIENT_TRACK_SRC);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0;
    audioRef.current = audio;

    return () => {
      stopFade();
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, [stopFade]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !prefsLoaded) return;

    if (shouldPlay) {
      void attemptPlay();
      return;
    }

    setAwaitingGesture(false);
    if (!audio.paused) {
      fadeVolumeTo(audio, 0, () => {
        audio.pause();
        setIsPlaying(false);
      });
    } else {
      setIsPlaying(false);
    }
  }, [attemptPlay, fadeVolumeTo, prefsLoaded, shouldPlay]);

  useEffect(() => {
    if (!shouldPlay || !awaitingGesture) return;

    const unlock = () => {
      void attemptPlay();
    };

    window.addEventListener("pointerdown", unlock, { passive: true, once: true });
    window.addEventListener("keydown", unlock, { passive: true, once: true });
    window.addEventListener("touchstart", unlock, { passive: true, once: true });

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, [attemptPlay, awaitingGesture, shouldPlay]);

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    try {
      window.localStorage.setItem(MUTED_STORAGE_KEY, String(nextMuted));
    } catch {
      // Ignore storage failures in private browsing
    }

    if (!nextMuted && !onAnimeSheet) {
      void attemptPlay();
    }
  };

  if (onAnimeSheet) return null;

  const active = !muted && isPlaying;
  const label = muted
    ? "Activer la musique d'ambiance"
    : awaitingGesture
      ? "Lancer la musique d'ambiance"
      : "Couper la musique d'ambiance";

  return (
    <button
      type="button"
      onClick={toggleMute}
      aria-label={label}
      aria-pressed={!muted}
      title={label}
      className={cn(
        "fixed bottom-[84px] right-4 z-40 grid h-10 w-10 place-items-center rounded-full border bg-[#12121a]/88 text-foreground shadow-[0_14px_32px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl transition-colors hover:border-primary/45 hover:bg-primary/20 active:scale-95 lg:bottom-6 lg:right-6",
        active ? "border-primary/35 text-primary" : "border-white/[0.14] text-muted-foreground",
      )}
    >
      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
    </button>
  );
}
