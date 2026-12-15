import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  CalendarPlus,
  ExternalLink,
  Layers,
  Loader2,
  Music2,
  Pause,
  Play,
  Star,
} from "lucide-react";
import { setAmbientMusicDucked } from "@/lib/ambient-duck";
import { generateAiringIcs } from "@/lib/nocturia-tools";
import type { MediaDetail } from "@/lib/anilist";
import { titleOf } from "@/lib/anilist";
import { cn } from "@/lib/utils";

interface ThemeTrack {
  id: number;
  title: string;
  artist: string;
  previewUrl: string;
  artwork: string | null;
}

interface IntelResponse {
  ok?: boolean;
  kitsu?: {
    rating: number | null;
    ratingRank: number | null;
    popularityRank: number | null;
    ageRating: string | null;
    url: string | null;
  } | null;
  mappings?: {
    malId: number | null;
    kitsuId: number | null;
    imdbId: string | null;
    frenchTitle: string | null;
    episodeGuide: Array<{
      number: number;
      title: string;
      airDate: string | null;
      rating: string | null;
      runtime: number | null;
      image: string | null;
    }>;
  } | null;
  wikipedia?: {
    title: string;
    extract: string;
    url: string | null;
  } | null;
}

export function AnimeIntelPanel({ media }: { media: MediaDetail }) {
  const title = titleOf(media);
  const searchName = media.title.english ?? media.title.romaji ?? title;
  const [tracks, setTracks] = useState<ThemeTrack[]>([]);
  const [intel, setIntel] = useState<IntelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.allSettled([
      fetch(`/api/hub/themes?q=${encodeURIComponent(`${searchName} opening`)}&limit=6`).then((r) =>
        r.ok ? r.json() : null,
      ),
      fetch(`/api/hub/intel?anilistId=${media.id}&q=${encodeURIComponent(searchName)}`).then((r) =>
        r.ok ? r.json() : null,
      ),
    ]).then(([tRes, iRes]) => {
      if (cancelled) return;
      if (tRes.status === "fulfilled" && tRes.value?.ok) {
        setTracks((tRes.value.tracks as ThemeTrack[]) ?? []);
      }
      if (iRes.status === "fulfilled" && iRes.value?.ok) {
        setIntel(iRes.value as IntelResponse);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
      audioRef.current?.pause();
      setAmbientMusicDucked(false);
    };
  }, [media.id, searchName]);

  const toggleTrack = (track: ThemeTrack) => {
    if (playingId === track.id && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
      setAmbientMusicDucked(false);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(track.previewUrl);
    audio.volume = 0.65;
    audio.onended = () => {
      setPlayingId(null);
      setAmbientMusicDucked(false);
    };
    audioRef.current = audio;
    setPlayingId(track.id);
    setAmbientMusicDucked(true);
    void audio.play().catch(() => {
      setPlayingId(null);
      setAmbientMusicDucked(false);
    });
  };

  const handleDownloadIcs = () => {
    const next = media.nextAiringEpisode;
    if (!next?.timeUntilAiring) return;
    const nowMs = Date.now();
    const ics = generateAiringIcs(
      [
        {
          id: media.id,
          title,
          episode: next.episode,
          airingAtMs: nowMs + next.timeUntilAiring * 1000,
          durationMinutes: 24,
          url: typeof window !== "undefined" ? window.location.href : undefined,
        },
      ],
      `Nocturia — ${title}`,
      nowMs,
    );
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nocturia-${media.id}-ep${next.episode}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.02]">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Notes, liens et résumé */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
          <p className="text-xs font-medium text-muted-foreground">Notes de la communauté</p>
          <div className="mt-4 grid grid-cols-2 divide-x divide-white/[0.08]">
            <div className="pr-4">
              <span className="text-xs text-muted-foreground">AniList</span>
              <p className="mt-1 font-serif text-2xl font-medium text-foreground tabular-nums">
                {media.averageScore ? `${media.averageScore}%` : "—"}
              </p>
            </div>
            <div className="pl-4">
              <span className="text-xs text-muted-foreground">Kitsu</span>
              <p className="mt-1 font-serif text-2xl font-medium text-foreground tabular-nums">
                {intel?.kitsu?.rating ? `${intel.kitsu.rating}%` : "—"}
              </p>
            </div>
          </div>
          {intel?.mappings?.frenchTitle ? (
            <p className="mt-4 border-t border-white/[0.06] pt-3 text-xs text-muted-foreground">
              Titre français :{" "}
              <span className="font-medium text-foreground">{intel.mappings.frenchTitle}</span>
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
          <p className="text-xs font-medium text-muted-foreground">Aller plus loin</p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {intel?.mappings?.malId ? (
              <a
                href={`https://myanimelist.net/anime/${intel.mappings.malId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs text-foreground transition-colors hover:border-primary/40"
              >
                MyAnimeList <ExternalLink className="h-3 w-3 text-primary" />
              </a>
            ) : null}
            {intel?.kitsu?.url ? (
              <a
                href={intel.kitsu.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs text-foreground transition-colors hover:border-primary/40"
              >
                Kitsu <ExternalLink className="h-3 w-3 text-primary" />
              </a>
            ) : null}
            {intel?.mappings?.imdbId ? (
              <a
                href={`https://www.imdb.com/title/${intel.mappings.imdbId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs text-foreground transition-colors hover:border-primary/40"
              >
                IMDb <ExternalLink className="h-3 w-3 text-primary" />
              </a>
            ) : null}
            <Link
              to="/outils"
              search={{ tab: "tierlist" }}
              className="hidden items-center gap-1.5 rounded-full border border-primary/35 bg-primary/14 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-primary/22 lg:inline-flex"
            >
              <Layers className="h-3.5 w-3.5 text-primary" />
              Classer dans une Tier List
            </Link>
          </div>
          {media.nextAiringEpisode?.timeUntilAiring ? (
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-primary" />
              Ajouter l'épisode {media.nextAiringEpisode.episode} à mon agenda
            </button>
          ) : null}
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <BookOpen className="h-3.5 w-3.5 text-primary" />
            <span>Résumé Wikipédia</span>
          </div>
          {intel?.wikipedia ? (
            <>
              <p className="mt-2.5 line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                {intel.wikipedia.extract}
              </p>
              {intel.wikipedia.url ? (
                <a
                  href={intel.wikipedia.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Lire l'article complet <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </>
          ) : (
            <p className="mt-2.5 text-xs text-muted-foreground">
              Aucun résumé français n'est disponible pour cet animé.
            </p>
          )}
        </div>
      </div>

      {/* Extraits musicaux */}
      {tracks.length > 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Music2 className="h-4 w-4 text-primary" />
              <h3 className="font-serif text-lg font-medium text-foreground">
                Génériques & musiques
              </h3>
            </div>
            <Link
              to="/outils"
              search={{ tab: "jukebox" }}
              className="hidden text-xs font-medium text-primary hover:underline lg:inline"
            >
              Ouvrir les génériques →
            </Link>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {tracks.map((track, idx) => {
              const active = playingId === track.id;
              return (
                <button
                  key={`${track.id}-${idx}`}
                  type="button"
                  onClick={() => toggleTrack(track)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border p-2.5 text-left transition-colors",
                    active
                      ? "border-primary/50 bg-primary/14"
                      : "border-white/[0.06] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]",
                  )}
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black/40">
                    {track.artwork ? (
                      <img
                        src={track.artwork}
                        alt={track.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                    <span className="absolute inset-0 grid place-items-center bg-black/45 text-white">
                      {active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 pl-0.5" />}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{track.title}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{track.artist}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Liste illustrée des épisodes */}
      {intel?.mappings?.episodeGuide && intel.mappings.episodeGuide.length > 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
          <h3 className="mb-4 font-serif text-lg font-medium text-foreground">
            Liste des épisodes ({intel.mappings.episodeGuide.length})
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {intel.mappings.episodeGuide.slice(0, 12).map((ep, idx) => (
              <div
                key={`${ep.number}-${ep.airDate ?? ""}-${idx}`}
                className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5"
              >
                {ep.image ? (
                  <img
                    src={ep.image}
                    alt={ep.title}
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-24 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="grid h-14 w-24 shrink-0 place-items-center rounded-lg bg-white/[0.04] font-mono text-xs text-muted-foreground">
                    Ép. {ep.number}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10.5px] text-primary">
                    Épisode {ep.number}
                    {ep.rating ? (
                      <span className="ml-2 inline-flex items-center gap-0.5 text-amber-300">
                        <Star className="h-2.5 w-2.5 fill-amber-300" />
                        {ep.rating}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-foreground">{ep.title}</p>
                  {ep.airDate ? (
                    <p className="font-mono text-[10px] text-muted-foreground">{ep.airDate}</p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
