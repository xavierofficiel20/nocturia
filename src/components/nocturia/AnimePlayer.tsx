"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  findHeiwaAnimeFromAniList,
  getHeiwaCompleteSeriesData,
  getHeiwaSeriesSeasonsTree,
  type HeiwaEpisode,
  type HeiwaMatchedAnime,
  type HeiwaSeason,
} from "@/lib/heiwa.server.fn";
import { Play, RefreshCw, Tv, Volume2, VolumeX, ChevronDown, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useProfile } from "@/lib/profiles";

type Lang = "VOSTFR" | "VF" | "VO";

function toPlayerLanguage(value: string): Lang | null {
  const normalized = value.toLowerCase().replace(/[^a-z]/g, "");
  if (normalized === "vf" || normalized === "french") return "VF";
  if (normalized === "vo" || normalized === "original") return "VO";
  if (normalized === "vostfr" || normalized === "vost" || normalized === "subfr") return "VOSTFR";
  return null;
}

interface AnimePlayerProps {
  animeId: number;
  title: { romaji: string | null; english: string | null; native: string | null; userPreferred?: string | null };
  format: string | null;
  seasonYear: number | null;
  startYear: number | null;
  synonyms: string[] | null;
  rootAniListId: number;
  rootSeasons: HeiwaSeason[];
  rootTitle: { romaji: string | null; english: string | null; native: string | null };
  rootSynonyms: string[];
  rootYear: number | null;
  targetSeason: number;
  coverImage: string | null;
  totalEpisodes: number;
  defaultLanguage: Lang;
  initialSeason?: number | undefined;
  initialEpisode?: number | undefined;
}

interface PlayerSeason extends HeiwaSeason {
  isAvailable?: boolean;
  statusLabel?: string | undefined;
  episodes?: HeiwaEpisode[] | undefined;
}

/** Génère l'URL de l'iframe HeiwaStream selon la doc officielle */
function buildHeiwaEmbedUrl(
  tmdb: number,
  type: "tv" | "movie",
  season: number,
  episode: number,
  lang: Lang,
  siteId: string,
): string {
  const base = type === "tv"
    ? `https://heiwastream.fr/embed/tv/${tmdb}/${season}/${episode}`
    : `https://heiwastream.fr/embed/movie/${tmdb}`;
  const params = new URLSearchParams({
    site: siteId,
    lang: lang === "VF" ? "vf" : lang === "VO" ? "vo" : "vostfr",
  });
  if (type === "tv") {
    params.set("color", "ff0033");
    params.set("progress", "ff0033");
    params.set("bg", "101012");
    params.set("name", "Nocturia");
    params.set("room", "0");
    params.set("report", "1");
    params.set("episodes", "0");
  } else {
    params.set("report", "1");
  }
  return `${base}?${params.toString()}`;
}

