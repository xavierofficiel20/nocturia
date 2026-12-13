import { useEffect, useRef, useState } from "react";
import {
  Disc3,
  ExternalLink,
  Heart,
  Loader2,
  Pause,
  Play,
  Search,
  Shuffle,
  SkipForward,
  Volume2,
} from "lucide-react";
import { setAmbientMusicDucked } from "@/lib/ambient-duck";
import { cn } from "@/lib/utils";

export interface JukeboxTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  previewUrl: string;
  artwork: string | null;
  releaseYear: string | null;
  durationMs: number;
  appleMusicUrl: string | null;
}

const PRESET_QUERIES = [
  { label: "YOASOBI", q: "YOASOBI" },
  { label: "Frieren", q: "YOASOBI Yuusha" },
  { label: "Dandadan", q: "Creepy Nuts Otonoke" },
  { label: "Jujutsu Kaisen", q: "King Gnu SPECIALZ" },
  { label: "Demon Slayer", q: "LiSA Gurenge" },
  { label: "L'Attaque des Titans", q: "Linked Horizon" },
  { label: "Chainsaw Man", q: "Kenshi Yonezu KICK BACK" },
  { label: "One Piece", q: "Ado New Genesis" },
] as const;

const FAV_STORAGE_KEY = "nocturia:jukebox-favorites:v1";

