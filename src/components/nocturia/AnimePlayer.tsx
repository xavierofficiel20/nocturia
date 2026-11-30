"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import {
  searchHeiwaAnime,
  getHeiwaAnime,
  getHeiwaEpisodeSources,
  type HeiwaResult,
  type HeiwaSource,
  type HeiwaAnimeDetails,
  type HeiwaSearchResult,
  type HeiwaSeason,
  type HeiwaEpisode,
  matchHeiwaAnime,
} from "@/lib/heiwa.server";
import { saveHistoryEntry, type HistoryItem } from "@/lib/history";
import { useProfile } from "@/lib/profiles";
import { GlassSelect } from "./GlassSelect";
import { cn } from "@/lib/utils";

interface AnimePlayerProps {
  animeId: number;
  title: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
    synonyms?: string[];
  };
  coverImage: string | null;
  totalEpisodes: number;
  defaultLanguage: "VOSTFR" | "VF";
}

function PlayerSkeleton() {
  return (
    <div className="relative isolate aspect-video overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
      <div className="absolute inset-0 animate-pulse rounded-2xl bg-muted" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_70%_30%,var(--primary-glow),transparent_60%)]" />
      <div className="grid h-full place-items-center text-center">
        <div className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold">
          <Play className="h-4 w-4" />
          Chargement du lecteur…
        </div>
      </div>
    </div>
  );
}

function UnavailableCard({ reason }: { reason: string }) {
  return (
    <div className="relative isolate aspect-video overflow-hidden rounded-2xl bg-surface ring-1 ring-line flex flex-col items-center justify-center p-6 text-center">
      <div className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold mb-4">
        <X className="h-4 w-4" />
        Indisponible sur HeiwaStream
      </div>
      <p className="text-sm text-muted-foreground max-w-xs">{reason}</p>
    </div>
  );
}

