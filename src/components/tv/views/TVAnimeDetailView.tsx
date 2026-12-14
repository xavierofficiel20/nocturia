import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Bookmark, BookmarkCheck, Check, Heart, Play, Star } from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  genreLabel,
  STATUS_LABELS,
  titleOf,
  type MediaDetail,
} from "@/lib/anilist";
import { useDominantColor } from "@/hooks/useDominantColor";
import { useTV } from "@/lib/tv-context";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { TVVideoPlayer } from "@/components/tv/views/TVVideoPlayer";
import { TVExpandableRow } from "@/components/tv/TVExpandableRow";
import { cn } from "@/lib/utils";

interface TVAnimeDetailViewProps {
  media: MediaDetail;
}

export function TVAnimeDetailView({ media }: TVAnimeDetailViewProps) {
  const navigate = useNavigate();
  const { setContextHints, playSound } = useTV();
  const { preferences } = useThemePreferences();
  const {
    activeProfileId,
    watchList,
    watchHistory,
    addToWatchList,
    removeFromWatchList,
    updateWatchEntry,
  } = useProfile();

  const title = titleOf(media, preferences.titleFormat);
  const poster = media.coverImage.extraLarge ?? media.coverImage.large ?? null;
  const backdrop = media.bannerImage ?? poster;
  const palette = useDominantColor(poster, media.coverImage.color, media.id, true);

  const listEntry = useMemo(
    () => watchList.find((w) => Number(w.animeId) === Number(media.id)),
    [media.id, watchList],
  );
  const historyEntry = useMemo(
    () => watchHistory.find((h) => Number(h.animeId) === Number(media.id)) ?? null,
    [media.id, watchHistory],
  );

  const seasons = useMemo(() => {
    if (media.seriesRoot.seasons.length > 0) return media.seriesRoot.seasons;
    return [
      {
        season: 1,
        episodeCount: episodeCount(media) || 12,
        name: "Saison 1",
      },
    ];
  }, [media]);

  const initialSeason =
    historyEntry?.season ?? media.seriesRoot.targetSeason ?? seasons[0]?.season ?? 1;
  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason);
  const activeSeasonObj = seasons.find((s) => s.season === selectedSeason) ??
    seasons[0] ?? { season: 1, episodeCount: 12 };
  const totalEpInSeason = Math.max(1, activeSeasonObj.episodeCount || episodeCount(media) || 12);

  const [selectedEpisode, setSelectedEpisode] = useState<number>(
    Math.min(totalEpInSeason, Math.max(1, historyEntry?.episode ?? listEntry?.episode ?? 1)),
  );
  const [lang, setLang] = useState<"VOSTFR" | "VF" | "VO">(preferences.defaultLanguage);
  const [playerVisible, setPlayerVisible] = useState(true);
  const playerAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Lancer / Sélectionner" },
      { key: "◄ ► ▲ ▼", label: "Épisodes & Contrôles" },
      { key: "Retour", label: "Sidebar / Précédent" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [setContextHints]);

  const inList = Boolean(listEntry);
  const isFav = Boolean(listEntry?.isFavorite);
  const watchedUpTo = Math.max(listEntry?.episode ?? 0, historyEntry?.episode ?? 0);

  const handleToggleList = () => {
    playSound("select");
    if (!activeProfileId) {
      void navigate({ to: "/profils" });
      return;
    }
    if (inList) {
      void removeFromWatchList(media.id);
    } else {
      void addToWatchList({
        animeId: media.id,
        title,
        coverImage: poster,
        status: "En cours",
        episode: selectedEpisode,
        totalEpisodes: totalEpInSeason,
        language: lang,
      });
    }
  };

  const handleToggleFav = () => {
    playSound("select");
    if (!activeProfileId) {
      void navigate({ to: "/profils" });
      return;
    }
    if (!inList) {
      void addToWatchList({
        animeId: media.id,
        title,
        coverImage: poster,
        status: "Favoris",
        isFavorite: true,
        episode: selectedEpisode,
        totalEpisodes: totalEpInSeason,
        language: lang,
      });
    } else {
      void updateWatchEntry(media.id, {
        isFavorite: !isFav,
        status: !isFav ? "Favoris" : "En cours",
      });
    }
  };

  const scrollToPlayer = () => {
    playSound("select");
    setPlayerVisible(true);
    window.requestAnimationFrame(() => {
      playerAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const recommendations = useMemo(
    () =>
      media.recommendations.nodes
        .map((n) => n.mediaRecommendation)
        .filter((m): m is NonNullable<typeof m> => Boolean(m))
        .slice(0, 12),
    [media.recommendations.nodes],
  );

  const visibleEpisodes = Array.from({ length: Math.min(totalEpInSeason, 60) }, (_, i) => i + 1);

  return (
    <div className="space-y-10">
      {/* Dynamic Poster Gradient Detail Hero */}
      <section
        data-tv-section="tv-detail-hero"
        className="relative isolate overflow-hidden rounded-[2rem] border p-8 lg:p-10"
        style={{
          backgroundImage: palette.surfaceGradient,
          borderColor: palette.borderColor,
        }}
      >
        {backdrop ? (
          <img
            src={backdrop}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 -z-20 h-full w-full object-cover opacity-20"
          />
        ) : null}

        <div className="relative z-10 grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:items-end">
          <div className="overflow-hidden rounded-2xl border border-white/20 bg-black/40 shadow-2xl">
            {poster ? (
              <img
                src={poster}
                alt={title}
                referrerPolicy="no-referrer"
                className="aspect-[2/3] w-full object-cover"
              />
            ) : null}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-sm text-white/80 tabular-nums">
              {media.averageScore ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Star className="h-4 w-4 fill-current" style={{ color: palette.accentHex }} />
                  {(media.averageScore / 10).toFixed(1)}
                </span>
              ) : null}
              {media.seasonYear ? <span>· {media.seasonYear}</span> : null}
              {media.status ? <span>· {STATUS_LABELS[media.status] ?? media.status}</span> : null}
              {media.format ? <span>· {FORMAT_LABELS[media.format] ?? media.format}</span> : null}
              <span>· {totalEpInSeason} épisodes</span>
              {media.studios?.nodes[0]?.name ? <span>· {media.studios.nodes[0].name}</span> : null}
            </div>

            <h1 className="mt-2 font-serif text-5xl font-medium leading-[1.04] tracking-tight text-balance text-white">
              {title}
            </h1>

            {media.genres.length > 0 ? (
              <p className="mt-2.5 text-sm font-semibold" style={{ color: palette.accentHex }}>
                {media.genres.map(genreLabel).join(" · ")}
              </p>
            ) : null}

            <p className="mt-3.5 line-clamp-4 max-w-4xl text-base leading-relaxed text-white/82">
              {cleanDescription(media.description)}
            </p>

            {/* Primary Actions + Quick Language Switch */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-tv-focusable="true"
                data-tv-autofocus="true"
                data-tv-id="tv-detail-watch"
                onClick={scrollToPlayer}
                className="tv-focusable inline-flex h-14 items-center gap-2.5 rounded-2xl bg-white px-7 text-base font-bold text-[#09090d] shadow-xl"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>
                  Regarder S{selectedSeason} · Ép. {selectedEpisode}
                </span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-id="tv-detail-list"
                onClick={handleToggleList}
                className="tv-focusable inline-flex h-14 items-center gap-2 rounded-2xl border border-white/25 bg-black/35 px-5 text-base font-semibold text-white"
              >
                {inList ? (
                  <BookmarkCheck className="h-5 w-5 text-primary" />
                ) : (
                  <Bookmark className="h-5 w-5" />
                )}
                <span>{inList ? "Dans Ma Liste" : "Ma Liste"}</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-id="tv-detail-fav"
                onClick={handleToggleFav}
                aria-pressed={isFav}
                className="tv-focusable inline-flex h-14 items-center gap-2 rounded-2xl border border-white/25 bg-black/35 px-5 text-base font-semibold text-white"
              >
                <Heart
                  className={cn("h-5 w-5", isFav && "fill-current")}
                  style={isFav ? { color: palette.accentHex } : undefined}
                />
                <span>{isFav ? "Favori" : "Ajouter favori"}</span>
              </button>

              {/* Quick VF / VOSTFR Toggle */}
              <div className="inline-flex rounded-2xl border border-white/20 bg-black/40 p-1">
                {(["VOSTFR", "VF"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    data-tv-focusable="true"
                    data-tv-id={`tv-detail-lang-${l}`}
                    onClick={() => {
                      playSound("select");
                      setLang(l);
                    }}
                    className={cn(
                      "tv-focusable h-11 rounded-xl px-4 font-mono text-sm font-bold transition-colors",
                      lang === l ? "bg-white text-[#09090d]" : "text-white/75 hover:text-white",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-tv-focusable="true"
                data-tv-id="tv-detail-back"
                onClick={() => {
                  playSound("back");
                  void navigate({ to: "/catalogue" });
                }}
                className="tv-focusable ml-auto inline-flex h-14 items-center gap-2 rounded-2xl border border-white/20 bg-black/30 px-5 text-sm font-semibold text-white/90"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Catalogue</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 100% TV Video Player */}
      {playerVisible ? (
        <div ref={playerAnchorRef} id="lecteur" className="scroll-mt-8">
          <TVVideoPlayer
            animeId={media.id}
            title={media.title}
            format={media.format}
            seasonYear={media.seasonYear}
            startYear={media.startDate?.year ?? null}
            synonyms={media.synonyms}
            rootAniListId={media.seriesRoot.id}
            rootSeasons={media.seriesRoot.seasons}
            rootTitle={media.seriesRoot.title}
            rootSynonyms={media.seriesRoot.synonyms}
            rootYear={media.seriesRoot.year}
            targetSeason={selectedSeason}
            coverImage={poster}
            season={selectedSeason}
            episode={selectedEpisode}
            totalEpisodes={totalEpInSeason}
            language={lang}
            onLanguageChange={setLang}
            onEpisodeChange={(nextEp) => setSelectedEpisode(nextEp)}
          />
        </div>
      ) : null}

      {/* Season & Episode Selector with Watched Progress Bars */}
      <section data-tv-section="tv-detail-episodes" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-primary">Sélection d'épisodes · {lang}</p>
            <h2 className="mt-1 font-serif text-3xl font-medium text-foreground">
              Saison {selectedSeason} ({totalEpInSeason} épisodes)
            </h2>
          </div>

          {seasons.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {seasons.map((s) => {
                const active = s.season === selectedSeason;
                return (
                  <button
                    key={s.season}
                    type="button"
                    data-tv-focusable="true"
                    data-tv-id={`tv-season-${s.season}`}
                    onClick={() => {
                      playSound("select");
                      setSelectedSeason(s.season);
                      setSelectedEpisode(1);
                    }}
                    className={cn(
                      "tv-focusable h-12 rounded-xl border px-5 text-sm font-semibold",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-white/[0.12] bg-surface text-foreground",
                    )}
                  >
                    Saison {s.season}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
          {visibleEpisodes.map((ep) => {
            const isCurrent = ep === selectedEpisode;
            const isWatched = ep < watchedUpTo || (ep === watchedUpTo && watchedUpTo > 0);
            const pct = isWatched ? 100 : isCurrent ? 35 : 0;

            return (
              <button
                key={ep}
                type="button"
                data-tv-focusable="true"
                data-tv-id={`tv-ep-${selectedSeason}-${ep}`}
                onClick={() => {
                  playSound("select");
                  setSelectedEpisode(ep);
                  scrollToPlayer();
                }}
                className={cn(
                  "tv-focusable relative overflow-hidden rounded-2xl border p-4 text-left transition-colors",
                  isCurrent
                    ? "border-primary bg-primary/22 text-white"
                    : "border-white/[0.1] bg-surface text-foreground",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-lg font-bold tabular-nums">
                    Ép. {String(ep).padStart(2, "0")}
                  </span>
                  {isWatched ? (
                    <Check className="h-4 w-4 text-primary" />
                  ) : isCurrent ? (
                    <Play className="h-4 w-4 fill-current text-primary" />
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isCurrent ? "En lecture" : isWatched ? "Vu" : lang}
                </p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recommendations in Push-Expand Row */}
      {recommendations.length > 0 ? (
        <TVExpandableRow
          sectionId="tv-detail-recs"
          eyebrow="Dans le même esprit"
          title="Recommandations"
          items={recommendations.map((m) => ({ media: m }))}
        />
      ) : null}
    </div>
  );
}
