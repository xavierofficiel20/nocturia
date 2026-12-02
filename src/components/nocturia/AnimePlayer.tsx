"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { findHeiwaAnimeFromAniList } from "@/lib/heiwa.server.fn";
import { RefreshCw, Tv } from "lucide-react";
import { useProfile } from "@/lib/profiles";

interface AnimePlayerProps {
  animeId: number;
  title: { romaji: string | null; english: string | null; native: string | null; userPreferred?: string | null };
  format: string | null;
  seasonYear: number | null;
  startYear: number | null;
  synonyms: string[] | null;
  rootAniListId: number;
  rootSeasons: { season: number; episodeCount: number; name?: string | undefined }[];
  rootTitle: { romaji: string | null; english: string | null; native: string | null };
  rootSynonyms: string[];
  rootYear: number | null;
  targetSeason: number;
  coverImage: string | null;
  totalEpisodes: number;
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
}: AnimePlayerProps) {
  const displayTitle = title.english ?? title.romaji ?? title.native ?? "Sans titre";
  const { activeProfileId, addToHistory } = useProfile();
  const savedProfileRef = useRef<string | null>(null);

  const {
    data: resolution,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "heiwa",
      "fribb-embed",
      animeId,
      rootAniListId,
      targetSeason,
      format,
      seasonYear,
      startYear,
    ],
    queryFn: () =>
      findHeiwaAnimeFromAniList({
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
      }),
    enabled: animeId > 0,
    staleTime: 1000 * 60 * 60 * 24,
    retry: 1,
  });

  const matched = resolution?.matched ? resolution.anime : null;
  const embedUrl = matched?.embedUrl ?? null;

  useEffect(() => {
    if (!matched || !activeProfileId || savedProfileRef.current === activeProfileId) return;
    savedProfileRef.current = activeProfileId;
    void addToHistory({
      animeId,
      title: displayTitle,
      coverImage,
      season: 1,
      episode: 1,
      totalEpisodes,
      language: "VOSTFR",
      progressSeconds: 0,
    });
  }, [matched, activeProfileId, addToHistory, animeId, displayTitle, coverImage, totalEpisodes]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-center text-muted-foreground">
        Préparation du lecteur…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <RefreshCw className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
        <h2 className="text-xl font-semibold text-foreground">Erreur de résolution du lecteur</h2>
        <p className="mt-2 text-muted-foreground">
          {error instanceof Error ? error.message : "Impossible de résoudre cet animé."}
        </p>
      </div>
    );
  }

  if (!embedUrl) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <Tv className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
        <h2 className="text-xl font-semibold text-foreground">Source vidéo introuvable</h2>
        <p className="mt-2 text-muted-foreground">
          Aucun identifiant TMDB Fribb n’a été trouvé pour « {displayTitle} ».
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-10">
      <iframe
        key={embedUrl}
        src={embedUrl}
        title={displayTitle}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        className="w-full aspect-video border-0 block rounded-xl bg-black"
      />
      {matched ? (
        <section className="mt-5 rounded-xl border border-line bg-surface/70 p-4 sm:p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Informations
          </h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Titre</dt>
              <dd className="mt-1 truncate font-medium text-foreground">{displayTitle}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Format</dt>
              <dd className="mt-1 font-medium text-foreground">
                {matched.type === "tv" ? "Série TV" : "Film"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">TMDB</dt>
              <dd className="mt-1 font-mono font-medium text-foreground">{matched.tmdb}</dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}

export default AnimePlayer;