function AnimePlayer({
  animeId,
  title,
  format,
  seasonYear,
  startYear,
  synonyms,
  rootAniListId,
  rootSeasons,
  rootTitle,
  rootSynonyms,
  rootYear,
  targetSeason,
  coverImage,
  totalEpisodes,
  defaultLanguage,
  initialSeason,
  initialEpisode = 1,
}: AnimePlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const [lang, setLang] = useState<Lang>(defaultLanguage);
  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason ?? targetSeason);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(initialEpisode);
  const userSelectedSeasonRef = useRef(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [iframeLoadError, setIframeLoadError] = useState(false);
  const [episodePanelTab, setEpisodePanelTab] = useState<"episodes" | "langues">("episodes");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const saveProgressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedStateRef = useRef<{ season: number; episode: number; lang: Lang } | null>(null);
  const progressSecondsRef = useRef(0);
  const lastProgressSaveRef = useRef(0);

  const { activeProfileId, addToHistory } = useProfile();

  // Site ID public pour l'embed (clé publique, pas secrète)
  const siteId = (import.meta.env as Record<string, string>)['VITE_HEIWA_SITE_ID'] || "pk_ugCpAa3QbiMFjy7x";

  /* --- Étape 1 : trouver l'animé HeiwaStream et charger ses saisons/épisodes --- */
const { data: resolution, isLoading: finding, error: findError, isError: findIsError } =
  useQuery({
    queryKey: ["heiwa", "details", animeId, rootAniListId, rootSeasons, title, format, seasonYear, startYear, synonyms, rootTitle, rootSynonyms, rootYear, targetSeason, initialSeason],
    queryFn: async () => {
      console.log("[AnimePlayer] lancement recherche HeiwaStream", { animeId, title });
      try {
        // 1. Trouver l'animé HeiwaStream par matching de titre
        const matchResult = await findHeiwaAnimeFromAniList({
          data: {
            anilistId: animeId,
            title,
            format,
            seasonYear,
            startYear,
            rootYear,
            rootAniListId,
            aniListSeasons: rootSeasons,
            targetSeason,
            synonyms,
            rootTitle,
            rootSynonyms,
          },
        });
        if (!matchResult.matched) {
          console.log("[AnimePlayer] aucune correspondance HeiwaStream trouvée");
          return {
            found: false as const,
            reason: matchResult.reason,
            initialSeason: matchResult.initialSeason,
          };
        }
        const matched = matchResult.anime;
        const playbackInitialSeason = initialSeason ?? matchResult.initialSeason;
        console.log("[AnimePlayer] correspondance vérifiée", matched);
        return {
          found: true as const,
          matched,
          initialSeason: playbackInitialSeason,
          seasons: matchResult.seasons ?? [],
          episodes: [],
        };
      } catch (err) {
        console.error("[AnimePlayer] erreur recherche HeiwaStream", { animeId, error: err });
        throw err;
      }
    },
    enabled: animeId > 0 && Boolean(title.english || title.romaji || title.native),
    staleTime: 1000 * 60 * 30,
    retry: 1,
    retryDelay: 1000,
  });

  const { data: seriesTree, isError: seriesTreeHasError } = useQuery({
    queryKey: [
      "heiwa",
      "series-seasons-tree",
      animeId,
    ],
    queryFn: async () => {
      if (!resolution?.found || resolution.matched.type !== "tv") return null;
      try {
        return await getHeiwaSeriesSeasonsTree({ data: { anilistId: animeId } });
      } catch (error) {
        console.error("[AnimePlayer] échec de la construction de l'arbre de saisons:", error);
        throw error;
      }
    },
    enabled: Boolean(resolution?.found && resolution.matched.type === "tv"),
    staleTime: 1000 * 60 * 60 * 12,
    retry: false,
  });

  const { data: completeSeriesData } = useQuery({
    queryKey: ["heiwa", "movie-details", resolution?.found ? resolution.matched.tmdb : null],
    queryFn: async () => {
      if (!resolution?.found || resolution.matched.type !== "movie") return null;
      return getHeiwaCompleteSeriesData({
        data: { type: "movie", tmdb: resolution.matched.tmdb },
      });
    },
    enabled: Boolean(resolution?.found && resolution.matched.type === "movie"),
    staleTime: 1000 * 60 * 60 * 12,
    retry: false,
  });

const isFinding = finding;
  const matched = resolution?.found ? resolution.matched : null;
  const seasons: PlayerSeason[] = seriesTree
    ? seriesTree.seasons.map((season) => ({
        season: season.seasonNumber,
        episodeCount: season.availableEpisodeCount,
        name: season.title,
        year: season.year ?? undefined,
        status: season.status,
        expectedEpisodes: season.expectedEpisodes,
        isAvailable: season.isAvailable,
        statusLabel: season.statusLabel,
        episodes: season.episodes.map((episode) => ({
          season: season.seasonNumber,
          episode: episode.number,
          title: episode.title,
          languages: episode.languages,
        })),
      }))
    : completeSeriesData?.verified
      ? completeSeriesData.seasons.map((season) => ({
          season: season.seasonNumber,
          episodeCount: season.episodeCount,
          languages: [...new Set(season.episodes.flatMap((episode) => episode.languages))],
          isAvailable: true,
        }))
      : !seriesTreeHasError && resolution?.found && resolution.seasons.length > 0
      ? resolution.seasons
      : [];
  const allEpisodes: HeiwaEpisode[] = seasons.flatMap((season) => season.episodes ?? []);

  /* Use AniList counts only while the exact Heiwa response is still loading. */
  const fallbackSeasons = useMemo(() => {
    if (matched && !seriesTreeHasError && !seriesTree && seasons.length === 0 && totalEpisodes > 0) {
      return [{ season: resolution?.found ? resolution.initialSeason : 1, episodeCount: totalEpisodes }];
    }
    return seasons;
  }, [matched, seasons, totalEpisodes, resolution, seriesTreeHasError, seriesTree]);

  const effectiveSeasons = fallbackSeasons;
  const languageOptions = useMemo<Lang[]>(() => {
    const activeSeason = effectiveSeasons.find((season) => season.season === selectedSeason);
    const sourceLanguages = seriesTree
      ? activeSeason?.episodes?.find((episode) => episode.episode === selectedEpisode)?.languages
        ?? activeSeason?.episodes?.flatMap((episode) => episode.languages ?? [])
        ?? seriesTree.languages
      : matched?.languages;
    const resolved = [...new Set((sourceLanguages ?? [])
      .map(toPlayerLanguage)
      .filter((language): language is Lang => language !== null))];
    return seriesTree
      ? resolved
      : resolved.length > 0 ? resolved : ["VOSTFR", "VF", "VO"];
  }, [seriesTree, effectiveSeasons, selectedSeason, selectedEpisode, matched?.languages]);

  useEffect(() => {
    if (!languageOptions.includes(lang)) setLang(languageOptions[0] ?? "VOSTFR");
  }, [lang, languageOptions]);

  useEffect(() => {
    if (!resolution?.found || effectiveSeasons.length === 0 || userSelectedSeasonRef.current) return;
    const desiredSeason = initialSeason ?? resolution.initialSeason;
    const availableSeasonNumbers = effectiveSeasons
      .filter((season) => season.isAvailable !== false)
      .map((season) => season.season)
      .sort((a, b) => a - b);
    const fallbackSeason = availableSeasonNumbers.at(-1) ?? desiredSeason;
    setSelectedSeason(availableSeasonNumbers.includes(desiredSeason) ? desiredSeason : fallbackSeason);
  }, [initialSeason, resolution, effectiveSeasons]);
  const requestedSeason = initialSeason ?? (resolution?.found ? resolution.initialSeason : targetSeason);
  const availableSeasonNumbers = effectiveSeasons
    .filter((season) => season.isAvailable !== false)
    .map((season) => season.season)
    .sort((a, b) => a - b);
  const playbackSeason = availableSeasonNumbers.includes(selectedSeason)
    ? selectedSeason
    : availableSeasonNumbers.at(-1) ?? selectedSeason;
  const changeSeason = useCallback((season: number) => {
    if (effectiveSeasons.find((entry) => entry.season === season)?.isAvailable === false) return;
    userSelectedSeasonRef.current = true;
    setSelectedSeason(season);
    const firstEpisode = effectiveSeasons.find((entry) => entry.season === season)?.episodes?.[0]?.episode ?? 1;
    setSelectedEpisode(firstEpisode);
  }, [effectiveSeasons]);
  const unavailableRequestedSeason = Boolean(
    matched &&
    requestedSeason > 1 &&
    availableSeasonNumbers.length > 0 &&
    !availableSeasonNumbers.includes(requestedSeason),
  );

  /* Heiwa's series route returns only episodes with a source, including numbering gaps. */
  const displayEpisodes = useMemo(() => {
    if (!matched || effectiveSeasons.length === 0) return [];
    const seasonEntry = effectiveSeasons.find((s) => s.season === playbackSeason);
    if (!seasonEntry) return [];
    if (seriesTree) return seasonEntry.episodes ?? [];
    if (allEpisodes.length > 0) {
      return allEpisodes.filter((e: HeiwaEpisode) => e.season === playbackSeason);
    }
    // Fallback AniList : générer des épisodes 1 à totalEpisodes pour la saison sélectionnée
    const count = seasonEntry.episodeCount || totalEpisodes;
    return Array.from({ length: count }, (_, i) => ({
      season: playbackSeason,
      episode: i + 1,
      title: `Épisode ${i + 1}`,
      still: coverImage ?? undefined,
      languages: matched.languages,
    })) as HeiwaEpisode[];
  }, [playbackSeason, allEpisodes, matched, effectiveSeasons, coverImage, totalEpisodes, seriesTree]);

  const nextTarget = useMemo(() => {
    const seasonIndex = effectiveSeasons.findIndex((season) => season.season === playbackSeason);
    if (seasonIndex < 0) return null;
    const currentIndex = displayEpisodes.findIndex((episode) => episode.episode === selectedEpisode);
    if (currentIndex >= 0 && currentIndex + 1 < displayEpisodes.length) {
      return { season: playbackSeason, episode: displayEpisodes[currentIndex + 1]!.episode };
    }
    const nextSeason = effectiveSeasons.find(
      (season, index) => index > seasonIndex && season.isAvailable !== false,
    );
    if (!nextSeason) return null;
    const nextSeasonEpisodes = allEpisodes.filter((episode) => episode.season === nextSeason.season);
    const nextEpisode = nextSeasonEpisodes.sort((a, b) => a.episode - b.episode)[0];
    if (nextEpisode) return { season: nextSeason.season, episode: nextEpisode.episode };
    return nextSeason.episodeCount > 0
      ? { season: nextSeason.season, episode: 1 }
      : null;
  }, [effectiveSeasons, displayEpisodes, allEpisodes, playbackSeason, selectedEpisode]);

  /* Quand l'utilisateur change de saison, vérifier que l'épisode existe dans la nouvelle saison.
     Sinon, basculer sur le premier épisode disponible. */
  useEffect(() => {
    if (!matched || displayEpisodes.length === 0) return;
    const episodeExiste = displayEpisodes.some((e: HeiwaEpisode) => e.episode === selectedEpisode);
    if (!episodeExiste) {
      const premierEp = Math.min(...displayEpisodes.map((e: HeiwaEpisode) => e.episode));
      console.log(
        `[AnimePlayer] Épisode ${selectedEpisode} inexistant en saison ${playbackSeason}, bascule sur E${premierEp}`,
      );
      setSelectedEpisode(premierEp);
    }
  }, [playbackSeason, displayEpisodes, selectedEpisode, matched]);

  /* Génère l'URL de l'iframe à chaque changement de saison/épisode/langue */
  const embedUrl = useMemo(() => {
    if (!matched) return null;
    return buildHeiwaEmbedUrl(matched.tmdb, matched.type, playbackSeason, selectedEpisode, lang, siteId);
  }, [matched, playbackSeason, selectedEpisode, lang, siteId]);

  /* Si aucune saison HeiwaStream et pas d'épisodes, utiliser le total AniList pour l'affichage */
  const displayTotalEpisodes = useMemo(() => {
    if (effectiveSeasons.length > 0) {
      return effectiveSeasons.reduce((sum, s) => sum + s.episodeCount, 0);
    }
    return totalEpisodes;
  }, [effectiveSeasons, totalEpisodes]);

  /* Réinitialise l'erreur de sync quand la langue change */
  useEffect(() => {
    setSyncError(null);
  }, [lang]);

  /* Écoute les messages de l'iframe pour la progression (temps de lecture, épisode, etc.) */
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Vérifier l'origine pour la sécurité
      if (event.origin !== "https://heiwastream.fr") return;
      
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        
        // Format postMessage repris de Cineflow/ZPLAYER
        if (data && typeof data === "object") {
          if (data.heiwa === "time") {
            const progressSeconds = Number(data.position);
            if (Number.isFinite(progressSeconds) && progressSeconds >= 0) {
              progressSecondsRef.current = Math.round(progressSeconds);
              if (Date.now() - lastProgressSaveRef.current >= 15_000) {
                lastProgressSaveRef.current = Date.now();
                void addToHistory({
                  animeId,
                  title: displayTitle,
                  coverImage,
                  season: selectedSeason,
                  episode: selectedEpisode,
                  totalEpisodes,
                  language: lang,
                  progressSeconds: progressSecondsRef.current,
                });
              }
            }
          }
          if (data.heiwa === "episode" && data.episode) {
            const newEpisode = Number(data.episode);
            if (!isNaN(newEpisode) && newEpisode !== selectedEpisode) {
              setSelectedEpisode(newEpisode);
            }
            const newSeason = Number(data.season ?? data.saison);
            if (!isNaN(newSeason) && newSeason !== selectedSeason) {
              setSelectedSeason(newSeason);
            }
          }
        }
      } catch {
        // Ignore les messages non-JSON
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [selectedSeason, selectedEpisode, lang, animeId, displayTitle, coverImage, totalEpisodes, addToHistory]);

  /* Sauvegarde la progression quand l'épisode/saison/langue change (côté client) - DEBOUNCED */
  const saveProgress = useCallback(async () => {
    if (!matched) return;
    if (!activeProfileId) return;
    const currentState = { season: selectedSeason, episode: selectedEpisode, lang };
    if (
      lastSavedStateRef.current &&
      lastSavedStateRef.current.season === currentState.season &&
      lastSavedStateRef.current.episode === currentState.episode &&
      lastSavedStateRef.current.lang === currentState.lang
    ) return;
    lastSavedStateRef.current = currentState;
    const saved = await addToHistory({
      animeId,
      title: displayTitle,
      coverImage,
      season: selectedSeason,
      episode: selectedEpisode,
      totalEpisodes,
      language: lang,
      progressSeconds: progressSecondsRef.current,
    });
    setSyncError(saved ? null : "Sync échouée");
  }, [matched, animeId, selectedSeason, selectedEpisode, lang, activeProfileId, addToHistory, displayTitle, coverImage, totalEpisodes]);

  // Déclencher la sauvegarde DEBOUNCÉE quand l'utilisateur change d'épisode/saison/langue
  useEffect(() => {
    if (!matched) return;
    
    // Clear previous timeout
    if (saveProgressTimeoutRef.current) {
      clearTimeout(saveProgressTimeoutRef.current);
    }
    
    // Debounce 500ms pour éviter les appels en rafale
    saveProgressTimeoutRef.current = setTimeout(() => {
      saveProgress();
    }, 500);

    return () => {
      if (saveProgressTimeoutRef.current) {
        clearTimeout(saveProgressTimeoutRef.current);
      }
    };
  }, [selectedSeason, selectedEpisode, lang, saveProgress, matched]);

  /* État : en cours de recherche */
  if (isFinding) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <div className="flex items-center justify-center gap-2 text-muted-foreground">
          Recherche de l'animé sur HeiwaStream…
        </div>
      </div>
    );
  }

  /* État : erreur lors de la recherche */
  if (findIsError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <RefreshCw className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold text-foreground">Erreur de recherche</h2>
        <p className="mt-2 text-muted-foreground">
          {findError?.message || "Impossible de contacter HeiwaStream."}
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

  /* État : animé non trouvé sur HeiwaStream */
  if (!matched) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 text-center">
        <Tv className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold text-foreground">Source vidéo introuvable pour cet animé</h2>
        <p className="mt-2 text-muted-foreground">
          Aucune correspondance HeiwaStream sûre n'a été trouvée pour « {displayTitle} ». La lecture n'est pas disponible.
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

  /* --- Lecteur prêt --- */
  return (
    <div className="mx-auto max-w-[1400px] px-5 sm:px-10 py-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Lecteur vidéo (iframe HeiwaStream) */}
        <div className="col-span-1 lg:col-span-1">
          <div className="relative w-full aspect-video overflow-hidden rounded-xl bg-black">
            {embedUrl ? (
              <iframe
                key={embedUrl}
                ref={iframeRef}
                title={`${displayTitle} - S${String(playbackSeason).padStart(2, "0")}E${String(selectedEpisode).padStart(2, "0")}`}
                src={embedUrl}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                scrolling="no"
                className="absolute inset-y-0 left-0 block h-full w-[calc(100%+16px)] max-w-none border-0 m-0 p-0"
                onLoad={() => setIframeLoadError(false)}
                onError={() => setIframeLoadError(true)}
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                <Tv className="h-10 w-10 mb-2 opacity-50" />
                <p className="text-sm">Préparation du lecteur…</p>
              </div>
            )}
            {/* Indicateur d'erreur iframe non-bloquant */}
            {iframeLoadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-surface/90 z-10">
                <div className="text-center p-4">
                  <AlertCircle className="mx-auto h-10 w-10 text-destructive/50 mb-2" />
                  <p className="text-sm text-muted-foreground">Impossible de charger le lecteur HeiwaStream</p>
                  <button
                    onClick={() => iframeRef.current?.contentWindow?.location?.reload()}
                    className="mt-2 text-xs text-primary hover:underline"
                  >
                    Réessayer le chargement
                  </button>
                </div>
              </div>
            )}
          </div>
          {unavailableRequestedSeason ? (
            <p className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="status">
              Saison {requestedSeason} pas encore disponible — lecture de la Saison {playbackSeason}.
            </p>
          ) : null}

          {/* Contrôles : Saison / Épisode / Langue */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {/* Sélecteur de saison */}
            <div className="relative" role="combobox" aria-label="Saison">
              <button
                type="button"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line bg-surface text-sm font-medium text-foreground hover:bg-accent transition"
                aria-expanded="false"
                aria-haspopup="listbox"
              >
                <span>Saison {playbackSeason}</span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
              <select
                value={playbackSeason}
                onChange={(e) => changeSeason(Number(e.target.value))}
                className="absolute inset-0 opacity-0 cursor-pointer"
                aria-label="Saison"
              >
                {effectiveSeasons.map((s: PlayerSeason) => (
                  <option key={s.season} value={s.season} disabled={s.isAvailable === false}>
                    {s.isAvailable === false
                      ? `Saison ${s.season} · ${s.statusLabel ?? "Indisponible"}`
                      : `Saison ${s.season}${s.year ? ` · ${s.year}` : ""} (${s.episodeCount} ép.)`}
                  </option>
                ))}
              </select>
            </div>

            {/* Sélecteur d'épisode */}
            <div className="relative" role="combobox" aria-label="Épisode">
              <button
                type="button"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line bg-surface text-sm font-medium text-foreground hover:bg-accent transition"
                aria-expanded="false"
                aria-haspopup="listbox"
              >
                <span>Épisode {selectedEpisode}</span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
              <select
                value={selectedEpisode}
                onChange={(e) => setSelectedEpisode(Number(e.target.value))}
                className="absolute inset-0 opacity-0 cursor-pointer"
                aria-label="Épisode"
              >
                {displayEpisodes.map((ep: HeiwaEpisode) => (
                  <option key={ep.episode} value={ep.episode}>
                    {`Épisode ${ep.episode}${ep.title ? ` — ${ep.title}` : ""}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Sélecteur de langue */}
            <div role="radiogroup" aria-label="Langue" className="inline-flex gap-1 rounded-full border border-line bg-surface p-1">
              {languageOptions.map((l) => (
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

            {/* Indicateur de synchronisation NON-BLOQUANT */}
            {syncError && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-destructive/10 text-destructive text-xs font-medium" role="status">
                <AlertCircle className="h-3 w-3" />
                <span>{syncError}</span>
              </span>
            )}
          </div>

          {/* Infos techniques discrètes */}
          <details className="mt-4 text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none flex items-center gap-1">
              <span>Détails techniques</span>
              <ChevronDown className="h-3 w-3" />
            </summary>
            <pre className="mt-2 p-2 rounded bg-surface overflow-auto text-[10px] max-h-32">
              {JSON.stringify({ tmdb: matched.tmdb, type: matched.type, season: playbackSeason, episode: selectedEpisode, lang, siteId }, null, 2)}
            </pre>
          </details>
        </div>

        {/* Sidebar : informations + sélecteur d'épisodes */}
        <div className="col-span-1 lg:col-span-1 flex flex-col space-y-6 h-full min-h-0">
          <section className="space-y-3 shrink-0">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Informations</h3>
            <div className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">TMDB ID</span>
                <span className="font-mono">{matched.tmdb}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Type</span>
                <span>{matched.type === "tv" ? "Série TV" : "Film"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Titre HeiwaStream</span>
                <span className="truncate max-w-[150px]">{matched.title}</span>
              </div>
              {matched.year && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Année</span>
                  <span>{matched.year}</span>
                </div>
              )}
              {matched.kind && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Format</span>
                  <span>{matched.kind === "series" ? "Série" : "Film"}</span>
                </div>
              )}
              {matched.quality && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Qualité</span>
                  <span>{matched.quality}</span>
                </div>
              )}
              {matched.ids?.imdb && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">IMDB ID</span>
                  <span className="font-mono">{matched.ids.imdb}</span>
                </div>
              )}
              {matched.ids?.tvdb && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">TVDB ID</span>
                  <span className="font-mono">{matched.ids.tvdb}</span>
                </div>
              )}
              {typeof matched.mobile === "boolean" && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mobile</span>
                  <span>{matched.mobile ? "Compatible" : "Non compatible"}</span>
                </div>
              )}
              {matched.languages && matched.languages.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Langues dispo</span>
                  <span>{matched.languages.join(", ")}</span>
                </div>
              )}
              {effectiveSeasons.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Saisons (HeiwaStream)</span>
                  <span>{effectiveSeasons.length}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Épisodes (HeiwaStream)</span>
                <span>{displayTotalEpisodes}</span>
              </div>
              {totalEpisodes > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Épisodes (AniList)</span>
                  <span>{totalEpisodes}</span>
                </div>
              )}
            </div>
          </section>

          {/* Panneau sélecteur d'épisodes */}
          <section className="flex-1 min-h-0 flex flex-col space-y-4">
            {/* Onglets pilule */}
            <div className="rounded-full border border-white/10 bg-white/5 p-1">
              <button
                onClick={() => setEpisodePanelTab("episodes")}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium transition",
                  episodePanelTab === "episodes"
                    ? "bg-white text-black font-semibold shadow-sm"
                    : "text-white/70 hover:text-white",
                )}
              >
                Épisodes · {displayEpisodes.length}
              </button>
              <button
                onClick={() => setEpisodePanelTab("langues")}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium transition",
                  episodePanelTab === "langues"
                    ? "bg-white text-black font-semibold shadow-sm"
                    : "text-white/70 hover:text-white",
                )}
              >
                Langues · {languageOptions.length}
              </button>
            </div>

            {/* Contenu des onglets */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {episodePanelTab === "episodes" ? (
                <>
                  {effectiveSeasons.length > 1 && (
                    <div className="flex items-center gap-2 px-2 mb-1">
                      <label className="text-xs text-white/50">Saison</label>
                      <select
                        value={playbackSeason}
                        onChange={(e) => changeSeason(Number(e.target.value))}
                        className="bg-white/5 border border-white/10 rounded px-2 py-1 text-xs text-white"
                      >
                        {effectiveSeasons.map((s: PlayerSeason) => (
                          <option key={s.season} value={s.season} disabled={s.isAvailable === false}>
                            {s.isAvailable === false
                              ? `Saison ${s.season} · ${s.statusLabel ?? "Indisponible"}`
                              : `Saison ${s.season}${s.year ? ` · ${s.year}` : ""}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {displayEpisodes.map((ep: HeiwaEpisode) => {
                    const isActive = ep.episode === selectedEpisode;
                    const epTitle = ep.title || `Épisode ${ep.episode}`;
                    return (
                      <button
                        key={ep.episode}
                        onClick={() => setSelectedEpisode(ep.episode)}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition",
                          isActive
                            ? "border-white/30 bg-white/[0.06]"
                            : "border-transparent hover:bg-white/[0.04] hover:border-white/15",
                        )}
                      >
                        <div className="shrink-0">
                          <div className="w-24 sm:w-28 aspect-video rounded-lg object-cover bg-surface/50">
                            {ep.still ? (
                              <img
                                src={ep.still}
                                alt={`Épisode ${ep.episode}`}
                                className="w-full h-full object-cover"
                              />
                            ) : coverImage ? (
                              <img
                                src={coverImage}
                                alt={`Épisode ${ep.episode}`}
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-white truncate">
                              E{String(ep.episode).padStart(2, "0")}
                            </span>
                            <span className="text-xs text-white truncate">{epTitle}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-white/60">
                            {isActive ? (
                              <>
                                <span>En lecture</span>
                                {ep.runtime && (
                                  <span>· {ep.runtime} min</span>
                                )}
                              </>
                            ) : (
                              <span>Saison {ep.season}</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </>
              ) : (
                <>
                  {languageOptions.map((l) => {
                    const isActive = lang === l;
                    return (
                      <button
                        key={l}
                        onClick={() => setLang(l as Lang)}
                        className={cn(
                          "flex items-center justify-between rounded-xl border px-3 py-2.5 transition",
                          isActive
                            ? "border-white/30 bg-white/[0.06]"
                            : "border-transparent hover:bg-white/[0.04] hover:border-white/15",
                        )}
                      >
                        <span className={cn("text-xs font-medium", isActive ? "text-white" : "text-white/70")}>
                          {l}
                        </span>
                        {isActive && <span className="text-xs text-white/50">Actif</span>}
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            {/* Bouton Suivant fixe en bas */}
            <div className="border-t border-white/10 pt-3 mt-2 shrink-0">
              <button
                onClick={() => {
                  if (!nextTarget) return;
                  setSelectedSeason(nextTarget.season);
                  setSelectedEpisode(nextTarget.episode);
                }}
                disabled={!nextTarget}
                className={cn(
                  "w-full flex items-center justify-center gap-2 rounded-full border border-white/10 bg-white text-black font-semibold px-4 py-2.5 transition",
                  !nextTarget
                    ? "opacity-50 cursor-not-allowed"
                    : "hover:bg-white/90",
                )}
              >
                <span>
                  {nextTarget
                    ? `Suivant · Saison ${nextTarget.season} · E${String(nextTarget.episode).padStart(2, "0")} ›`
                    : "Dernier épisode"}
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default AnimePlayer;