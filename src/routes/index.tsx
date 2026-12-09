import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { homeQuery, episodeCount, type Media } from "@/lib/anilist";
import { Hero } from "@/components/nocturia/Hero";
import { Row } from "@/components/nocturia/Row";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { ForYouRow } from "@/components/nocturia/ForYouRow";
import { X } from "lucide-react";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { useThemePreferences, type HomeBlockId } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nocturia — Streaming d'animés" },
      {
        name: "description",
        content:
          "Animé en vedette, tendances de la semaine, saison en cours et meilleurs animés sur Nocturia.",
      },
      { property: "og:title", content: "Nocturia — Streaming d'animés" },
      {
        property: "og:description",
        content: "Tendances, saison en cours, populaires et mieux notés.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { data, isLoading, isError, error } = useQuery(homeQuery());
  const { preferences } = useThemePreferences();
  const { activeProfile, watchHistory, isCloudReady, removeFromHistory } = useProfile();
  const featured = data?.trending.media[0];
  const history = watchHistory;
  const visibleBlocks = preferences.homeBlocks.filter((block) => block.visible);

  const renderBlock = (id: HomeBlockId) => {
    switch (id) {
      case "featured":
        return <Hero media={featured} />;
      case "resume":
        return (
          <Row title="Reprendre la lecture" to="/ma-liste" loading={isLoading || !isCloudReady}>
            {!isCloudReady ? (
              <div className="w-full rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center text-sm text-muted-foreground">
                Chargement de votre historique…
              </div>
            ) : history.length === 0 ? (
              <div className="w-full rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center text-sm text-muted-foreground">
                Aucun animé en cours. Commencez à regarder pour reprendre ici.
              </div>
            ) : (
              history.map((item) => {
                const total = item.totalEpisodes > 0 ? item.totalEpisodes : 12;
                const pct = total > 0 ? Math.round((item.episode / total) * 100) : 0;
                const historyMedia: Media = {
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
                  format: null,
                  episodes: item.totalEpisodes,
                  status: null,
                  description: null,
                  popularity: null,
                  trailer: null,
                  studios: null,
                  nextAiringEpisode: null,
                };
                return (
                  <div key={item.animeId} className="relative group">
                    <AnimeCard
                      media={historyMedia}
                      resumeSeason={item.season}
                      resumeEpisode={item.episode}
                      progress={{
                        label: `S${item.season} · Ép. ${item.episode}`,
                        sub: `Épisode ${item.episode} / ${total}`,
                        pct,
                      }}
                    />
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeFromHistory(item.animeId);
                      }}
                      aria-label={`Retirer ${item.title} de l'historique`}
                      className="absolute top-2 right-2 glass grid h-6 w-6 place-items-center rounded-full transition hover:bg-accent"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </Row>
        );
      case "forYou":
        return <ForYouRow />;
      case "trending":
        return (
          <Row title="Tendances de la semaine" to="/catalogue" loading={isLoading}>
            {data?.trending.media.map((m) => (
              <AnimeCard key={m.id} media={m} />
            ))}
          </Row>
        );
      case "season":
        return (
          <Row title="Saison en cours" to="/saison" loading={isLoading}>
            {data?.season.media.map((m) => (
              <AnimeCard key={m.id} media={m} />
            ))}
          </Row>
        );
      case "popular":
        return (
          <Row title="Populaires" to="/populaires" loading={isLoading}>
            {data?.popular.media.map((m) => (
              <AnimeCard key={m.id} media={m} />
            ))}
          </Row>
        );
      case "top":
        return (
          <Row title="Mieux notés" to="/catalogue" loading={isLoading}>
            {data?.top.media.map((m) => (
              <AnimeCard key={m.id} media={m} />
            ))}
          </Row>
        );
    }
  };

  return (
    <>
      {visibleBlocks.map((block, index) => {
        const previousBlock = index > 0 ? visibleBlocks[index - 1] : undefined;
        const overlapsHero = block.id !== "featured" && previousBlock?.id === "featured";
        return (
          <div
            key={block.id}
            className={cn(
              block.id !== "featured" && "mb-14",
              overlapsHero && "relative z-20 -mt-12 sm:-mt-16",
              index === 0 && block.id !== "featured" && "pt-28",
            )}
          >
            {renderBlock(block.id)}
          </div>
        );
      })}
      {isError ? (
        <div className="relative z-20 mx-auto max-w-[1400px] px-5 sm:px-10">
          <ErrorNote message={error.message} />
        </div>
      ) : null}
    </>
  );
}
