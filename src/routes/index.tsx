import { Suspense, lazy, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { homeQuery, type Media } from "@/lib/anilist";
import { selectShowcaseSlices } from "@/lib/home-showcase";
import { Hero } from "@/components/nocturia/Hero";
import { DesktopEditorialSpotlight } from "@/components/nocturia/DesktopEditorialSpotlight";
import { Row } from "@/components/nocturia/Row";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { Clock, Star, Trash2, X } from "lucide-react";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { useThemePreferences, type HomeBlockId } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { clearRecentlyViewed, useNocturiaExtras } from "@/lib/nocturia-extras";
import { useSiteConfig } from "@/lib/site-config";
import { useIsDesktopViewport } from "@/lib/performance";
import {
  buildCanonicalUrl,
  buildHomeWebSiteJsonLd,
  buildPublicPageHead,
  getCanonicalSiteUrl,
} from "@/lib/seo";
import { fetchSsrHomeData } from "@/lib/seo-fetch";
import { useTV } from "@/lib/tv-context";
import { cn } from "@/lib/utils";

const MobileHome = lazy(() =>
  import("@/components/nocturia/MobileHome").then((m) => ({ default: m.MobileHome })),
);
const ForYouRow = lazy(() =>
  import("@/components/nocturia/ForYouRow").then((m) => ({ default: m.ForYouRow })),
);
const TVHomeView = lazy(() =>
  import("@/components/tv/views/TVHomeView").then((m) => ({ default: m.TVHomeView })),
);
const HomeFocusRow = lazy(() =>
  import("@/components/nocturia/home/HomeFocusRow").then((m) => ({ default: m.HomeFocusRow })),
);
const HomeSeasonBento = lazy(() =>
  import("@/components/nocturia/home/HomeSeasonBento").then((m) => ({
    default: m.HomeSeasonBento,
  })),
);
const HomePopularGrid = lazy(() =>
  import("@/components/nocturia/home/HomePopularGrid").then((m) => ({
    default: m.HomePopularGrid,
  })),
);
const HomeCoverflowStage = lazy(() =>
  import("@/components/nocturia/home/HomeCoverflowStage").then((m) => ({
    default: m.HomeCoverflowStage,
  })),
);
const HomeAiShowcase = lazy(() =>
  import("@/components/nocturia/home/HomeAiShowcase").then((m) => ({ default: m.HomeAiShowcase })),
);
const HomeGlassUniverse = lazy(() =>
  import("@/components/nocturia/home/HomeGlassUniverse").then((m) => ({
    default: m.HomeGlassUniverse,
  })),
);
const HomeSiteSpaces = lazy(() =>
  import("@/components/nocturia/home/HomeSiteSpaces").then((m) => ({ default: m.HomeSiteSpaces })),
);

export const Route = createFileRoute("/")({
  loader: async () => {
    const initialHomeData = typeof window === "undefined" ? await fetchSsrHomeData() : null;
    return { initialHomeData };
  },
  head: () =>
    buildPublicPageHead({
      title: "Nocturia — Streaming d'animés VOSTFR & VF",
      description:
        "Regarde les tendances animées de la semaine, la saison en cours et les meilleurs animés en VOSTFR et VF sur Nocturia.",
      path: "/",
      image: buildCanonicalUrl("/pwa-512x512.png", getCanonicalSiteUrl()),
      jsonLd: [buildHomeWebSiteJsonLd()],
    }),
  component: Index,
});

function Index() {
  const { initialHomeData } = Route.useLoaderData();
  const { siteConfig } = useSiteConfig();
  const queryOpts = homeQuery(siteConfig.catalogPrimarySource);
  const { data, isLoading, isError, error } = useQuery({
    ...queryOpts,
    ...(siteConfig.catalogPrimarySource === "anilist" && initialHomeData
      ? { initialData: initialHomeData }
      : {}),
  });
  const { preferences } = useThemePreferences();
  const { user } = useAuth();
  const { watchList, watchHistory, isCloudReady, removeFromHistory } = useProfile();
  const extras = useNocturiaExtras();
  const { isTVMode } = useTV();
  const isDesktop = useIsDesktopViewport();

  const trending = useMemo(() => data?.trending.media ?? [], [data?.trending.media]);
  const season = useMemo(() => data?.season.media ?? [], [data?.season.media]);
  const popular = useMemo(() => data?.popular.media ?? [], [data?.popular.media]);
  const top = useMemo(() => data?.top.media ?? [], [data?.top.media]);
  const featured = trending[0];

  const slices = useMemo(
    () => selectShowcaseSlices({ trending, season, popular, top }),
    [trending, season, popular, top],
  );

  if (isTVMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <TVHomeView
          trending={trending}
          season={season}
          popular={popular}
          top={top}
          history={watchHistory}
          isLoading={isLoading}
        />
      </Suspense>
    );
  }

  const isAuthenticated = Boolean(user);
  const hasResumeData = isAuthenticated && isCloudReady && watchHistory.length > 0;
  const hasForYouData =
    isAuthenticated && isCloudReady && (watchList.length > 0 || watchHistory.length > 0);
  const isVitrineInterface = preferences.homeInterface === "vitrine";

  const visibleBlocks = preferences.homeBlocks.filter((block) => {
    if (!block.visible) return false;
    if (block.id === "resume") return hasResumeData;
    if (block.id === "forYou") return hasForYouData;
    if (block.id === "trending" && !siteConfig.catalogEnableTrending) return false;
    if (block.id === "season" && !siteConfig.catalogEnableSeasonal) return false;
    return true;
  });

  const renderResumeRow = () => {
    if (!hasResumeData) return null;
    return (
      <Row index="01" title="Reprendre la lecture" to="/ma-liste" loading={isLoading}>
        {watchHistory.map((item) => {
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
            <div key={item.animeId} className="group relative">
              <AnimeCard
                media={historyMedia}
                resumeSeason={item.season}
                resumeEpisode={item.episode}
                progress={{
                  label: `S${item.season} · Ép. ${item.episode}`,
                  sub: `${item.episode} / ${total}`,
                  pct,
                }}
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  removeFromHistory(item.animeId);
                }}
                aria-label={`Retirer ${item.title} de l'historique`}
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/70 text-foreground backdrop-blur-md transition hover:bg-black/90 active:scale-95"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </Row>
    );
  };

  const renderClassicDesktopBlock = (id: HomeBlockId) => {
    switch (id) {
      case "featured":
        return <Hero media={featured} featuredList={slices.heroReel} />;
      case "resume":
        return renderResumeRow();
      case "forYou":
        return (
          <Suspense fallback={null}>
            <ForYouRow />
          </Suspense>
        );
      case "trending":
        return (
          <Row
            index="02"
            title="Tendances de la semaine"
            subtitle="Les animés les plus regardés en ce moment"
            to="/catalogue"
            loading={isLoading}
          >
            {trending.map((item) => (
              <AnimeCard key={item.id} media={item} />
            ))}
          </Row>
        );
      case "season":
        return (
          <div className="space-y-10">
            {season.length > 0 ? <DesktopEditorialSpotlight items={season} /> : null}
            <Row
              index="03"
              title="Saison en cours"
              subtitle="Les sorties diffusées cette saison"
              to="/saison"
              loading={isLoading}
            >
              {season.map((item) => (
                <AnimeCard key={item.id} media={item} />
              ))}
            </Row>
          </div>
        );
      case "popular":
        return (
          <Row
            index="04"
            title="Les plus suivis"
            subtitle="Les incontournables de la communauté"
            to="/populaires"
            loading={isLoading}
          >
            {popular.map((item) => (
              <AnimeCard key={item.id} media={item} />
            ))}
          </Row>
        );
      case "top":
        return (
          <Row
            index="05"
            title="Notes de référence"
            subtitle="Les mieux notés du catalogue"
            to="/populaires"
            loading={isLoading}
          >
            {top.map((item, idx) => (
              <AnimeCard key={item.id} media={item} rank={idx + 1} />
            ))}
          </Row>
        );
    }
  };

  const renderVitrineDesktopBlock = (id: HomeBlockId) => {
    switch (id) {
      case "featured":
        return <Hero media={featured} featuredList={slices.heroReel} />;
      case "resume":
        return renderResumeRow();
      case "forYou":
        return (
          <Suspense fallback={null}>
            <ForYouRow />
          </Suspense>
        );
      case "trending":
        return (
          <HomeFocusRow
            title="Tendances de la semaine"
            subtitle="Survole une affiche pour la mettre au point"
            items={slices.trendingFocus}
            loading={isLoading}
            to="/catalogue"
          />
        );
      case "season":
        return (
          <HomeSeasonBento
            deckItems={slices.deckItems}
            holoFeature={slices.holoFeature}
            trending={trending}
            season={season}
            top={top}
          />
        );
      case "popular":
        return (
          <HomePopularGrid
            title="Les plus suivis"
            items={slices.popularShowcase}
            loading={isLoading}
          />
        );
      case "top":
        return <HomeCoverflowStage title="Notes de référence" items={slices.coverflowItems} />;
    }
  };

  return (
    <>
      {isDesktop === false ? (
        <div className="lg:hidden">
          <Suspense fallback={<div className="min-h-screen bg-background" />}>
            <MobileHome
              trending={trending}
              season={season}
              popular={popular}
              top={top}
              history={watchHistory}
              isLoading={isLoading}
              isCloudReady={isCloudReady}
              isAuthenticated={isAuthenticated}
              onRemoveHistory={removeFromHistory}
            />
          </Suspense>
        </div>
      ) : isDesktop === null ? (
        <div className="min-h-screen bg-background lg:hidden" />
      ) : null}

      {isDesktop !== false ? (
        <div className="hidden lg:block" data-home-interface={preferences.homeInterface}>
          <Suspense fallback={null}>
            {visibleBlocks.map((block, index) => {
              const previousBlock = index > 0 ? visibleBlocks[index - 1] : undefined;
              const overlapsHero = block.id !== "featured" && previousBlock?.id === "featured";
              return (
                <div
                  key={block.id}
                  className={cn(
                    "empty:hidden",
                    block.id !== "featured" && (isVitrineInterface ? "mb-9" : "mb-12"),
                    block.id !== "featured" && !overlapsHero && "nx-cv-section",
                    overlapsHero && "relative z-20 -mt-6",
                    index === 0 && block.id !== "featured" && "pt-24",
                  )}
                >
                  {isVitrineInterface
                    ? renderVitrineDesktopBlock(block.id)
                    : renderClassicDesktopBlock(block.id)}
                </div>
              );
            })}

            {isVitrineInterface ? (
              <>
                {slices.seasonFocus.length > 0 ? (
                  <div className="nx-cv-section mb-9">
                    <HomeFocusRow
                      title="Sorties de la saison"
                      subtitle="Les épisodes en cours de diffusion cette semaine"
                      items={slices.seasonFocus}
                      loading={isLoading}
                      to="/saison"
                    />
                  </div>
                ) : null}

                {siteConfig.aiEnabled && top.length > 0 ? (
                  <div className="nx-cv-section mb-9">
                    <HomeAiShowcase recommendations={top.slice(0, 3)} />
                  </div>
                ) : null}

                {season.length > 0 ? (
                  <div className="nx-cv-section mb-9">
                    <HomeGlassUniverse
                      seasonCount={season.length}
                      catalogCount={Math.max(12000, trending.length + popular.length + top.length)}
                      airingSlots={slices.airingSlots}
                      fallbackItems={season}
                    />
                  </div>
                ) : null}

                <div className="nx-cv-section mb-9">
                  <HomeSiteSpaces />
                </div>
              </>
            ) : null}
          </Suspense>
        </div>
      ) : null}

      {preferences.showRecentlyViewed && extras.recentlyViewed.length > 0 ? (
        <section className="nx-cv-section mx-auto mb-8 mt-2 max-w-[1440px] px-4 sm:px-8 lg:px-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-serif text-xl font-medium text-foreground sm:text-2xl">
              <Clock className="h-4 w-4 text-primary" />
              Récemment consultés
            </h2>
            <button
              type="button"
              onClick={clearRecentlyViewed}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-surface px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Trash2 className="h-3 w-3" />
              Effacer
            </button>
          </div>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {extras.recentlyViewed.map((item) => (
              <Link
                key={item.id}
                to="/anime/$id"
                params={{ id: String(item.id) }}
                search={{ season: undefined, episode: undefined }}
                className="group flex w-56 shrink-0 items-center gap-3 rounded-2xl border border-white/[0.08] bg-surface/85 p-2.5 transition-colors hover:border-primary/45 hover:bg-primary/10"
              >
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-xl bg-background">
                  {item.coverImage ? (
                    <img
                      src={item.coverImage}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-xs font-semibold leading-snug text-foreground group-hover:text-primary">
                    {item.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                    {siteConfig.catalogShowAnilistScores && item.score ? (
                      <span className="inline-flex items-center gap-0.5 text-foreground/90">
                        <Star className="h-2.5 w-2.5 fill-primary text-primary" />
                        {(item.score / 10).toFixed(1)}
                      </span>
                    ) : null}
                    {item.year ? <span>{item.year}</span> : null}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {isError ? (
        <div className="relative z-20 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
          <ErrorNote message={error.message} />
        </div>
      ) : null}
    </>
  );
}
