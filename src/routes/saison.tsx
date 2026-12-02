import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { browseQuery, currentSeason, SEASON_LABELS, type Season } from "@/lib/anilist";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { GlassSelect } from "@/components/nocturia/GlassSelect";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { Pagination } from "@/components/nocturia/Pagination";
import { cn } from "@/lib/utils";

const SEASONS = Object.keys(SEASON_LABELS) as Season[];

interface SaisonSearch {
  season?: Season | undefined;
  year?: number | undefined;
  page?: number | undefined;
}

export const Route = createFileRoute("/saison")({
  validateSearch: (s: Record<string, unknown>): SaisonSearch => {
    const out: SaisonSearch = {};
    if (typeof s["season"] === "string" && SEASONS.includes(s["season"] as Season))
      out.season = s["season"] as Season;
    const year = Number(s["year"]);
    if (Number.isInteger(year) && year > 1900) out.year = year;
    const page = Number(s["page"]);
    if (Number.isInteger(page) && page > 1) out.page = page;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Animés de la saison — Nocturia" },
      {
        name: "description",
        content:
          "Les animés de l'hiver, du printemps, de l'été et de l'automne, saison par saison.",
      },
      { property: "og:title", content: "Animés de la saison — Nocturia" },
      { property: "og:description", content: "Toutes les sorties de la saison." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Saison,
});

function Saison() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const now = currentSeason();
  const season = search.season ?? now.season;
  const year = search.year ?? now.year;
  const page = search.page ?? 1;
  const years = Array.from({ length: 30 }, (_, i) => String(now.year + 1 - i));

  const { data, isLoading, isError, error } = useQuery(
    browseQuery({ season, year, page, perPage: 30 }),
  );

  return (
    <div>
      <PageHeader eyebrow="Calendrier" title={`${SEASON_LABELS[season]} ${year}`}>
        Toutes les séries de la saison, classées par popularité.
      </PageHeader>
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <div className="mb-10 flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Saison"
            className="glass inline-flex gap-1 rounded-full p-1"
          >
            {SEASONS.map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={s === season}
                onClick={() =>
                  navigate({ to: ".", search: (prev) => ({ ...prev, season: s, page: undefined }) })
                }
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-semibold transition",
                  s === season
                    ? "bg-primary text-primary-foreground glow-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {SEASON_LABELS[s]}
              </button>
            ))}
          </div>
          <GlassSelect
            label="Année"
            className="w-40"
            value={String(year)}
            onChange={(v) =>
              navigate({
                to: ".",
                search: (prev) => ({ ...prev, year: Number(v), page: undefined }),
              })
            }
            options={years.map((y) => ({ value: y, label: y }))}
          />
        </div>
        {isError ? (
          <ErrorNote message={error.message} />
        ) : data && data.media.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">
            Aucun animé annoncé pour cette saison pour l'instant.
          </p>
        ) : (
          <AnimeGrid items={data?.media} loading={isLoading} />
        )}
        {data ? (
          <Pagination
            page={page}
            lastPage={data.pageInfo.lastPage}
            onPage={(p) => {
              navigate({ to: ".", search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }) });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
