import { Suspense, lazy, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight, Play, Star, Trash2, X } from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  GENRES,
  genreLabel,
  homeQuery,
  scoreOf,
  titleOf,
  type Media,
} from "@/lib/anilist";
import { pickBestEpisodeStill } from "@/lib/anime-artwork";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { fetchAnimeArtworkFromAniList } from "@/lib/heiwa.server.fn";
import { Hero } from "@/components/nocturia/Hero";
import { AnimeCard, CardSkeleton, CinemaLandscapeCard } from "@/components/nocturia/AnimeCard";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { buildCinemaHomeSections } from "@/lib/nocturia-cinema-home";
import { useThemePreferences } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import { clearRecentlyViewed, useNocturiaExtras } from "@/lib/nocturia-extras";
import { useSiteConfig } from "@/lib/site-config";
import {
  buildAnimeSlugParam,
  buildCanonicalUrl,
  buildHomeWebSiteJsonLd,
  buildPublicPageHead,
  getCanonicalSiteUrl,
} from "@/lib/seo";
import { fetchSsrHomeData } from "@/lib/seo-fetch";
import { useDeferredMount } from "@/lib/performance";
import { useTV } from "@/lib/tv-context";
import { cn } from "@/lib/utils";

const TVHomeView = lazy(() =>
  import("@/components/tv/views/TVHomeView").then((m) => ({ default: m.TVHomeView })),
);

const CURATED_GENRES = GENRES.slice(0, 12);

const GLASS_PILL_LINK =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/14 bg-white/[0.06] px-4 text-xs font-medium text-foreground/85 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.13] hover:text-white active:scale-[0.98]";

export const Route = createFileRoute("/")({
  loader: async () => {
    const initialHomeData = typeof window === "undefined" ? await fetchSsrHomeData() : null;
    return { initialHomeData };
  },
  head: () =>
    buildPublicPageHead({
      title: "Nocturia — Streaming d'animés VOSTFR & VF",
      description:
        "Regarde les tendances animées, explore le catalogue complet et suis ta liste personnelle en VOSTFR et VF sur Nocturia.",
      path: "/",
      image: buildCanonicalUrl("/pwa-512x512.png", getCanonicalSiteUrl()),
      jsonLd: [buildHomeWebSiteJsonLd()],
    }),
  component: Index,
});

