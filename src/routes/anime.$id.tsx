import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  animeQuery,
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  STATUS_LABELS,
  titleOf,
  type MediaDetail,
} from "@/lib/anilist";
import AnimePlayer from "@/components/nocturia/AnimePlayer";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { AnimeCinemaHero } from "@/components/nocturia/AnimeCinemaHero";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { fetchAnimeArtworkFromAniList } from "@/lib/heiwa.server.fn";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { recordRecentlyViewed } from "@/lib/nocturia-extras";
import { emitYumeAnimePageView } from "@/lib/ai-orb-math";
import {
  buildAnimeDetailHead,
  buildNoIndexHead,
  lookupCachedAnimeIdBySlug,
  parseAnimeIdParam,
  rememberAnimeSlug,
  SITE_NAME,
  type AnimeSeoSummary,
} from "@/lib/seo";
import { fetchAnimeSeoSummary, resolveAnimeIdBySlug } from "@/lib/seo-fetch";
import { BlockedContentNotice } from "@/components/nocturia/BlockedContentNotice";
import { BLOCKED_ADULT_ANIME_IDS, isBlockedAdultAnime } from "@/lib/content-safety";
import { useTV } from "@/lib/tv-context";
import { TVAnimeDetailView } from "@/components/tv/views/TVAnimeDetailView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/anime/$id")({
  loader: async ({ params }) => {
    const id = (await resolveAnimeIdBySlug(params.id)) ?? parseAnimeIdParam(params.id);
    if (!id) throw notFound();
    if (BLOCKED_ADULT_ANIME_IDS.has(id)) {
      return { id, seo: null, isBlocked: true };
    }
    const seo = typeof window === "undefined" ? await fetchAnimeSeoSummary(id) : null;
    if (seo?.isBlocked) {
      return { id, seo: null, isBlocked: true };
    }
    return { id, seo, isBlocked: false };
  },
  head: ({ loaderData, params }) => {
    if (loaderData?.isBlocked) {
      return buildNoIndexHead({
        title: `Contenu bloqué — ${SITE_NAME}`,
        description: "Ce contenu n'est pas autorisé sur Nocturia.",
      });
    }
    const id =
      loaderData?.id ?? lookupCachedAnimeIdBySlug(params.id) ?? parseAnimeIdParam(params.id) ?? 0;
    return buildAnimeDetailHead(id, loaderData?.seo ?? null);
  },
  component: AnimePage,
  errorComponent: () => (
    <div className="pt-32">
      <div className="mx-auto max-w-3xl px-5">
        <ErrorNote />
      </div>
    </div>
  ),
  notFoundComponent: NotFoundAnime,
});

function NotFoundAnime() {
  return (
    <div className="mx-auto max-w-xl px-5 pt-40 text-center">
      <h1 className="font-display text-3xl font-bold tracking-[-0.025em]">Animé introuvable</h1>
      <p className="mt-2 text-muted-foreground">
        Cet animé n&apos;existe pas ou n&apos;est plus disponible.
      </p>
      <Link
        to="/catalogue"
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-white px-6 text-sm font-semibold text-black transition-colors hover:bg-white/90"
      >
        Parcourir le catalogue
      </Link>
    </div>
  );
}

const TABS = ["Épisodes", "Personnages", "Recommandations"] as const;
type Tab = (typeof TABS)[number];

