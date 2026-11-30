"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  findHeiwaAnimeFromAniList,
  getHeiwaAnimeSeasons,
  getHeiwaSeasonEpisodes,
  getHeiwaEpisodeSource,
  type HeiwaAnime,
  type HeiwaSeason,
  type HeiwaEpisode,
  type HeiwaSource,
} from "@/lib/heiwa.server.fn";
import { Play, RefreshCw, Tv, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

type Lang = "VOSTFR" | "VF";

interface AnimePlayerProps {
  animeId: number;
  title: { romaji: string | null; english: string | null; native: string | null };
  coverImage: string | null;
  totalEpisodes: number;
  defaultLanguage: Lang;
}

function AnimePlayer({ animeId, title, coverImage, totalEpisodes, defaultLanguage }: AnimePlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const [lang, setLang] = useState<Lang>(defaultLanguage);
  const [selectedSeason, setSelectedSeason] = useState<HeiwaSeason | null>(null);
  const [selectedEpisode, setSelectedEpisode] = useState<HeiwaEpisode | null>(null);
  const [source, setSource] = useState<HeiwaSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLIFrameElement | null>(null);

  /* --- Étape 1 : trouver l'animé HeiwaStream correspondant à l'AniList --- */
  const { data: heiwaAnime, isLoading: finding, error: findError } = useQuery({
    queryKey: ["heiwa", "find", animeId],
    queryFn: async () => {
      const result = await findHeiwaAnimeFromAniList({ data: { title } });
      return result.anime;
    },
    enabled: animeId > 0,
    staleTime: 1000 * 60 * 30,
  });

  /* --- Étape 2 : charger les saisons de l'animé HeiwaStream --- */
  const { data: seasons, isLoading: loadingSeasons } = useQuery({
    queryKey: ["heiwa", "seasons", heiwaAnime?.id],
    queryFn: async () => {
      const result = await getHeiwaAnimeSeasons({ data: { id: String(heiwaAnime!.id) } });
      return result.seasons;
    },
    enabled: !!heiwaAnime,
    staleTime: 1000 * 60 * 30,
  });

  /* --- Étape 3 : charger les épisodes de la saison sélectionnée --- */
  const { data: episodes, isLoading: loadingEpisodes } = useQuery({
    queryKey: ["heiwa", "episodes", selectedSeason?.id],
    queryFn: async () => {
      const result = await getHeiwaSeasonEpisodes({ data: { seasonId: String(selectedSeason!.id) } });
      return result.episodes;
    },
    enabled: !!selectedSeason,
    staleTime: 1000 * 60 * 10,
  });

  /* --- Étape 4 : charger la source de l'épisode sélectionné --- */
  const { data: sources, isLoading: loadingSource, error: sourceError } = useQuery({
    queryKey: ["heiwa", "source", selectedEpisode?.id, lang],
    queryFn: async () => {
      const result = await getHeiwaEpisodeSource({ data: { episodeId: String(selectedEpisode!.id) } });
      return result.sources.filter((s) => s.language === lang);
    },
    enabled: !!selectedEpisode,
    staleTime: 1000 * 60 * 5,
  });

  useEffect(() => {
    if (sources && sources.length > 0) {
      setSource(sources[0] ?? null);
    } else if (sources && sources.length === 0) {
      setError(`Aucune source ${lang} disponible pour cet épisode.`);
    }
  }, [sources, lang]);

  useEffect(() => {
    if (sourceError) {
      setError(sourceError.message);
    }
  }, [sourceError]);

  const hasAnime = !!heiwaAnime;
  const isLoading = finding || loadingSeasons || loadingEpisodes || loadingSource;

  /* Sélectionne la première saison par défaut */
  useEffect(() => {
    if (seasons && seasons.length > 0 && !selectedSeason) {
      setSelectedSeason(seasons[0] ?? null);
    }
  }, [seasons, selectedSeason]);

  /* Réinitialise l'épisode quand la saison change */
  useEffect(() => {
    setSelectedEpisode(null);
    setSource(null);
    setError(null);
  }, [selectedSeason]);

  /* Réinitialise la source quand l'épisode ou la langue change */
  useEffect(() => {
    setSource(null);
    setError(null);
  }, [selectedEpisode, lang]);

  /* État : animé non trouvé sur HeiwaStream */
  if (!finding && !hasAnime && !findError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <div className="flex items-center justify-center gap-2 text-muted-foreground">
          Recherche de l'animé sur HeiwaStream…
        </div>
      </div>
    );
  }

  if (!hasAnime && !finding) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <Tv className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold text-foreground">Aucun animé correspondant trouvé sur HeiwaStream</h2>
        <p className="mt-2 text-muted-foreground">
          Le titre « {displayTitle} » n'a pas été trouvé sur HeiwaStream. La lecture n'est pas disponible pour cet animé.
        </p>
        <details className="mt-4 text-xs text-muted-foreground text-left max-w-xs mx-auto">
          <summary className="cursor-pointer select-none">Détails techniques</summary>
          <pre className="mt-2 p-2 rounded bg-surface overflow-auto text-[10px]">
            {JSON.stringify({ animeId, title: displayTitle, variants: title }, null, 2)}
          </pre>
        </details>
      </div>
    );
  }

  /* État : erreur API */
  if (findError || sourceError || error) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <RefreshCw className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold text-foreground">Erreur de lecture</h2>
        <p className="mt-2 text-muted-foreground">
          {(error || findError?.message || sourceError?.message || "Une erreur est survenue.")}
        </p>
        <button
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:brightness-110"
        >
          <RefreshCw className="h-4 w-4" /> Réessayer
        </button>
      </div>
    );
  }

  /* État : chargement */
  if (isLoading && !hasAnime) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <div className="flex items-center justify-center gap-2 text-muted-foreground">
          Recherche de l'animé sur HeiwaStream…
        </div>
      </div>
    );
  }

  /* État : prêt à lire */
  return (
    <div className="mx-auto max-w-[1400px] px-5 sm:px-10 py-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Lecteur vidéo */}
        <div className="col-span-1 lg:col-span-1">
          <div className="aspect-video rounded-2xl border border-line bg-surface overflow-hidden relative">
            {source ? (
              <div className="absolute inset-0 flex items-center justify-center bg-black">
                <iframe
                  ref={videoRef}
                  title={`Lecture ${displayTitle} - Épisode ${selectedEpisode?.number}`}
                  src={source.url}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  className="w-full h-full"
                  loading="lazy"
                />
              </div>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                {selectedEpisode ? (
                  <>
                    <Tv className="h-10 w-10 mb-2 opacity-50" />
                    <p className="text-sm">Sélectionnez une source de lecture</p>
                  </>
                ) : (
                  <>
                    <Tv className="h-10 w-10 mb-2 opacity-50" />
                    <p className="text-sm">Sélectionnez un épisode pour commencer</p>
                  </>
                )}
              </div>
            )}
          </div>

          {source && selectedEpisode && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-muted-foreground">
                Épisode {selectedEpisode.number} — {selectedEpisode.title ?? "Sans titre"}
              </span>
              <div role="radiogroup" aria-label="Langue" className="inline-flex gap-1 rounded-full border border-line bg-surface p-1">
                {(["VOSTFR", "VF"] as Lang[]).map((l) => (
                  <button
                    key={l}
                    role="radio"
                    aria-checked={lang === l}
                    onClick={() => setLang(l)}
                    className={cn(
                      "px-3 py-1.5 rounded-md text-xs font-medium transition",
                      lang === l
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {loadingSource && (
                <span className="text-xs text-muted-foreground animate-pulse">Chargement de la source…</span>
              )}
            </div>
          )}
        </div>

        {/* Sidebar : saisons et épisodes */}
        <div className="col-span-1 lg:col-span-1 space-y-6">
          {!heiwaAnime ? null : (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Saisons</h3>
              {loadingSeasons ? (
                <div className="h-8 w-24 animate-pulse rounded bg-surface" />
              ) : seasons && seasons.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {seasons.map((s: HeiwaSeason) => (
                    <button
                      key={s.id}
                      onClick={() => setSelectedSeason(s)}
                      className={cn(
                        "px-3 py-2 rounded-lg text-sm font-medium transition border",
                        selectedSeason?.id === s.id
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-line bg-surface text-muted-foreground hover:border-ring hover:text-foreground",
                      )}
                    >
                      Saison {s.number}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mx-auto max-w-xs px-5 py-12 text-center">
                  <Tv className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Aucune saison retournée pour cet animé.
                  </p>
                  <details className="mt-3 text-xs text-muted-foreground text-left">
                    <summary className="cursor-pointer select-none">Détails techniques</summary>
                    <pre className="mt-2 p-2 rounded bg-surface overflow-auto text-[10px]">
                      {JSON.stringify({ heiwaAnimeId: heiwaAnime?.id, seasonsCount: seasons?.length ?? 0 }, null, 2)}
                    </pre>
                  </details>
                </div>
              )}
            </section>
          )}

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Épisodes</h3>
            {loadingEpisodes ? (
              <div className="h-8 w-24 animate-pulse rounded bg-surface" />
            ) : episodes && episodes.length > 0 ? (
              <div className="grid grid-cols-4 gap-2">
                {episodes.map((ep: HeiwaEpisode) => (
                  <button
                    key={ep.id}
                    onClick={() => setSelectedEpisode(ep)}
                    disabled={loadingSource}
                    className={cn(
                      "aspect-[16/9] rounded-lg overflow-hidden border transition",
                      selectedEpisode?.id === ep.id
                        ? "border-primary bg-primary/10"
                        : "border-line bg-surface hover:border-ring",
                    )}
                  >
                    <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white/90 bg-black/40">
                      {ep.number}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="mx-auto max-w-xs px-5 py-12 text-center">
                <Tv className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">
                  Aucun épisode retourné pour cette saison.
                </p>
                <details className="mt-3 text-xs text-muted-foreground text-left">
                  <summary className="cursor-pointer select-none">Détails techniques</summary>
                  <pre className="mt-2 p-2 rounded bg-surface overflow-auto text-[10px]">
                    {JSON.stringify({ selectedSeason: selectedSeason?.id, episodesCount: episodes?.length ?? 0 }, null, 2)}
                  </pre>
                </details>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default AnimePlayer;