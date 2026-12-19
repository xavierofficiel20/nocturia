import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Play, Star } from "lucide-react";
import { type Media } from "@/lib/anilist";
import { useTV, DEFAULT_TV_HINTS } from "@/lib/tv-context";
import { type HistoryItem } from "@/lib/profiles";
import { useNocturiaExtras } from "@/lib/nocturia-extras";
import { pickSurpriseAnime } from "@/lib/surprise";
import { buildAnimeSlugParam } from "@/lib/seo";
import { TVExpandableRow, type TVRowItem } from "@/components/tv/TVExpandableRow";
import { TVHeroTrailer } from "@/components/tv/TVHeroTrailer";

interface TVHomeViewProps {
  trending: Media[];
  season: Media[];
  popular: Media[];
  top: Media[];
  history: HistoryItem[];
  isLoading: boolean;
}

export function TVHomeView({
  trending,
  season,
  popular,
  top,
  history,
  isLoading,
}: TVHomeViewProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setContextHints, playSound } = useTV();
  const extras = useNocturiaExtras();

  const featuredSlides = useMemo(() => trending.slice(0, 5), [trending]);
  const [surpriseLoading, setSurpriseLoading] = useState(false);

  useEffect(() => {
    setContextHints(DEFAULT_TV_HINTS);
  }, [setContextHints]);

  // Build "Reprendre la lecture" items (authenticated history, or fallback to recentlyViewed on guest)
  const resumeItems = useMemo<TVRowItem[]>(() => {
    if (history.length > 0) {
      return history.map((item) => {
        const total = item.totalEpisodes > 0 ? item.totalEpisodes : 12;
        const pct = total > 0 ? Math.round((item.episode / total) * 100) : 0;
        const media: Media = {
          id: item.animeId,
          title: {
            romaji: item.title,
            english: null,
            native: null,
            userPreferred: item.title,
          },
          coverImage: { extraLarge: item.coverImage, large: item.coverImage, color: null },
          bannerImage: null,
          averageScore: null,
          genres: [],
          seasonYear: null,
          season: null,
          format: "TV",
          episodes: total,
          status: null,
          description: null,
          popularity: null,
          trailer: null,
          studios: null,
          nextAiringEpisode: null,
        };
        return {
          media,
          resume: {
            season: item.season,
            episode: item.episode,
            totalEpisodes: total,
            pct,
          },
        };
      });
    }
    if (extras.recentlyViewed.length > 0) {
      return extras.recentlyViewed.slice(0, 8).map((rv) => ({
        media: {
          id: rv.id,
          title: { romaji: rv.title, english: null, native: null, userPreferred: rv.title },
          coverImage: { extraLarge: rv.coverImage, large: rv.coverImage, color: null },
          bannerImage: null,
          averageScore: rv.score,
          genres: [],
          seasonYear: rv.year,
          season: null,
          format: "TV",
          episodes: null,
          status: null,
          description: null,
          popularity: null,
          trailer: null,
          studios: null,
          nextAiringEpisode: null,
        },
      }));
    }
    return [];
  }, [extras.recentlyViewed, history]);

  const topResume = history[0] ?? null;

  const handleSurprise = async () => {
    if (surpriseLoading) return;
    playSound("select");
    setSurpriseLoading(true);
    const pick = await pickSurpriseAnime(queryClient);
    setSurpriseLoading(false);
    if (pick) {
      void navigate({
        to: "/anime/$id",
        params: { id: buildAnimeSlugParam(pick.id, pick.title.english || pick.title.romaji) },
        search: { season: undefined, episode: undefined },
      });
    }
  };

  return (
    <div className="space-y-11">
      {/* Ultra-fast "Reprendre la lecture" Quick Banner at top when history exists */}
      {topResume ? (
        <section
          data-tv-section="tv-home-quick-resume"
          className="flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-primary/35 bg-gradient-to-r from-primary/18 via-surface to-surface p-5"
        >
          <div className="flex min-w-0 items-center gap-4">
            {topResume.coverImage ? (
              <img
                src={topResume.coverImage}
                alt={topResume.title}
                referrerPolicy="no-referrer"
                className="h-18 w-13 shrink-0 rounded-xl object-cover ring-1 ring-white/15"
              />
            ) : null}
            <div className="min-w-0">
              <p className="font-mono text-xs text-primary">
                Reprendre instantanément · Saison {topResume.season} · Épisode {topResume.episode}
              </p>
              <h2 className="mt-0.5 truncate font-serif text-2xl font-medium text-foreground">
                {topResume.title}
              </h2>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-2 w-48 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          6,
                          Math.round(
                            (topResume.episode / Math.max(1, topResume.totalEpisodes || 12)) * 100,
                          ),
                        ),
                      )}%`,
                    }}
                  />
                </div>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {topResume.episode} / {topResume.totalEpisodes || 12} ép.
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-quick-resume-btn"
            onClick={() => {
              playSound("select");
              void navigate({
                to: "/anime/$id",
                params: { id: buildAnimeSlugParam(topResume.animeId, topResume.title) },
                search: { season: topResume.season, episode: topResume.episode },
                hash: "lecteur",
              });
            }}
            className="tv-focusable inline-flex h-13 shrink-0 items-center gap-2.5 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground shadow-lg"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>Reprendre Ép. {topResume.episode}</span>
          </button>
        </section>
      ) : null}

      {/* 10-Foot Cinematic Hero with Upgraded Background Trailer & Theater Mode */}
      <TVHeroTrailer
        featuredSlides={featuredSlides}
        hasTopResume={Boolean(topResume)}
        surpriseLoading={surpriseLoading}
        onSurprise={() => void handleSurprise()}
      />

      {/* Push-Expand Carousels */}
      {resumeItems.length > 0 ? (
        <TVExpandableRow
          sectionId="tv-row-resume"
          eyebrow={history.length > 0 ? "Continuer" : "Récemment vus"}
          title={history.length > 0 ? "Reprendre la lecture" : "Consultés récemment"}
          seeAllTo="/ma-liste"
          items={resumeItems}
        />
      ) : null}

      <TVExpandableRow
        sectionId="tv-row-trending"
        eyebrow="01 · Sélection du moment"
        title="Tendances de la semaine"
        seeAllTo="/catalogue"
        loading={isLoading}
        items={trending.map((media, idx) => ({ media, rank: idx + 1 }))}
      />

      <TVExpandableRow
        sectionId="tv-row-season"
        eyebrow="02 · Diffusion actuelle"
        title="Saison en cours"
        seeAllTo="/catalogue"
        loading={isLoading}
        items={season.map((media) => ({ media }))}
      />

      <TVExpandableRow
        sectionId="tv-row-popular"
        eyebrow="03 · Incontournables"
        title="Les plus suivis"
        seeAllTo="/catalogue"
        loading={isLoading}
        items={popular.map((media) => ({ media }))}
      />

      <TVExpandableRow
        sectionId="tv-row-top"
        eyebrow="04 · Chefs-d'œuvre"
        title="Notes de référence"
        seeAllTo="/catalogue"
        loading={isLoading}
        items={top.map((media) => ({ media }))}
      />

      {/* Quick star cue if error / empty */}
      {!isLoading && trending.length === 0 ? (
        <div className="flex items-center gap-3 rounded-3xl border border-white/[0.1] bg-surface p-8 text-base text-muted-foreground">
          <Star className="h-5 w-5 text-primary" />
          <span>Impossible de charger le flux AniList pour le moment.</span>
        </div>
      ) : null}
    </div>
  );
}
