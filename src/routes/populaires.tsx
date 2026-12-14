import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookmarkCheck, ChevronRight, EyeOff, Scale, Star, Trophy, Users } from "lucide-react";
import { browseQuery, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { clearCompareAnime, openComparatorModal, toggleCompareAnime } from "@/lib/nocturia-extras";
import {
  computeRankingProgress,
  DECADE_OPTIONS,
  filterCatalogueMedia,
  type DecadeId,
} from "@/lib/nocturia-wave2";
import { buildAnimeSlugParam, buildPublicPageHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { TVPopularView } from "@/components/tv/views/TVSeasonAndPopularViews";
import { cn } from "@/lib/utils";

type ChartTab =
  "popular" | "score" | "trending" | "movies" | "action" | "romance" | "fantasy" | "short";

const CHART_TABS: {
  id: ChartTab;
  label: string;
  subtitle: string;
  query: Parameters<typeof browseQuery>[0];
  maxEpisodes?: number;
}[] = [
  {
    id: "popular",
    label: "Plus populaires",
    subtitle: "Les œuvres les plus suivies et commentées par la communauté.",
    query: { page: 1, perPage: 33, sort: "POPULARITY_DESC" },
  },
  {
    id: "score",
    label: "Mieux notés",
    subtitle: "Les séries et films les plus acclamés de tous les temps.",
    query: { page: 1, perPage: 33, sort: "SCORE_DESC" },
  },
  {
    id: "trending",
    label: "Tendances",
    subtitle: "Les titres qui créent le plus d'engouement cette semaine.",
    query: { page: 1, perPage: 33, sort: "TRENDING_DESC" },
  },
  {
    id: "movies",
    label: "Films cultes",
    subtitle: "Les meilleurs longs-métrages d'animation japonais.",
    query: { page: 1, perPage: 33, sort: "SCORE_DESC", format: "MOVIE" },
  },
  {
    id: "action",
    label: "Top Action",
    subtitle: "Les combats, shōnen et thrillers d'action les mieux notés.",
    query: { page: 1, perPage: 33, sort: "SCORE_DESC", genre: "Action" },
  },
  {
    id: "romance",
    label: "Top Romance",
    subtitle: "Les plus belles histoires d'amour et drames sentimentaux.",
    query: { page: 1, perPage: 33, sort: "SCORE_DESC", genre: "Romance" },
  },
  {
    id: "fantasy",
    label: "Top Fantasy",
    subtitle: "Les univers magiques, épopées et récits d'aventure incontournables.",
    query: { page: 1, perPage: 33, sort: "SCORE_DESC", genre: "Fantasy" },
  },
  {
    id: "short",
    label: "Courts ≤ 13 ép.",
    subtitle: "Les chefs-d'œuvre intenses qui se dévorent en un week-end.",
    query: { page: 1, perPage: 50, sort: "SCORE_DESC", format: "TV" },
    maxEpisodes: 13,
  },
];

export const Route = createFileRoute("/populaires")({
  head: () =>
    buildPublicPageHead({
      title: "Top Animés, Classements & Populaires — Nocturia",
      description:
        "Découvre les meilleurs animés de tous les temps sur Nocturia : plus populaires, mieux notés, tendances, films cultes et tops par genre.",
      path: "/populaires",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Classements", path: "/populaires" },
      ],
    }),
  component: PopulairesRoute,
});

function PopulairesRoute() {
  const { isTVMode } = useTV();
  if (isTVMode) return <TVPopularView />;
  return <Populaires />;
}

function DesktopPodiumCard({
  media,
  rank,
  inWatchList,
}: {
  media: Media;
  rank: number;
  inWatchList: boolean;
}) {
  const { preferences } = useThemePreferences();
  const score = scoreOf(media);
  return (
    <Link
      to="/anime/$id"
      params={{
        id: buildAnimeSlugParam(
          media.id,
          media.title.english || media.title.romaji || media.title.native,
        ),
      }}
      search={{ season: undefined, episode: undefined }}
      className={cn(
        "group relative isolate flex flex-col justify-end overflow-hidden rounded-2xl border border-white/[0.1] bg-surface transition-colors hover:border-white/25",
        rank === 1 ? "row-span-2 min-h-[34rem]" : "min-h-[16.25rem]",
      )}
    >
      <img
        src={media.bannerImage ?? media.coverImage.extraLarge ?? ""}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-background via-background/65 to-transparent" />
      {inWatchList ? (
        <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-black/65 px-3 py-1 text-[11px] font-semibold text-foreground backdrop-blur-md">
          <BookmarkCheck className="h-3.5 w-3.5 text-primary" />
          Suivi
        </span>
      ) : null}
      <div className="flex items-end gap-5 p-6 lg:p-7">
        <img
          src={media.coverImage.large ?? ""}
          alt=""
          referrerPolicy="no-referrer"
          className="hidden h-28 w-20 shrink-0 rounded-lg object-cover shadow-lg ring-1 ring-white/15 xl:block"
        />
        <div className="min-w-0">
          <span className="font-mono text-2xl font-medium text-primary tabular-nums">
            {String(rank).padStart(2, "0")}
          </span>
          <h2
            className={cn(
              "mt-1 font-serif font-medium tracking-tight text-balance text-foreground",
              rank === 1 ? "text-4xl leading-[1.06]" : "text-2xl leading-tight",
            )}
          >
            {titleOf(media, preferences.titleFormat)}
          </h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums">
            {score ? (
              <span className="inline-flex items-center gap-1 text-foreground">
                <Star className="h-3 w-3 fill-primary text-primary" />
                {score}
              </span>
            ) : null}
            {media.popularity ? (
              <>
                {score ? <span aria-hidden="true">/</span> : null}
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {Math.round(media.popularity / 1000)}k
                </span>
              </>
            ) : null}
            {media.genres.length > 0 ? (
              <>
                <span aria-hidden="true">/</span>
                <span>{media.genres.slice(0, 2).map(genreLabel).join(" · ")}</span>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </Link>
  );
}

function Populaires() {
  const { preferences } = useThemePreferences();
  const { watchList } = useProfile();
  const [chartTab, setChartTab] = useState<ChartTab>("popular");
  const [decade, setDecade] = useState<DecadeId>("all");
  const [hideSeen, setHideSeen] = useState(false);

  const currentTab = CHART_TABS.find((t) => t.id === chartTab) ?? CHART_TABS[0]!;
  const { data, isLoading, isError, error } = useQuery(browseQuery(currentTab.query));

  const watchedIds = useMemo(() => new Set(watchList.map((w) => w.animeId)), [watchList]);

  const baseChartMedia = useMemo(() => {
    const raw = data?.media ?? [];
    return filterCatalogueMedia(raw, {
      decade,
      maxEpisodes: currentTab.maxEpisodes ?? 0,
    });
  }, [data?.media, decade, currentTab.maxEpisodes]);

  const stats = useMemo(
    () => computeRankingProgress(baseChartMedia, watchedIds),
    [baseChartMedia, watchedIds],
  );

  const visibleMedia = useMemo(() => {
    if (!hideSeen) return baseChartMedia;
    return baseChartMedia.filter((m) => !watchedIds.has(m.id));
  }, [baseChartMedia, hideSeen, watchedIds]);

  const topThree = visibleMedia.slice(0, 3);
  const [first, second, third] = topThree;

  const handleComparePodium = () => {
    if (!first || !second) return;
    clearCompareAnime();
    for (const item of [first, second]) {
      toggleCompareAnime({
        id: item.id,
        title: titleOf(item, preferences.titleFormat),
        coverImage: item.coverImage.large ?? item.coverImage.extraLarge ?? null,
        score: item.averageScore,
        episodes: item.episodes ?? 0,
        year: item.seasonYear,
        format: item.format,
        popularity: item.popularity,
        studio: item.studios?.nodes[0]?.name ?? null,
        genres: item.genres,
      });
    }
    openComparatorModal();
  };

  return (
    <div>
      <PageHeader eyebrow="Palmarès" title={currentTab.label}>
        {currentTab.subtitle}
      </PageHeader>
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Sélecteur de classement arrondi */}
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Type de classement"
            className="no-scrollbar inline-flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-white/[0.09] bg-surface/90 p-1.5 backdrop-blur-md"
          >
            {CHART_TABS.map((t) => {
              const active = t.id === chartTab;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setChartTab(t.id)}
                  className={cn(
                    "h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-colors sm:h-10 sm:text-sm sm:font-medium",
                    active
                      ? "bg-primary text-primary-foreground shadow-[0_6px_18px_-8px_var(--primary)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filtre par époque + Barre de complétion personnelle */}
        <div className="mb-8 flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-surface/75 p-4 backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {DECADE_OPTIONS.map((opt) => {
                const active = decade === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDecade(opt.id)}
                    className={cn(
                      "h-8 rounded-full px-3 text-xs font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "border border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:border-white/20 hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {stats.total > 0 ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Trophy className="h-3.5 w-3.5 text-primary" />
                  Tu suis{" "}
                  <strong className="font-mono tabular-nums">
                    {stats.watchedCount}/{stats.total}
                  </strong>{" "}
                  œuvres ({stats.completionPct}%)
                </span>
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-500"
                    style={{ width: `${stats.completionPct}%` }}
                  />
                </div>
                {stats.averageScore ? (
                  <span className="font-mono tabular-nums">
                    Moyenne ★ {stats.averageScore.toFixed(1)}
                  </span>
                ) : null}
                {stats.scoreGapTop2 !== null && stats.scoreGapTop2 > 0 ? (
                  <span className="hidden font-mono tabular-nums sm:inline">
                    Écart #1/#2 : +{stats.scoreGapTop2.toFixed(1)}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHideSeen((v) => !v)}
              aria-pressed={hideSeen}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors active:scale-95",
                hideSeen
                  ? "border-primary/45 bg-primary/18 text-foreground"
                  : "border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:border-white/25 hover:text-foreground",
              )}
            >
              <EyeOff className="h-3.5 w-3.5" />
              {hideSeen ? "Déjà suivis masqués" : "Masquer déjà suivis"}
            </button>

            <button
              type="button"
              onClick={handleComparePodium}
              disabled={!first || !second}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/14 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-primary/24 active:scale-95 disabled:opacity-40"
            >
              <Scale className="h-3.5 w-3.5 text-primary" />
              Comparer #1 vs #2
            </button>
          </div>
        </div>

        {isError ? (
          <ErrorNote message={error.message} />
        ) : !isLoading && visibleMedia.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-surface py-16 text-center text-sm text-muted-foreground">
            <p>Aucune œuvre ne correspond à ce filtre d'époque ou de complétion.</p>
            <button
              type="button"
              onClick={() => {
                setDecade("all");
                setHideSeen(false);
              }}
              className="mt-4 inline-flex h-10 items-center rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
            >
              Afficher tout le classement
            </button>
          </div>
        ) : (
          <>
            {/* Podium Desktop asymétrique */}
            {first && second && third ? (
              <CinemaReveal
                key={`${chartTab}-${decade}-${hideSeen}`}
                immediate
                className="mb-14 hidden gap-5 lg:grid lg:grid-cols-12"
              >
                <div className="col-span-7">
                  <DesktopPodiumCard
                    media={first}
                    rank={1}
                    inWatchList={watchedIds.has(first.id)}
                  />
                </div>
                <div className="col-span-5 flex flex-col gap-5">
                  <DesktopPodiumCard
                    media={second}
                    rank={2}
                    inWatchList={watchedIds.has(second.id)}
                  />
                  <DesktopPodiumCard
                    media={third}
                    rank={3}
                    inWatchList={watchedIds.has(third.id)}
                  />
                </div>
              </CinemaReveal>
            ) : isLoading ? (
              <div className="mb-14 hidden h-[34rem] animate-pulse rounded-2xl border border-white/[0.08] bg-surface lg:block" />
            ) : null}

            {/* Podium Mobile dédié : liste tactile cinéma */}
            {topThree.length > 0 ? (
              <CinemaReveal
                key={`mobile-${chartTab}-${decade}`}
                immediate
                className="mb-10 divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.09] bg-surface lg:hidden"
              >
                {topThree.map((item, idx) => (
                  <Link
                    key={item.id}
                    to="/anime/$id"
                    params={{ id: String(item.id) }}
                    search={{ season: undefined, episode: undefined }}
                    className="flex min-h-[92px] items-center gap-4 px-4 py-3 active:bg-white/[0.05]"
                  >
                    <span className="w-7 shrink-0 font-mono text-xl font-medium text-primary tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <img
                      src={item.coverImage.large ?? ""}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-[68px] w-[48px] shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-lg font-medium text-foreground">
                        {titleOf(item, preferences.titleFormat)}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
                        {[
                          scoreOf(item) ? `★ ${scoreOf(item)}` : null,
                          item.popularity ? `${Math.round(item.popularity / 1000)}k membres` : null,
                          genreLabel(item.genres[0]),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                  </Link>
                ))}
              </CinemaReveal>
            ) : null}

            <div className="mb-6 flex items-center justify-between border-t border-white/[0.08] pt-6">
              <h2 className="font-serif text-2xl font-medium tracking-tight text-foreground">
                Suite du classement
              </h2>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {visibleMedia.length} œuvres
              </span>
            </div>
            <AnimeGrid
              items={visibleMedia.length > 3 ? visibleMedia.slice(3) : visibleMedia}
              loading={isLoading}
              rankOffset={visibleMedia.length > 3 ? 3 : 0}
            />
          </>
        )}
      </div>
    </div>
  );
}
