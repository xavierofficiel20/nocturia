import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Star, Users } from "lucide-react";
import { browseQuery, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { useThemePreferences } from "@/lib/theme";
import { cn } from "@/lib/utils";

type ChartTab = "popular" | "score" | "trending" | "movies";

const CHART_TABS: {
  id: ChartTab;
  label: string;
  subtitle: string;
  query: Parameters<typeof browseQuery>[0];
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
];

export const Route = createFileRoute("/populaires")({
  head: () => ({
    meta: [
      { title: "Classements & Populaires — Nocturia" },
      {
        name: "description",
        content:
          "Les classements Nocturia : plus populaires, mieux notés, tendances et films cultes.",
      },
      { property: "og:title", content: "Classements & Populaires — Nocturia" },
      { property: "og:description", content: "Le top des animés les plus suivis et mieux notés." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Populaires,
});

function DesktopPodiumCard({ media, rank }: { media: Media; rank: number }) {
  const { preferences } = useThemePreferences();
  const score = scoreOf(media);
  return (
    <Link
      to="/anime/$id"
      params={{ id: String(media.id) }}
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
  const [chartTab, setChartTab] = useState<ChartTab>("popular");
  const currentTab = CHART_TABS.find((t) => t.id === chartTab) ?? CHART_TABS[0]!;

  const { data, isLoading, isError, error } = useQuery(browseQuery(currentTab.query));
  const topThree = (data?.media ?? []).slice(0, 3);
  const [first, second, third] = topThree;

  return (
    <div>
      <PageHeader eyebrow="Palmarès" title={currentTab.label}>
        {currentTab.subtitle}
      </PageHeader>
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Sélecteur de classement arrondi */}
        <div
          role="tablist"
          aria-label="Type de classement"
          className="no-scrollbar mb-9 inline-flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-white/[0.09] bg-surface/90 p-1.5 backdrop-blur-md"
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
                  "h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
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

        {isError ? (
          <ErrorNote message={error.message} />
        ) : (
          <>
            {/* Podium Desktop asymétrique */}
            {first && second && third ? (
              <CinemaReveal
                key={chartTab}
                immediate
                className="mb-14 hidden gap-5 lg:grid lg:grid-cols-12"
              >
                <div className="col-span-7">
                  <DesktopPodiumCard media={first} rank={1} />
                </div>
                <div className="col-span-5 flex flex-col gap-5">
                  <DesktopPodiumCard media={second} rank={2} />
                  <DesktopPodiumCard media={third} rank={3} />
                </div>
              </CinemaReveal>
            ) : isLoading ? (
              <div className="mb-14 hidden h-[34rem] animate-pulse rounded-2xl border border-white/[0.08] bg-surface lg:block" />
            ) : null}

            {/* Podium Mobile dédié : liste tactile cinéma */}
            {topThree.length > 0 ? (
              <CinemaReveal
                key={`mobile-${chartTab}`}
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

            <div className="mb-6 border-t border-white/[0.08] pt-6">
              <h2 className="font-serif text-2xl font-medium tracking-tight text-foreground">
                Suite du classement
              </h2>
            </div>
            <AnimeGrid items={data?.media.slice(3)} loading={isLoading} rankOffset={3} />
          </>
        )}
      </div>
    </div>
  );
}