export function OpEdJukeboxTool() {
  const [query, setQuery] = useState("YOASOBI");
  const [tracks, setTracks] = useState<JukeboxTrack[]>([]);
  const [favorites, setFavorites] = useState<JukeboxTrack[]>([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTrack, setCurrentTrack] = useState<JukeboxTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [volume, setVolume] = useState(0.65);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FAV_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as JukeboxTrack[];
        if (Array.isArray(parsed)) setFavorites(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const searchTracks = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/hub/themes?q=${encodeURIComponent(clean)}&limit=12`);
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        tracks?: JukeboxTrack[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Impossible de trouver ces musiques pour le moment.");
        setTracks([]);
      } else {
        setTracks(data.tracks ?? []);
      }
    } catch {
      setError("La recherche musicale n'a pas répondu. Réessayez dans un instant.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void searchTracks("YOASOBI");
  }, []);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      setAmbientMusicDucked(false);
    };
  }, []);

  const playTrack = (track: JukeboxTrack) => {
    if (currentTrack?.id === track.id && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
        setAmbientMusicDucked(false);
      } else {
        setAmbientMusicDucked(true);
        void audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => undefined);
      }
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const audio = new Audio(track.previewUrl);
    audio.volume = volume;
    audio.ontimeupdate = () => {
      if (audio.duration > 0) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    };
    audio.onended = () => {
      setIsPlaying(false);
      setProgress(0);
      setAmbientMusicDucked(false);
    };
    audioRef.current = audio;
    setCurrentTrack(track);
    setProgress(0);
    setAmbientMusicDucked(true);
    void audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        setIsPlaying(false);
        setAmbientMusicDucked(false);
      });
  };

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    if (audioRef.current) audioRef.current.volume = next;
  };

  const toggleFavorite = (track: JukeboxTrack) => {
    setFavorites((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      const next = exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev].slice(0, 40);
      try {
        window.localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const displayedTracks = showFavoritesOnly ? favorites : tracks;

  const playRandom = () => {
    if (displayedTracks.length === 0) return;
    const picked = displayedTracks[Math.floor(Math.random() * displayedTracks.length)];
    if (picked) playTrack(picked);
  };

  const playNext = () => {
    if (displayedTracks.length === 0) return;
    const idx = displayedTracks.findIndex((t) => t.id === currentTrack?.id);
    const next = displayedTracks[(idx + 1) % displayedTracks.length];
    if (next) playTrack(next);
  };

  return (
    <div className="space-y-6">
      {/* Recherche & suggestions */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl font-medium text-foreground">
              Génériques et bandes originales
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Recherchez un titre, un artiste ou un animé pour écouter un extrait.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFavoritesOnly((v) => !v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors",
                showFavoritesOnly
                  ? "border-primary/45 bg-primary/16 text-foreground"
                  : "border-white/[0.1] bg-white/[0.03] text-muted-foreground hover:text-foreground",
              )}
            >
              <Heart
                className={cn("h-3.5 w-3.5", showFavoritesOnly && "fill-primary text-primary")}
              />
              Favoris ({favorites.length})
            </button>
            <button
              type="button"
              onClick={playRandom}
              disabled={displayedTracks.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
            >
              <Shuffle className="h-3.5 w-3.5 text-primary" />
              Au hasard
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setShowFavoritesOnly(false);
            void searchTracks(query);
          }}
          className="mt-5 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Un animé, un artiste ou une chanson (ex. Eve, Ado, Hiroyuki Sawano)…"
              className="h-11 w-full rounded-xl border border-white/[0.12] bg-white/[0.03] pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground/55 focus:border-primary/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="nx-gradient-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Rechercher
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/[0.06] pt-3.5 text-xs">
          <span className="text-muted-foreground/70">Populaires :</span>
          {PRESET_QUERIES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setShowFavoritesOnly(false);
                setQuery(preset.q);
                void searchTracks(preset.q);
              }}
              className="font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lecteur actif */}
      {currentTrack ? (
        <div className="rounded-2xl border border-primary/30 bg-[#13121d] p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              {currentTrack.artwork ? (
                <img
                  src={currentTrack.artwork}
                  alt={currentTrack.title}
                  className={cn(
                    "h-14 w-14 shrink-0 rounded-xl border border-white/15 object-cover",
                    isPlaying && "ring-2 ring-primary/60",
                  )}
                />
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary">
                  <Disc3 className={cn("h-6 w-6", isPlaying && "animate-spin")} />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-foreground">
                  {currentTrack.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {currentTrack.artist}
                  {currentTrack.album ? ` · ${currentTrack.album}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 sm:flex">
                <Volume2 className="h-4 w-4 text-muted-foreground" />
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={volume}
                  aria-label="Volume"
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  className="w-20 accent-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => playTrack(currentTrack)}
                aria-label={isPlaying ? "Mettre en pause" : "Lire"}
                className="nx-gradient-btn grid h-11 w-11 place-items-center rounded-full"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 pl-0.5" />}
              </button>
              <button
                type="button"
                onClick={playNext}
                aria-label="Piste suivante"
                className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-foreground hover:bg-white/[0.1]"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            Extrait de 30 s · La musique de fond se baisse automatiquement pendant l&apos;écoute.
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      {/* Liste des pistes */}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : displayedTracks.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {showFavoritesOnly
              ? "Aucun titre en favori pour l'instant. Cliquez sur le cœur d'une piste pour la garder ici."
              : "Aucun titre trouvé pour cette recherche."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {displayedTracks.map((track) => {
            const active = currentTrack?.id === track.id;
            const isFav = favorites.some((f) => f.id === track.id);
            return (
              <div
                key={track.id}
                className={cn(
                  "group flex items-center gap-3.5 rounded-xl border p-3 transition-colors",
                  active
                    ? "border-primary/45 bg-primary/10"
                    : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.18] hover:bg-white/[0.04]",
                )}
              >
                <button
                  type="button"
                  onClick={() => playTrack(track)}
                  aria-label={`Lire ${track.title}`}
                  className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-black/50"
                >
                  {track.artwork ? (
                    <img
                      src={track.artwork}
                      alt={track.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <span className="absolute inset-0 grid place-items-center bg-black/45 text-white transition-opacity group-hover:bg-black/60">
                    {active && isPlaying ? (
                      <Pause className="h-5 w-5" />
                    ) : (
                      <Play className="h-5 w-5 pl-0.5" />
                    )}
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{track.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{track.artist}</p>
                  <p className="mt-0.5 truncate font-mono text-[10.5px] text-muted-foreground/75">
                    {track.releaseYear ?? "OST"} {track.album ? `· ${track.album}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(track)}
                    aria-label={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
                    className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/[0.08] hover:text-foreground"
                  >
                    <Heart className={cn("h-4 w-4", isFav && "fill-primary text-primary")} />
                  </button>
                  {track.appleMusicUrl ? (
                    <a
                      href={track.appleMusicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Ouvrir la fiche musicale"
                      className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground/70 transition-colors hover:text-foreground"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
