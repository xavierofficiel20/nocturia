import { useCallback, useEffect, useRef, useState } from "react";
import { SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { AMBIENT_DUCK_EVENT } from "@/lib/ambient-duck";
import { useThemePreferences } from "@/lib/theme";

const AMBIENT_TRACK_SRC = "/assets/aistudio/atlasaudio-calm-621544_bb0fbb1a.mp3";
const DEFAULT_AMBIENT_VOLUME = 0.12;
const FADE_DURATION_MS = 450;
const MUTED_STORAGE_KEY = "nocturia:ambient-music-muted";
const VOLUME_STORAGE_KEY = "nocturia:ambient-music-volume";

function isAnimeDetailPath(pathname: string): boolean {
  return pathname === "/anime" || pathname.startsWith("/anime/");
}

function clampAmbientVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AMBIENT_VOLUME;
  return Math.max(0.03, Math.min(0.35, value));
}

export function AmbientMusic({ pathname }: { pathname: string }) {
  const { preferences } = useThemePreferences();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [ducked, setDucked] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_AMBIENT_VOLUME);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [awaitingGesture, setAwaitingGesture] = useState(true);

  const onAnimeSheet = isAnimeDetailPath(pathname);
  const disabledByPref = !preferences.showAmbientMusic || preferences.dataSaver;
  const shouldPlay = prefsLoaded && !onAnimeSheet && !disabledByPref && !muted && !ducked;

  const ensureAudio = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const audio = new Audio();
    audio.preload = "none";
    audio.loop = true;
    audio.volume = 0;
    audio.src = AMBIENT_TRACK_SRC;
    audioRef.current = audio;
    return audio;
  }, []);

  useEffect(() => {
    const onDuck = (event: Event) => {
      const detail = (event as CustomEvent<{ ducked?: boolean }>).detail;
      setDucked(Boolean(detail?.ducked));
    };
    window.addEventListener(AMBIENT_DUCK_EVENT, onDuck);
    return () => window.removeEventListener(AMBIENT_DUCK_EVENT, onDuck);
  }, []);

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
    const audio = ensureAudio();
    try {
      const wasPaused = audio.paused;
      if (wasPaused) {
        audio.volume = 0;
        await audio.play();
      }
      setIsPlaying(true);
      setAwaitingGesture(false);
      if (wasPaused || (fadeRafRef.current === null && Math.abs(audio.volume - volume) > 0.005)) {
        fadeVolumeTo(audio, volume);
      }
      return true;
    } catch {
      setIsPlaying(false);
      setAwaitingGesture(true);
      return false;
    }
  }, [ensureAudio, fadeVolumeTo, volume]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(MUTED_STORAGE_KEY) === "true") {
        setMuted(true);
      }
      const savedVol = Number(window.localStorage.getItem(VOLUME_STORAGE_KEY));
      if (Number.isFinite(savedVol) && savedVol >= 0.03 && savedVol <= 0.35) {
        setVolume(savedVol);
      }
    } catch {
      // Ignore storage failures in private browsing
    }
    setPrefsLoaded(true);

    return () => {
      stopFade();
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = "";
        audioRef.current = null;
      }
    };
  }, [stopFade]);

  useEffect(() => {
    if (!prefsLoaded) return;
    const audio = audioRef.current;

    if (shouldPlay) {
      if (audio && !awaitingGesture) {
        void attemptPlay();
      }
      return;
    }

    if (audio && !audio.paused) {
      fadeVolumeTo(audio, 0, () => {
        audio.pause();
        setIsPlaying(false);
      });
    } else {
      setIsPlaying(false);
    }
  }, [attemptPlay, awaitingGesture, fadeVolumeTo, prefsLoaded, shouldPlay]);

  const toggleButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!shouldPlay || !awaitingGesture) return;

    const unlock = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && toggleButtonRef.current?.contains(target)) {
        return;
      }
      void attemptPlay();
    };

    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, [attemptPlay, awaitingGesture, shouldPlay]);

  const toggleMute = () => {
    if (!muted && awaitingGesture) {
      if (!onAnimeSheet) {
        void attemptPlay();
      }
      return;
    }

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

  const handleVolumeChange = (nextVal: number) => {
    const clamped = clampAmbientVolume(nextVal);
    setVolume(clamped);
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures
    }
    const audio = audioRef.current;
    if (audio && !audio.paused && shouldPlay) {
      stopFade();
      audio.volume = clamped;
    }
  };

  if (onAnimeSheet || disabledByPref) return null;

  const active = !muted && isPlaying;
  const label = muted
    ? "Activer la musique d'ambiance"
    : awaitingGesture
      ? "Lancer la musique d'ambiance"
      : "Couper la musique d'ambiance";

  return (
    <div className="fixed bottom-6 right-6 z-40 hidden items-center gap-1.5 lg:flex">
      {mixerOpen ? (
        <div className="flex items-center gap-2.5 rounded-full border border-white/[0.14] bg-[#12121a]/95 px-3.5 py-2 shadow-[0_14px_32px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl">
          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
            {Math.round((volume / 0.35) * 100)}%
          </span>
          <input
            type="range"
            min={0.03}
            max={0.35}
            step={0.01}
            value={volume}
            onChange={(e) => handleVolumeChange(Number(e.target.value))}
            aria-label="Volume sonore ambiant"
            className="h-1.5 w-20 cursor-pointer accent-primary"
          />
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setMixerOpen((v) => !v)}
        aria-label="Régler le volume sonore"
        aria-expanded={mixerOpen}
        title="Régler le volume"
        className="hidden h-8 w-8 place-items-center rounded-full border border-white/[0.12] bg-[#12121a]/88 text-muted-foreground shadow-lg backdrop-blur-xl transition-colors hover:border-primary/45 hover:text-foreground lg:grid"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
      </button>

      <button
        ref={toggleButtonRef}
        type="button"
        onClick={toggleMute}
        aria-label={label}
        aria-pressed={!muted}
        title={label}
        className={cn(
          "grid h-10 w-10 place-items-center rounded-full border bg-[#12121a]/88 text-foreground shadow-[0_14px_32px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl transition-colors hover:border-primary/45 hover:bg-primary/20 active:scale-95",
          active ? "border-primary/35 text-primary" : "border-white/[0.14] text-muted-foreground",
        )}
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </div>
  );
}
