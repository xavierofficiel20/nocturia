import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { browseQuery, currentSeason, SEASON_LABELS, type Media, type Season } from "@/lib/anilist";
import { useTV } from "@/lib/tv-context";
import { TVExpandableRow } from "@/components/tv/TVExpandableRow";
import { cn } from "@/lib/utils";

const SEASONS: Season[] = ["WINTER", "SPRING", "SUMMER", "FALL"];

function chunkMedia(list: Media[], size = 5): Media[][] {
  const out: Media[][] = [];
  for (let i = 0; i < list.length; i += size) {
    out.push(list.slice(i, i + size));
  }
  return out;
}

export function TVSeasonView() {
  const now = currentSeason();
  const [season, setSeason] = useState<Season>(now.season);
  const [year, setYear] = useState<number>(now.year);
  const [page, setPage] = useState<number>(1);
  const { playSound, setContextHints } = useTV();

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Déplier / Ouvrir" },
      { key: "◄ ► ▲ ▼", label: "Naviguer" },
      { key: "Retour", label: "Sidebar" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [setContextHints]);

  const { data, isLoading } = useQuery(browseQuery({ season, year, page, perPage: 25 }));
  const rows = useMemo(() => chunkMedia(data?.media ?? [], 5), [data?.media]);
  const lastPage = data?.pageInfo.lastPage ?? 1;

  return (
    <div className="space-y-8 px-10 pt-8 pb-20">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-primary">
            <CalendarDays className="h-4 w-4" />
            Programmation TV
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-foreground xl:text-5xl">
            {SEASON_LABELS[season]} {year}
          </h1>
        </div>

        {/* Year Switcher */}
        <div data-tv-section="tv-season-year" className="flex items-center gap-2.5">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-season-year-prev"
            aria-label="Année précédente"
            onClick={() => {
              playSound("select");
              setYear((y) => Math.max(1980, y - 1));
              setPage(1);
            }}
            className="tv-focusable grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.12] bg-surface text-foreground"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="min-w-[84px] text-center font-mono text-xl font-semibold tabular-nums text-foreground">
            {year}
          </span>
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-season-year-next"
            aria-label="Année suivante"
            onClick={() => {
              playSound("select");
              setYear((y) => Math.min(now.year + 1, y + 1));
              setPage(1);
            }}
            className="tv-focusable grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.12] bg-surface text-foreground"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Season Tabs */}
      <div data-tv-section="tv-season-tabs" className="flex flex-wrap gap-3">
        {SEASONS.map((s) => {
          const active = season === s;
          return (
            <button
              key={s}
              type="button"
              data-tv-focusable="true"
              data-tv-id={`tv-season-tab-${s}`}
              onClick={() => {
                playSound("select");
                setSeason(s);
                setPage(1);
              }}
              className={cn(
                "tv-focusable h-12 rounded-2xl border px-6 text-sm font-semibold transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-white/[0.1] bg-surface/85 text-muted-foreground hover:text-foreground",
              )}
            >
              {SEASON_LABELS[s]}
            </button>
          );
        })}
      </div>

      {/* Push-Expand Rows */}
      {isLoading ? (
        <TVExpandableRow
          sectionId="season-loading"
          title={`Chargement de ${SEASON_LABELS[season]} ${year}`}
          items={[]}
          loading
        />
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-white/[0.09] bg-surface/80 p-12 text-center text-base text-muted-foreground">
          Aucun animé trouvé pour {SEASON_LABELS[season]} {year}.
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((chunk, idx) => (
            <TVExpandableRow
              key={`season-${season}-${year}-${page}-${idx}`}
              sectionId={`season-row-${idx}`}
              title={
                idx === 0 ? `Sorties ${SEASON_LABELS[season]} ${year}` : `Suite · Rangée ${idx + 1}`
              }
              items={chunk.map((media) => ({ media }))}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {lastPage > 1 ? (
        <div
          data-tv-section="tv-season-pagination"
          className="flex items-center justify-center gap-4 pt-4"
        >
          <button
            type="button"
            disabled={page <= 1}
            data-tv-focusable={page > 1 ? "true" : undefined}
            data-tv-id="tv-season-prev-page"
            onClick={() => {
              playSound("select");
              setPage((p) => Math.max(1, p - 1));
            }}
            className="tv-focusable inline-flex h-12 items-center gap-2 rounded-2xl border border-white/[0.12] bg-surface px-5 text-sm font-semibold text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Précédent
          </button>
          <span className="font-mono text-sm text-muted-foreground tabular-nums">
            Page {page} / {lastPage}
          </span>
          <button
            type="button"
            disabled={page >= lastPage}
            data-tv-focusable={page < lastPage ? "true" : undefined}
            data-tv-id="tv-season-next-page"
            onClick={() => {
              playSound("select");
              setPage((p) => Math.min(lastPage, p + 1));
            }}
            className="tv-focusable inline-flex h-12 items-center gap-2 rounded-2xl border border-white/[0.12] bg-surface px-5 text-sm font-semibold text-foreground disabled:opacity-40"
          >
            Suivant
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

type TVChartTab = "popular" | "score" | "trending" | "movies" | "action" | "romance" | "fantasy";

const TV_CHARTS: {
  id: TVChartTab;
  label: string;
  query: Parameters<typeof browseQuery>[0];
}[] = [
  {
    id: "popular",
    label: "Plus populaires",
    query: { page: 1, perPage: 25, sort: "POPULARITY_DESC" },
  },
  { id: "score", label: "Mieux notés", query: { page: 1, perPage: 25, sort: "SCORE_DESC" } },
  { id: "trending", label: "Tendances", query: { page: 1, perPage: 25, sort: "TRENDING_DESC" } },
  {
    id: "movies",
    label: "Films cultes",
    query: { page: 1, perPage: 25, sort: "SCORE_DESC", format: "MOVIE" },
  },
  {
    id: "action",
    label: "Top Action",
    query: { page: 1, perPage: 25, sort: "SCORE_DESC", genre: "Action" },
  },
  {
    id: "romance",
    label: "Top Romance",
    query: { page: 1, perPage: 25, sort: "SCORE_DESC", genre: "Romance" },
  },
  {
    id: "fantasy",
    label: "Top Fantasy",
    query: { page: 1, perPage: 25, sort: "SCORE_DESC", genre: "Fantasy" },
  },
];

export function TVPopularView() {
  const [chart, setChart] = useState<TVChartTab>("popular");
  const { playSound, setContextHints } = useTV();
  const current = TV_CHARTS.find((c) => c.id === chart) ?? TV_CHARTS[0]!;

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Déplier / Ouvrir" },
      { key: "◄ ► ▲ ▼", label: "Naviguer" },
      { key: "Retour", label: "Sidebar" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [setContextHints]);

  const { data, isLoading } = useQuery(browseQuery(current.query));
  const rows = useMemo(() => chunkMedia(data?.media ?? [], 5), [data?.media]);

  return (
    <div className="space-y-8 px-10 pt-8 pb-20">
      <header>
        <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-primary">
          <Trophy className="h-4 w-4" />
          Palmarès Nocturia TV
        </p>
        <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-foreground xl:text-5xl">
          {current.label}
        </h1>
      </header>

      <div data-tv-section="tv-popular-tabs" className="flex flex-wrap gap-3">
        {TV_CHARTS.map((c) => {
          const active = c.id === chart;
          return (
            <button
              key={c.id}
              type="button"
              data-tv-focusable="true"
              data-tv-id={`tv-popular-tab-${c.id}`}
              onClick={() => {
                playSound("select");
                setChart(c.id);
              }}
              className={cn(
                "tv-focusable h-12 rounded-2xl border px-5 text-sm font-semibold transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-white/[0.1] bg-surface/85 text-muted-foreground hover:text-foreground",
              )}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <TVExpandableRow sectionId="popular-loading" title={current.label} items={[]} loading />
      ) : (
        <div className="space-y-2">
          {rows.map((chunk, idx) => (
            <TVExpandableRow
              key={`${chart}-${idx}`}
              sectionId={`popular-${chart}-${idx}`}
              title={
                idx === 0
                  ? `Top 1 – ${chunk.length}`
                  : `Top ${idx * 5 + 1} – ${idx * 5 + chunk.length}`
              }
              items={chunk.map((media, itemIdx) => ({ media, rank: idx * 5 + itemIdx + 1 }))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