function readLocalResumeInfo(
  animeId: number,
  totalEpisodes: number,
): { season: number; episode: number; progressRatio: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`nocturia_progress_${animeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      season?: number;
      episode?: number;
      progressSeconds?: number;
    };
    const season = Number(parsed.season) || 1;
    const episode = Number(parsed.episode) || 0;
    if (episode < 1) return null;
    const seconds = Number(parsed.progressSeconds) || 0;
    // Estimate progress within episode (~24min) or across series
    const ratio =
      seconds > 10
        ? Math.min(0.98, seconds / (24 * 60))
        : totalEpisodes > 0
          ? Math.min(1, episode / totalEpisodes)
          : 0.12;
    return { season, episode, progressRatio: ratio };
  } catch {
    return null;
  }
}

function AnimeSeoInitialView({ seo }: { seo: AnimeSeoSummary }) {
  const primaryTitle =
    seo.title.english || seo.title.romaji || seo.title.native || `Animé #${seo.id}`;
  const year = seo.seasonYear ?? seo.startYear;
  const synopsis = cleanDescription(seo.description);
  const backdrop = seo.bannerImage ?? seo.coverImage ?? "";

  return (
    <article
      className="relative isolate flex min-h-[520px] flex-col justify-end overflow-hidden pb-12 pt-32"
      style={{
        background: "linear-gradient(180deg, #101726 0%, #0d1220 58%, #090c16 100%)",
      }}
    >
      {backdrop ? (
        <div
          className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%)",
            maskImage: "linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%)",
          }}
        >
          <img
            src={backdrop}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0d1322]/95 via-[#0d1322]/70 to-transparent" />
        </div>
      ) : null}

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10">
        <div className="max-w-xl">
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {[
              seo.averageScore ? `★ ${(seo.averageScore / 10).toFixed(1)}` : null,
              seo.status ? (STATUS_LABELS[seo.status] ?? seo.status) : null,
              seo.episodes ? `${seo.episodes} épisodes` : null,
              year,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold leading-[1.05] tracking-[-0.025em] text-foreground lg:text-5xl">
            {primaryTitle}
          </h1>
          {synopsis ? (
            <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-foreground/82 lg:text-[15px]">
              {synopsis}
            </p>
          ) : null}
          <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-y border-white/[0.09] py-3">
            {seo.studio ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Studio
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground">{seo.studio}</dd>
              </div>
            ) : null}
            {year ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Année
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground tabular-nums">{year}</dd>
              </div>
            ) : null}
            {seo.format ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Format
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground">
                  {FORMAT_LABELS[seo.format] ?? seo.format}
                </dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-5 flex flex-wrap gap-3 text-xs text-muted-foreground">
            <Link
              to="/catalogue"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Parcourir le catalogue d&apos;animés
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              to="/ma-liste"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Ma Liste
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function AnimePage() {
  const { id, seo, isBlocked: loaderBlocked } = Route.useLoaderData();
  const { isTVMode } = useTV();
  const { data, isLoading, isError, error } = useQuery({
    ...animeQuery(id),
    enabled: !loaderBlocked,
  });
  if (loaderBlocked) return <BlockedContentNotice variant="page" animeId={id} />;
  if (isLoading) {
    if (seo && !seo.isBlocked && !isTVMode) return <AnimeSeoInitialView seo={seo} />;
    return <div className="h-[72vh] animate-pulse bg-surface" />;
  }
  if (isError)
    return (
      <div className="mx-auto max-w-3xl px-5 pt-32">
        <ErrorNote message={error.message} />
      </div>
    );
  if (!data) return <NotFoundAnime />;
  if (data.isBlocked || isBlockedAdultAnime(data)) {
    return <BlockedContentNotice variant="page" animeId={data.id} />;
  }
  if (isTVMode) return <TVAnimeDetailView key={data.id} media={data} />;
  return <AnimeView key={data.id} media={data} />;
}

function AnimeView({ media }: { media: MediaDetail }) {
  const { preferences } = useThemePreferences();
  const {
    activeProfileId,
    watchList,
    watchHistory,
    isWatchHistoryReady,
    addToWatchList,
    removeFromWatchList,
    updateWatchEntry,
  } = useProfile();

  const [tab, setTab] = useState<Tab>("Épisodes");
  const [shared, setShared] = useState(false);

  const playerSectionRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const scrollToPlayerRef = useRef(false);

  const total = episodeCount(media);
  const title = titleOf(media, preferences.titleFormat);

  const cleanedDescription = useMemo(
    () => cleanDescription(media.description),
    [media.description],
  );

  // Charge le Clearlogo transparent officiel, la bannière HD et le synopsis en français
  const artworkQuery = useQuery({
    queryKey: ["anime-artwork", media.id, media.seriesRoot.id, media.format],
    queryFn: () =>
      fetchAnimeArtworkFromAniList({
        data: {
          anilistId: media.id,
          rootAniListId: media.seriesRoot.id,
          format: media.format,
          synopsis: cleanedDescription || null,
        },
      }),
    staleTime: 30 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (typeof document !== "undefined" && title) {
      document.title = `${title} en VOSTFR & VF — ${SITE_NAME}`;
    }
    rememberAnimeSlug(media.id, title);
    rememberAnimeSlug(media.id, media.title.english);
    rememberAnimeSlug(media.id, media.title.romaji);
    rememberAnimeSlug(media.id, media.title.userPreferred);
  }, [media.id, media.title.english, media.title.romaji, media.title.userPreferred, title]);

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `${title} — Nocturia`, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    } catch {
      // ignore user cancel
    }
  };

  const listEntry = useMemo(
    () => watchList.find((item) => Number(item.animeId) === Number(media.id)),
    [watchList, media.id],
  );
  const historyProgress = useMemo(
    () => watchHistory.find((item) => Number(item.animeId) === Number(media.id)) ?? null,
    [watchHistory, media.id],
  );
  const inList = Boolean(listEntry);
  const fav = Boolean(listEntry?.isFavorite);

  const resumeInfo = useMemo(() => {
    if (historyProgress && historyProgress.episode >= 1) {
      const ratio =
        historyProgress.progressSeconds && historyProgress.progressSeconds > 10
          ? Math.min(0.98, historyProgress.progressSeconds / (24 * 60))
          : total > 0
            ? Math.min(1, historyProgress.episode / total)
            : 0.14;
      return {
        season: historyProgress.season || 1,
        episode: historyProgress.episode,
        progressRatio: ratio,
      };
    }
    return readLocalResumeInfo(media.id, total);
  }, [historyProgress, media.id, total]);

  // Nombre de saisons diffusées (hors entrées non sorties à 0 ép. et parties 2 fusionnées)
  const seasonCount = useMemo(() => {
    const raw = media.seriesRoot.seasons;
    if (!raw || raw.length <= 1) return 1;
    const distinct = raw.filter(
      (s) =>
        (s.episodeCount ?? 0) > 0 && !/\b(?:part|cour)\s*(?:[2-9]|ii|iii)\b/i.test(s.name ?? ""),
    );
    return Math.max(1, distinct.length);
  }, [media.seriesRoot.seasons]);

  // Enregistre automatiquement dans "Récemment consultés" et informe Yume
  useEffect(() => {
    recordRecentlyViewed({
      id: media.id,
      title,
      coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
      score: media.averageScore,
      year: media.seasonYear ?? media.startDate?.year ?? null,
    });
    emitYumeAnimePageView({
      animeId: media.id,
      title,
      averageScore: media.averageScore ?? null,
    });
  }, [
    media.averageScore,
    media.coverImage.extraLarge,
    media.coverImage.large,
    media.id,
    media.seasonYear,
    media.startDate?.year,
    title,
  ]);

  const handleWatchClick = () => {
    if (tab === "Épisodes" && playerSectionRef.current) {
      playerSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    scrollToPlayerRef.current = true;
    setTab("Épisodes");
  };

  useEffect(() => {
    if (tab !== "Épisodes" || !scrollToPlayerRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      playerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      scrollToPlayerRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab]);

  const handleListToggle = async () => {
    if (!activeProfileId) return;
    if (inList) {
      await removeFromWatchList(media.id);
      return;
    }
    await addToWatchList({
      animeId: media.id,
      title,
      coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
      status: "À voir",
      isFavorite: false,
      episode: 1,
      totalEpisodes: total,
      language: preferences.defaultLanguage,
    });
  };

  const handleFavoriteToggle = async () => {
    if (!activeProfileId) return;
    if (!inList) {
      await addToWatchList({
        animeId: media.id,
        title,
        coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
        status: "Favoris",
        isFavorite: true,
        episode: 1,
        totalEpisodes: total,
        language: preferences.defaultLanguage,
      });
      return;
    }
    await updateWatchEntry(media.id, {
      isFavorite: !fav,
      status: !fav ? "Favoris" : "À voir",
    });
  };

  const palette = useMemo(
    () => buildAnimeAtmosphericPalette(media.coverImage.color),
    [media.coverImage.color],
  );
  const isLightTheme = preferences.theme === "kaze";
  const washArtUrl =
    artworkQuery.data?.backdropUrl ??
    media.bannerImage ??
    media.coverImage.extraLarge ??
    media.coverImage.large ??
    null;

  return (
    <div
      data-testid="anime-atmospheric-canvas"
      className={cn(
        "relative isolate min-h-screen overflow-x-clip pb-24",
        isLightTheme && "bg-background",
      )}
      style={!isLightTheme ? { background: palette.pageGradient } : undefined}
    >
      {/* Dégradé atmosphérique continu Hero -> Onglets -> Lecteur -> Pied de page */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
        >
          {washArtUrl ? (
            <div
              className="absolute inset-x-0 top-0 h-[980px] overflow-hidden opacity-[0.17]"
              style={{
                WebkitMaskImage:
                  "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.5) 52%, transparent 100%)",
                maskImage:
                  "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.5) 52%, transparent 100%)",
              }}
            >
              <img
                src={washArtUrl}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                className="h-full w-full scale-110 object-cover blur-[90px] saturate-150"
              />
            </div>
          ) : null}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `radial-gradient(64% 44% at 72% 16%, ${palette.topGlowRgba}, transparent 72%), radial-gradient(62% 48% at 22% 48%, ${palette.midGlowRgba}, transparent 74%), radial-gradient(70% 50% at 62% 84%, ${palette.bottomGlowRgba}, transparent 78%)`,
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="relative z-10">
        <AnimeCinemaHero
          media={media}
          artwork={artworkQuery.data}
          palette={palette}
          seasonCount={seasonCount}
          inList={inList}
          isFavorite={fav}
          shared={shared}
          resumeInfo={resumeInfo}
          onWatchClick={handleWatchClick}
          onListToggle={() => void handleListToggle()}
          onFavoriteToggle={() => void handleFavoriteToggle()}
          onShare={() => void handleShare()}
        />

        {/* ——— ONGLETS & CONTENU (Épisodes, Personnages, Recommandations) ——— */}
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
          <div
            role="tablist"
            ref={tabsRef}
            className="no-scrollbar flex scroll-mt-24 items-center gap-2 overflow-x-auto border-b border-white/[0.1]"
          >
            {TABS.map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t)}
                  className={cn(
                    "relative h-12 shrink-0 whitespace-nowrap px-4 text-sm font-medium transition-colors",
                    active ? "text-foreground" : "text-foreground/60 hover:text-foreground/90",
                  )}
                >
                  {t}
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-primary shadow-[0_0_12px_var(--primary)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {tab === "Épisodes" ? (
            <div id="lecteur" ref={playerSectionRef} className="scroll-mt-24 pt-6">
              <AnimePlayer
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
                targetSeason={media.seriesRoot.targetSeason}
                coverImage={media.coverImage.extraLarge ?? media.coverImage.large ?? null}
                synopsis={artworkQuery.data?.synopsisFr ?? cleanedDescription ?? null}
                totalEpisodes={total}
                historyProgress={historyProgress}
                isWatchHistoryReady={isWatchHistoryReady}
              />
            </div>
          ) : null}

          {tab === "Personnages" ? (
            <div className="grid gap-3 pt-7 sm:grid-cols-2 lg:grid-cols-3">
              {media.characters.edges.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun personnage renseigné.</p>
              ) : null}
              {media.characters.edges.map((c) => {
                const va = c.voiceActors[0];
                return (
                  <div
                    key={c.node.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-xl border border-white/[0.1] bg-white/[0.045] p-3 backdrop-blur-md transition-colors hover:border-white/[0.18] hover:bg-white/[0.07]"
                  >
                    <img
                      src={c.node.image.large ?? ""}
                      alt={c.node.name.full}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-16 w-12 rounded-lg object-cover ring-1 ring-white/10"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {c.node.name.full}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {c.role === "MAIN" ? "Principal" : "Secondaire"}
                      </p>
                      {va ? (
                        <p className="truncate text-xs text-muted-foreground/80">
                          VO · {va.name.full}
                        </p>
                      ) : null}
                    </div>
                    {va?.image.large ? (
                      <img
                        src={va.image.large}
                        alt={va.name.full}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-12 w-12 rounded-lg object-cover ring-1 ring-white/15"
                      />
                    ) : (
                      <span />
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {tab === "Recommandations" ? (
            <div className="anime-grid pt-7">
              {media.recommendations.nodes.filter((n) => n.mediaRecommendation).length === 0 ? (
                <p className="col-span-full text-sm text-muted-foreground">
                  Pas encore de recommandations.
                </p>
              ) : null}
              {media.recommendations.nodes
                .filter((n) => n.mediaRecommendation)
                .map((n, idx) =>
                  n.mediaRecommendation ? (
                    <AnimeCard
                      key={n.mediaRecommendation.id}
                      media={n.mediaRecommendation}
                      staggerIndex={idx}
                      staggerMode="grid"
                    />
                  ) : null,
                )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