export function AnimePlayer({
  animeId,
  title,
  coverImage,
  totalEpisodes,
  defaultLanguage,
}: AnimePlayerProps) {
  const { activeProfile } = useProfile();
  const [searched, setSearched] = useState(false);
  const [heiiwa, setHeiiwa] = useState<HeiwaAnimeDetails | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [lang, setLang] = useState<"VOSTFR" | "VF">(defaultLanguage);
  const [server, setServer] = useState<string | null>(null);
  const [sources, setSources] = useState<HeiwaSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const currentSeason = useMemo(
    () => heiiwa?.seasons.find((s: HeiwaSeason) => s.season === season),
    [heiiwa, season],
  );
  const currentEpisode = useMemo(
    () => currentSeason?.episodes.find((e: HeiwaEpisode) => e.episode === episode),
    [currentSeason, episode],
  );
  const availableSources = useMemo(
    () => currentEpisode?.sources.filter((s: HeiwaSource) => s.language === lang) ?? [],
    [currentEpisode, lang],
  );
  const activeSource = useMemo(
    () =>
      availableSources.find((s: HeiwaSource) => s.server === server) ?? availableSources[0] ?? null,
    [availableSources, server],
  );

  /* Recherche initiale sur HeiwaStream quand le composant monte */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setSearched(true);
      setSearchError(null);
      setHeiiwa(null);
      try {
        // Garde défensive : titre manquant ou vide
        const query =
          title?.english ?? title?.romaji ?? title?.native ?? `anime-${animeId}`;
        if (!query || query.trim().length === 0) {
          setSearchError("Titre de l'animé manquant, impossible de rechercher sur HeiwaStream.");
          return;
        }

        const result: HeiwaResult<HeiwaSearchResult[]> = await searchHeiwaAnime({
          data: { query },
        });
        if (cancelled) return;
        if (!result.available) {
          setSearchError(result.reason);
          return;
        }
        const matched = matchHeiwaAnime(title, result.data);
        if (!matched) {
          setSearchError("Aucune correspondance trouvée sur HeiwaStream.");
          return;
        }
        if (!matched.id || matched.id === "undefined" || matched.id.trim().length === 0) {
          setSearchError("Identifiant HeiwaStream invalide pour cet animé.");
          return;
        }
        const details: HeiwaResult<HeiwaAnimeDetails> = await getHeiwaAnime({
          data: { id: matched.id },
        });
        if (cancelled) return;
        if (!details.available) {
          setSearchError(details.reason);
          return;
        }
        setHeiiwa(details.data);
        // Réinitialiser saison/épisode/langue selon les données HeiwaStream
        const firstSeason = details.data.seasons[0];
        if (firstSeason) {
          setSeason(firstSeason.season);
          const firstEp = firstSeason.episodes[0];
          if (firstEp) {
            setEpisode(firstEp.episode);
            const langSrc = firstEp.sources.find(
              (s: HeiwaSource) => s.language === defaultLanguage,
            );
            setLang(langSrc ? defaultLanguage : defaultLanguage === "VOSTFR" ? "VF" : "VOSTFR");
            setServer(null);
          }
        }
      } catch (err) {
        if (cancelled) return;
        setSearchError(err instanceof Error ? err.message : "Erreur inconnue");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [animeId, title?.english, title?.romaji, title?.native, defaultLanguage]);

  /* Charger les sources quand saison/épisode/langue changent */
  useEffect(() => {
    if (!heiiwa) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setPlayerError(null);
      setServer(null);
      setSources([]);
      try {
        const ep = currentSeason?.episodes.find((e: HeiwaEpisode) => e.episode === episode);
        if (!ep) {
          setPlayerError("Aucune source disponible pour cet épisode.");
          setLoading(false);
          return;
        }
        const langSources = ep.sources.filter((s: HeiwaSource) => s.language === lang);
        if (langSources.length === 0) {
          setPlayerError(`Aucune source ${lang} pour cet épisode.`);
          setLoading(false);
          return;
        }
        setSources(langSources);
        if (langSources[0]) setServer(langSources[0].server);
        // Sauvegarder dans l'historique dès que l'épisode est chargé
        if (activeProfile) {
          saveHistoryEntry(activeProfile.id, {
            animeId,
            title: title.english ?? title.romaji ?? title.native ?? "Sans titre",
            coverImage,
            season,
            episode,
            totalEpisodes,
            language: lang,
          });
        }
      } catch (err) {
        if (cancelled) return;
        setPlayerError(err instanceof Error ? err.message : "Erreur de chargement");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    heiiwa,
    season,
    episode,
    lang,
    animeId,
    title.english,
    title.romaji,
    title.native,
    coverImage,
    totalEpisodes,
  ]);

  /* Quand la langue change, basculer automatiquement si la source n'existe pas */
  const handleLangChange = useCallback((next: "VOSTFR" | "VF") => {
    setLang(next);
  }, []);

  const handleServerChange = useCallback((next: string) => {
    setServer(next);
  }, []);

  const handlePrev = useCallback(() => {
    if (!currentSeason) return;
    const eps = currentSeason.episodes;
    const idx = eps.findIndex((e: HeiwaEpisode) => e.episode === episode);
    const prev = eps[idx - 1];
    if (idx > 0 && prev) setEpisode(prev.episode);
  }, [currentSeason, episode]);

  const handleNext = useCallback(() => {
    if (!currentSeason) return;
    const eps = currentSeason.episodes;
    const idx = eps.findIndex((e: HeiwaEpisode) => e.episode === episode);
    const next = eps[idx + 1];
    if (idx < eps.length - 1 && next) setEpisode(next.episode);
  }, [currentSeason, episode]);

  const seasonsOptions = useMemo(
    () =>
      heiiwa?.seasons.map((s: HeiwaSeason) => ({ value: String(s.season), label: s.label })) ?? [],
    [heiiwa],
  );

  const episodesOptions = useMemo(
    () =>
      currentSeason?.episodes.map((e: HeiwaEpisode) => ({
        value: String(e.episode),
        label: `Épisode ${e.episode}`,
      })) ?? [],
    [currentSeason],
  );

  const serversOptions = useMemo(
    () => availableSources.map((s: HeiwaSource) => ({ value: s.server, label: s.label })),
    [availableSources],
  );

  const embedUrl = activeSource?.url ?? null;

  return (
    <div className="space-y-6">
      {/* Barre de contrôle */}
      <div className="glass mb-4 flex flex-wrap items-center gap-2 rounded-2xl p-2">
        {seasonsOptions.length > 1 ? (
          <GlassSelect
            label="Saison"
            className="w-48"
            value={String(season)}
            onChange={(v) => {
              setSeason(Number(v));
              setEpisode(1);
            }}
            options={seasonsOptions}
          />
        ) : null}
        <GlassSelect
          label="Épisode"
          className="w-52"
          value={String(episode)}
          onChange={(v) => setEpisode(Number(v))}
          options={episodesOptions}
        />
        <div className="glass inline-flex rounded-full p-1">
          {(["VOSTFR", "VF"] as const).map((l) => (
            <button
              key={l}
              onClick={() => handleLangChange(l)}
              aria-pressed={lang === l}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-bold transition",
                lang === l
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {l}
            </button>
          ))}
        </div>
        {serversOptions.length > 1 ? (
          <GlassSelect
            label="Lecteur"
            className="w-48"
            value={server ?? serversOptions[0]?.value ?? ""}
            onChange={(v) => handleServerChange(v)}
            options={serversOptions}
          />
        ) : null}
        <div className="ml-auto flex gap-2">
          <button
            disabled={episode <= 1 || !currentSeason}
            onClick={handlePrev}
            aria-label="Épisode précédent"
            className="glass grid h-10 w-10 place-items-center rounded-full disabled:opacity-40"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            disabled={episode >= (currentSeason?.episodes.length ?? 0) || !currentSeason}
            onClick={handleNext}
            aria-label="Épisode suivant"
            className="glass grid h-10 w-10 place-items-center rounded-full disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lecteur */}
      {searched && !heiiwa && searchError ? (
        <UnavailableCard reason={searchError} />
      ) : (
        <div className="relative isolate aspect-video overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
          {loading ? (
            <PlayerSkeleton />
          ) : playerError ? (
            <UnavailableCard reason={playerError} />
          ) : embedUrl ? (
            <iframe
              ref={frameRef}
              title={`Lecteur ${title.english ?? title.romaji ?? ""} — Épisode ${episode}`}
              src={embedUrl}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              referrerPolicy="no-referrer"
              loading="lazy"
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <PlayerSkeleton />
          )}
          <div className="glass absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-xl px-4 py-2.5 text-xs sm:inset-x-5 sm:bottom-5">
            <button
              onClick={() => {
                const f = frameRef.current;
                if (f) {
                  /* toggle via postMessage si nécessaire */
                }
              }}
              aria-label="Lecture/pause"
              className="glass grid h-8 w-8 place-items-center rounded-full transition hover:border-ring"
            >
              <Play className="h-4 w-4 fill-current" />
            </button>
            <span className="tabular-nums">00:00</span>
            <div className="relative h-1 flex-1 rounded-full bg-foreground/15">
              <div className="h-full w-0 rounded-full bg-primary" />
            </div>
            <span className="tabular-nums">00:00</span>
            <span className="hidden rounded-full bg-accent px-2 py-0.5 font-bold sm:inline">
              {lang}
            </span>
            <button
              onClick={() => {
                const f = frameRef.current;
                if (f) {
                  /* volume toggle via postMessage */
                }
              }}
              aria-label="Volume"
              className="glass grid h-8 w-8 place-items-center rounded-full transition hover:border-ring"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <button
              aria-label="Plein écran"
              className="glass grid h-8 w-8 place-items-center rounded-full transition hover:border-ring"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Grille des épisodes */}
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight">Épisodes</h2>
        <span className="text-xs text-muted-foreground">
          {currentSeason?.label ?? `Saison ${season}`} ·{" "}
          {currentSeason?.episodes.length ?? totalEpisodes} épisodes
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        {currentSeason?.episodes.map((e: HeiwaEpisode) => {
          const isActive = e.episode === episode;
          const hasSource = e.sources.some((s: HeiwaSource) => s.language === lang);
          return (
            <button
              key={e.episode}
              onClick={() => setEpisode(e.episode)}
              disabled={!hasSource}
              className={cn(
                "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-3 text-left transition",
                isActive
                  ? "border-primary bg-primary/10"
                  : "border-line bg-surface hover:border-ring",
                !hasSource && "opacity-50",
              )}
            >
              <span
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-lg text-sm font-bold",
                  isActive ? "bg-primary text-primary-foreground" : "bg-accent",
                )}
              >
                {e.episode}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {e.title ?? `Épisode ${e.episode}`}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {lang} · Saison {season}
                </span>
              </span>
              {isActive ? (
                <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">
                  En cours
                </span>
              ) : hasSource ? (
                <span />
              ) : (
                <span className="text-[10px] text-muted-foreground">Indispo.</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