function CinemaPosterRail({
  title,
  subtitle,
  items,
  loading,
  catalogueLink,
}: {
  title: string;
  subtitle?: string | undefined;
  items: Media[];
  loading?: boolean | undefined;
  catalogueLink?:
    { label: string; sort?: "TRENDING_DESC" | "SCORE_DESC" | "POPULARITY_DESC" } | undefined;
}) {
  const railRef = useRef<HTMLDivElement>(null);

  const scrollRail = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 680, behavior: "smooth" });
  };

  if (!loading && items.length === 0) return null;

  return (
    <section
      aria-label={title}
      className="[content-visibility:auto] [contain-intrinsic-size:1px_420px]"
    >
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-foreground sm:text-2xl">
            {title}
          </h2>
          {subtitle ? <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-2.5">
          {catalogueLink ? (
            <Link
              to="/catalogue"
              search={catalogueLink.sort ? { sort: catalogueLink.sort } : {}}
              className={GLASS_PILL_LINK}
            >
              {catalogueLink.label}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label={`Défiler ${title} vers la gauche`}
              className="grid h-9 w-9 place-items-center rounded-full border border-white/14 bg-white/[0.06] text-foreground/80 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.14] hover:text-white active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label={`Défiler ${title} vers la droite`}
              className="grid h-9 w-9 place-items-center rounded-full border border-white/14 bg-white/[0.06] text-foreground/80 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.14] hover:text-white active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div
          ref={railRef}
          className="no-scrollbar -mx-3 -mt-3 -mb-5 flex gap-4 overflow-x-auto px-3 pb-7 pt-3 sm:-mx-4 sm:gap-5 sm:px-4"
        >
          {items.map((media, idx) => (
            <div key={media.id} className="w-[152px] shrink-0 sm:w-[178px] lg:w-[196px]">
              <AnimeCard media={media} priority={idx < 4} staggerIndex={idx} staggerMode="rail" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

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
  const { watchHistory, isCloudReady, removeFromHistory } = useProfile();
  const extras = useNocturiaExtras();
  const { isTVMode } = useTV();

  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [activeHeroBackdrop, setActiveHeroBackdrop] = useState<string | null>(null);

  const trending = useMemo(() => data?.trending.media ?? [], [data?.trending.media]);
  const season = useMemo(() => data?.season.media ?? [], [data?.season.media]);
  const popular = useMemo(() => data?.popular.media ?? [], [data?.popular.media]);
  const top = useMemo(() => data?.top.media ?? [], [data?.top.media]);

  const sections = useMemo(
    () => buildCinemaHomeSections({ trending, season, popular, top }),
    [trending, season, popular, top],
  );

  const heroSlideCount = sections.heroSlides.length;
  const safeHeroIndex =
    heroSlideCount > 0 ? ((activeHeroIndex % heroSlideCount) + heroSlideCount) % heroSlideCount : 0;
  const activeHero = sections.heroSlides[safeHeroIndex] ?? null;

  const heroPalette = useMemo(
    () => buildAnimeAtmosphericPalette(activeHero?.coverImage.color),
    [activeHero?.coverImage.color],
  );

  const spotlight = sections.spotlight;
  const spotlightPalette = useMemo(
    () => buildAnimeAtmosphericPalette(spotlight?.coverImage.color),
    [spotlight?.coverImage.color],
  );
  const [spotlightLogoRejected, setSpotlightLogoRejected] = useState(false);

  const deferredSpotlightReady = useDeferredMount(1800);

  const spotlightArtworkQuery = useQuery({
    queryKey: [
      "anime-artwork",
      spotlight?.id ?? 0,
      spotlight?.id ?? 0,
      spotlight?.format ?? "TV",
      "full",
    ],
    enabled: Boolean(spotlight?.id) && deferredSpotlightReady,
    queryFn: () =>
      fetchAnimeArtworkFromAniList({
        data: {
          anilistId: spotlight!.id,
          rootAniListId: spotlight!.id,
          format: spotlight!.format,
          synopsis: cleanDescription(spotlight!.description).slice(0, 520) || null,
        },
      }),
    staleTime: 30 * 60_000,
    retry: 0,
  });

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

  const isLightTheme = preferences.theme === "kaze";
  const washArtUrl =
    activeHeroBackdrop ??
    activeHero?.bannerImage ??
    activeHero?.coverImage.extraLarge ??
    activeHero?.coverImage.large ??
    null;

  const spotlightTitle = spotlight ? titleOf(spotlight, preferences.titleFormat) : "";
  const spotlightScore = spotlight ? scoreOf(spotlight) : null;
  const spotlightArtwork = spotlightArtworkQuery.data ?? null;
  const spotlightEpisodeStill = spotlight
    ? pickBestEpisodeStill([
        spotlightArtwork?.episodeStillUrl,
        ...(spotlight.streamingEpisodes ?? []).map((ep) => ep?.thumbnail ?? null),
      ])
    : null;
  const spotlightArt = spotlight
    ? (spotlightEpisodeStill ??
      spotlightArtwork?.backdropUrl ??
      spotlight.bannerImage ??
      spotlight.coverImage.extraLarge ??
      spotlight.coverImage.large ??
      "")
    : "";
  const spotlightSynopsis = spotlight
    ? spotlightArtwork?.synopsisFr?.trim() || cleanDescription(spotlight.description)
    : "";
  const showSpotlightLogo = Boolean(spotlightArtwork?.logoUrl && !spotlightLogoRejected);

  return (
    <div
      data-testid="home-atmospheric-canvas"
      data-hero-id={activeHero?.id ?? ""}
      data-hero-accent={heroPalette.accentHex}
      className={cn(
        "relative isolate min-h-screen overflow-x-clip pb-20",
        isLightTheme && "bg-background",
      )}
      style={!isLightTheme ? { background: heroPalette.pageGradient } : undefined}
    >
      {/* Dégradé atmosphérique dynamique synchronisé avec l'animé actif du Hero */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
        >
          <div
            className="absolute inset-0 transition-[background] duration-700 ease-out"
            style={{ background: heroPalette.pageGradient }}
          >
            {washArtUrl ? (
              <div
                className="absolute inset-x-0 top-0 h-[1080px] overflow-hidden opacity-[0.18]"
                style={{
                  WebkitMaskImage:
                    "linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.48) 54%, transparent 100%)",
                  maskImage:
                    "linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.48) 54%, transparent 100%)",
                }}
              >
                <img
                  src={washArtUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="h-full w-full scale-110 object-cover blur-[96px] saturate-150 transition-opacity duration-700"
                />
              </div>
            ) : null}
            <div
              className="absolute inset-0 transition-[background-image] duration-700 ease-out"
              style={{
                backgroundImage: `radial-gradient(66% 44% at 72% 14%, ${heroPalette.topGlowRgba}, transparent 72%), radial-gradient(64% 48% at 20% 46%, ${heroPalette.midGlowRgba}, transparent 74%), radial-gradient(72% 52% at 64% 82%, ${heroPalette.bottomGlowRgba}, transparent 78%)`,
              }}
            />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="relative z-10">
        {/* 1. Hero Cinéma : captures d'épisodes + bande-annonce auto sans boutons YouTube */}
        <Hero
          items={sections.heroSlides}
          activeIndex={safeHeroIndex}
          palette={heroPalette}
          onActiveIndexChange={setActiveHeroIndex}
          onActiveBackdropChange={setActiveHeroBackdrop}
        />

        <div className="mx-auto max-w-[1440px] space-y-14 px-4 pt-8 sm:px-8 lg:space-y-16 lg:px-10 lg:pt-10">
          {isError ? <ErrorNote message={error.message} /> : null}

          {/* 2. Reprendre la lecture — vignettes larges 16:9 cinéma arrondies */}
          {user && isCloudReady && watchHistory.length > 0 ? (
            <section aria-label="Reprendre la lecture">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-foreground sm:text-2xl">
                    Reprendre la lecture
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Reprends exactement là où tu t&apos;es arrêté
                  </p>
                </div>
                <Link to="/ma-liste" className={GLASS_PILL_LINK}>
                  Ma Liste
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="no-scrollbar -mx-3 -mt-3 -mb-5 flex gap-4 overflow-x-auto px-3 pb-7 pt-3 sm:-mx-4 sm:px-4">
                {watchHistory.slice(0, 8).map((entry) => {
                  const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                  const pct = Math.max(8, Math.min(100, Math.round((entry.episode / total) * 100)));
                  return (
                    <div
                      key={entry.animeId}
                      className="group relative w-[264px] shrink-0 sm:w-[300px]"
                    >
                      <Link
                        to="/anime/$id"
                        params={{ id: buildAnimeSlugParam(entry.animeId, entry.title) }}
                        className="block"
                      >
                        <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] shadow-[0_16px_38px_-20px_rgba(0,0,0,0.85)] transition-all duration-300 group-hover:-translate-y-1 group-hover:border-white/22">
                          {entry.coverImage ? (
                            <img
                              src={entry.coverImage}
                              alt={entry.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : null}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                          <span className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[#f5f0e6] text-[#111318] opacity-0 shadow-lg transition-all duration-200 group-hover:opacity-100">
                            <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                          </span>
                          <div className="absolute inset-x-0 bottom-0 p-3.5">
                            <p className="truncate text-sm font-semibold text-white">
                              {entry.title}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-white/75 tabular-nums">
                              S{entry.season} · Épisode {entry.episode} / {total}
                            </p>
                            <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/20">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void removeFromHistory(entry.animeId)}
                        aria-label={`Retirer ${entry.title} de l'historique`}
                        title="Retirer"
                        className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full border border-white/18 bg-black/65 text-white/85 opacity-0 backdrop-blur-md transition-all hover:border-rose-400/50 hover:bg-rose-600 hover:text-white group-hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* 3. À la une cette semaine (zéro doublon avec le Hero et zéro Saison 2/3) */}
          <CinemaPosterRail
            title="À la une cette semaine"
            subtitle="Les sorties et séries les plus regardées du moment"
            items={sections.trendingRow}
            loading={isLoading}
            catalogueLink={{ label: "Voir tout", sort: "TRENDING_DESC" }}
          />

          {/* 4. Coup de projecteur cinéma arrondi avec halo atmosphérique dédié */}
          {spotlight && !isLoading ? (
            <section aria-label="Coup de projecteur">
              <div
                className="relative isolate overflow-hidden rounded-[28px] border border-white/14 shadow-[0_28px_72px_-30px_rgba(0,0,0,0.85)]"
                style={{ backgroundColor: spotlightPalette.heroScrimColor }}
              >
                {spotlightArt ? (
                  <img
                    src={spotlightArt}
                    alt=""
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="absolute inset-0 -z-20 h-full w-full object-cover object-center opacity-80"
                  />
                ) : null}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -z-10"
                  style={{
                    background: `linear-gradient(95deg, ${spotlightPalette.heroScrimColor}f5 0%, ${spotlightPalette.heroScrimColor}de 42%, ${spotlightPalette.heroScrimColor}66 74%, ${spotlightPalette.heroScrimColor}1a 100%)`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -z-10"
                  style={{
                    background: `radial-gradient(60% 70% at 82% 24%, ${spotlightPalette.topGlowRgba}, transparent 75%)`,
                  }}
                />

                <div className="flex flex-col justify-between gap-6 p-6 sm:p-10 lg:flex-row lg:items-end lg:p-12">
                  <div className="max-w-xl">
                    <span className="inline-flex items-center rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-white/90 uppercase backdrop-blur-md">
                      Coup de projecteur
                    </span>
                    {showSpotlightLogo && spotlightArtwork?.logoUrl ? (
                      <div className="mt-3">
                        <h2 className="sr-only">{spotlightTitle}</h2>
                        <img
                          src={spotlightArtwork.logoUrl}
                          alt={spotlightTitle}
                          referrerPolicy="no-referrer"
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            if (
                              img.naturalWidth > 0 &&
                              img.naturalHeight > 0 &&
                              img.naturalWidth / img.naturalHeight < 1.15
                            ) {
                              setSpotlightLogoRejected(true);
                            }
                          }}
                          onError={() => setSpotlightLogoRejected(true)}
                          className="max-h-16 w-auto max-w-[260px] select-none object-contain object-left drop-shadow-[0_8px_24px_rgba(0,0,0,0.65)] sm:max-h-20 sm:max-w-[340px]"
                        />
                      </div>
                    ) : (
                      <h2 className="mt-3 font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-white sm:text-4xl">
                        {spotlightTitle}
                      </h2>
                    )}
                    <p className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-white/80 tabular-nums">
                      {spotlightScore ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-white">
                          <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                          {spotlightScore}
                        </span>
                      ) : null}
                      {spotlight.seasonYear ? (
                        <>
                          {spotlightScore ? <span aria-hidden="true">·</span> : null}
                          <span>{spotlight.seasonYear}</span>
                        </>
                      ) : null}
                      {episodeCount(spotlight) > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{episodeCount(spotlight)} ép.</span>
                        </>
                      ) : null}
                      {spotlight.genres.slice(0, 2).map((g) => (
                        <span key={g} className="inline-flex items-center gap-2">
                          <span aria-hidden="true">·</span>
                          <span>{genreLabel(g)}</span>
                        </span>
                      ))}
                    </p>
                    {spotlightSynopsis ? (
                      <p className="mt-3.5 line-clamp-3 text-sm leading-relaxed text-white/82">
                        {spotlightSynopsis}
                      </p>
                    ) : null}
                  </div>

                  <div className="shrink-0">
                    <Link
                      to="/anime/$id"
                      params={{ id: buildAnimeSlugParam(spotlight.id, spotlightTitle) }}
                      className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] transition-all hover:bg-white active:scale-[0.98]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Regarder maintenant
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* 5. En diffusion */}
          <CinemaPosterRail
            title="En diffusion cette saison"
            subtitle="Nouveaux épisodes chaque semaine"
            items={sections.airingRow}
            loading={isLoading}
            catalogueLink={{ label: "Catalogue" }}
          />

          {/* 6. Films d'animation en format 16:9 cinéma */}
          {sections.moviesRow.length > 0 ? (
            <section
              aria-label="Films d'animation"
              className="[content-visibility:auto] [contain-intrinsic-size:1px_360px]"
            >
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-foreground sm:text-2xl">
                    Films d&apos;animation
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Longs-métrages incontournables sur grand écran
                  </p>
                </div>
                <Link to="/catalogue" search={{ format: "MOVIE" }} className={GLASS_PILL_LINK}>
                  Tous les films
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {sections.moviesRow.slice(0, 4).map((movie, idx) => (
                  <CinemaLandscapeCard key={movie.id} media={movie} staggerIndex={idx} />
                ))}
              </div>
            </section>
          ) : null}

          {/* 7. Grands classiques */}
          <CinemaPosterRail
            title="Incontournables & mieux notés"
            subtitle="Les œuvres plébiscitées par la communauté"
            items={sections.classicsRow}
            loading={isLoading}
            catalogueLink={{ label: "Mieux notés", sort: "SCORE_DESC" }}
          />

          {/* 8. Explorer par genre — pilules verre dépoli arrondies */}
          <section
            aria-label="Explorer par genre"
            className="border-t border-white/[0.08] pt-8 [content-visibility:auto] [contain-intrinsic-size:1px_180px]"
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-base font-semibold tracking-[-0.01em] text-foreground">
                Explorer par genre
              </h2>
              <Link to="/catalogue" className={GLASS_PILL_LINK}>
                Tout le catalogue
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {CURATED_GENRES.map((genre) => (
                <Link
                  key={genre.value}
                  to="/catalogue"
                  search={{ genre: genre.value }}
                  className="inline-flex h-9 items-center rounded-full border border-white/12 bg-white/[0.05] px-4 text-xs font-medium text-foreground/85 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.13] hover:text-white active:scale-[0.98]"
                >
                  {genre.label}
                </Link>
              ))}
            </div>
          </section>

          {/* 9. Récemment consultés */}
          {extras.recentlyViewed.length > 0 ? (
            <section aria-label="Récemment consultés" className="border-t border-white/[0.08] pt-8">
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2 className="font-display text-base font-semibold tracking-[-0.01em] text-foreground">
                  Récemment consultés
                </h2>
                <button type="button" onClick={clearRecentlyViewed} className={GLASS_PILL_LINK}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Effacer
                </button>
              </div>
              <div className="no-scrollbar -mx-3 -mt-2 -mb-4 flex gap-3 overflow-x-auto px-3 pb-5 pt-2 sm:-mx-4 sm:px-4">
                {extras.recentlyViewed.slice(0, 10).map((item) => (
                  <Link
                    key={item.id}
                    to="/anime/$id"
                    params={{ id: buildAnimeSlugParam(item.id, item.title) }}
                    className="group flex w-56 shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-2 backdrop-blur-md transition-all hover:border-white/24 hover:bg-white/[0.09]"
                  >
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="h-14 w-10 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="h-14 w-10 shrink-0 rounded-xl bg-surface" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground/95 transition-colors group-hover:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                        {[item.score ? `★ ${(item.score / 10).toFixed(1)}` : null, item.year]
                          .filter(Boolean)
                          .join(" · ") || "Consulter"}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
