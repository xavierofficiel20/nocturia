import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import {
  browseQuery,
  FORMAT_LABELS,
  GENRES,
  SEASON_LABELS,
  SORTS,
  type Season,
} from "@/lib/anilist";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { GlassSelect } from "@/components/nocturia/GlassSelect";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { Pagination } from "@/components/nocturia/Pagination";

interface CatalogueSearch {
  q?: string | undefined;
  genre?: string | undefined;
  year?: number | undefined;
  season?: Season | undefined;
  format?: string | undefined;
  sort?: string | undefined;
  page?: number | undefined;
}

const SEASONS = Object.keys(SEASON_LABELS) as Season[];

export const Route = createFileRoute("/catalogue")({
  validateSearch: (s: Record<string, unknown>): CatalogueSearch => {
    const out: CatalogueSearch = {};
    if (typeof s["q"] === "string" && s["q"]) out.q = s["q"];
    if (typeof s["genre"] === "string" && s["genre"]) out.genre = s["genre"];
    const year = Number(s["year"]);
    if (Number.isInteger(year) && year > 1900) out.year = year;
    if (typeof s["season"] === "string" && SEASONS.includes(s["season"] as Season))
      out.season = s["season"] as Season;
    if (typeof s["format"] === "string" && s["format"]) out.format = s["format"];
    if (typeof s["sort"] === "string" && s["sort"]) out.sort = s["sort"];
    const page = Number(s["page"]);
    if (Number.isInteger(page) && page > 1) out.page = page;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Catalogue — Nocturia" },
      {
        name: "description",
        content:
          "Explore tout le catalogue d'animés : recherche, genres, années, saisons et formats.",
      },
      { property: "og:title", content: "Catalogue — Nocturia" },
      { property: "og:description", content: "Recherche et filtre des milliers d'animés." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Catalogue,
});

const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: 40 }, (_, i) => String(thisYear + 1 - i));

function Catalogue() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [text, setText] = useState(search.q ?? "");
  const page = search.page ?? 1;

  const set = (patch: Partial<CatalogueSearch>) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, ...patch, page: undefined }),
      replace: true,
    });

  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== text.trim()) set({ q: text.trim() || undefined });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const { data, isLoading, isError, error, isFetching } = useQuery(
    browseQuery({
      page,
      ...(search.q ? { search: search.q } : {}),
      ...(search.genre ? { genre: search.genre } : {}),
      ...(search.year ? { year: search.year } : {}),
      ...(search.season ? { season: search.season } : {}),
      ...(search.format ? { format: search.format } : {}),
      ...(search.sort ? { sort: search.sort } : {}),
    }),
  );

  return (
    <div>
      <PageHeader eyebrow="Explorer" title="Catalogue">
        {data
          ? `${data.pageInfo.total.toLocaleString("fr-FR")} animés à découvrir.`
          : "Des milliers d'animés à découvrir."}
      </PageHeader>
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <div className="glass sticky top-20 z-30 mb-10 grid gap-2 rounded-2xl p-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))]">
          <label className="relative flex h-11 items-center gap-2 rounded-xl border border-line bg-secondary px-3.5 transition focus-within:border-primary focus-within:ring-3 focus-within:ring-ring sm:col-span-2 lg:col-span-1">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Rechercher un titre…"
              aria-label="Rechercher un titre"
              className="w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
            />
          </label>
          <GlassSelect
            label="Genre"
            value={search.genre ?? ""}
            onChange={(v) => set({ genre: v || undefined })}
            options={[{ value: "", label: "Tous" }, ...GENRES]}
          />
          <GlassSelect
            label="Année"
            value={search.year ? String(search.year) : ""}
            onChange={(v) => set({ year: v ? Number(v) : undefined })}
            options={[
              { value: "", label: "Toutes" },
              ...YEARS.map((y) => ({ value: y, label: y })),
            ]}
          />
          <GlassSelect
            label="Saison"
            value={search.season ?? ""}
            onChange={(v) => set({ season: (v || undefined) as Season | undefined })}
            options={[
              { value: "", label: "Toutes" },
              ...SEASONS.map((s) => ({ value: s, label: SEASON_LABELS[s] })),
            ]}
          />
          <GlassSelect
            label="Format"
            value={search.format ?? ""}
            onChange={(v) => set({ format: v || undefined })}
            options={[
              { value: "", label: "Tous" },
              ...Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label })),
            ]}
          />
          <GlassSelect
            label="Tri"
            value={search.sort ?? ""}
            onChange={(v) => set({ sort: v || undefined })}
            options={[
              { value: "", label: search.q ? "Pertinence" : "Popularité" },
              ...SORTS.filter((s) => s.value !== "POPULARITY_DESC" || search.q),
            ]}
          />
        </div>
        {isError ? (
          <ErrorNote message={error.message} />
        ) : data && data.media.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">
            Aucun animé ne correspond à ces filtres.
          </p>
        ) : (
          <div className={isFetching && !isLoading ? "opacity-60 transition" : "transition"}>
            <AnimeGrid items={data?.media} loading={isLoading} />
          </div>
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
