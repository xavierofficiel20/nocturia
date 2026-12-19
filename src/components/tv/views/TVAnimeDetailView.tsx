import { useEffect, useMemo, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Bookmark, BookmarkCheck, Heart, Play, Star } from "lucide-react";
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

  const initialSeason = historyEntry?.season ?? media.seriesRoot.targetSeason ?? 1;
  const totalEpisodes = Math.max(1, episodeCount(media) || 12);
  const initialEpisode = Math.max(1, historyEntry?.episode ?? listEntry?.episode ?? 1);
  const defaultLang = preferences.defaultLanguage;
  const playerAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Sélectionner" },
      { key: "◄ ► ▲ ▼", label: "Naviguer" },
      { key: "Retour", label: "Sidebar / Précédent" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [setContextHints]);

  const inList = Boolean(listEntry);
  const isFav = Boolean(listEntry?.isFavorite);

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
        episode: initialEpisode,
        totalEpisodes,
        language: defaultLang,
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
        episode: initialEpisode,
        totalEpisodes,
        language: defaultLang,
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
              <span>· {totalEpisodes} épisodes</span>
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

            {/* Primary Actions */}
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
                  {historyEntry
                    ? `Reprendre S${initialSeason} · Ép. ${initialEpisode}`
                    : "Regarder"}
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

      {/* Pure HeiwaStream Player */}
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
          targetSeason={initialSeason}
          coverImage={poster}
          synopsis={media.description ?? null}
          season={initialSeason}
          episode={initialEpisode}
          totalEpisodes={totalEpisodes}
          language={defaultLang}
        />
      </div>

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
