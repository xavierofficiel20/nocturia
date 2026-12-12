import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Search, Shuffle, SlidersHorizontal, Sparkles, X } from "lucide-react";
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
import { CINEMA_EASE, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { cn } from "@/lib/utils";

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

interface MoodPreset {
  id: string;
  label: string;
  patch: Partial<CatalogueSearch>;
  isActive: (s: CatalogueSearch) => boolean;
}

const MOOD_PRESETS: MoodPreset[] = [
  {
    id: "pepites",
    label: "Pépites 8.5+",
    patch: {
      sort: "SCORE_DESC",
      genre: undefined,
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.sort === "SCORE_DESC" && !s.genre && !s.format && !s.year,
  },
  {
    id: "films",
    label: "Films cultes",
    patch: {
      format: "MOVIE",
      sort: "SCORE_DESC",
      genre: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.format === "MOVIE",
  },
  {
    id: "nouveautes",
    label: `Nouveautés ${thisYear}`,
    patch: {
      year: thisYear,
      sort: "TRENDING_DESC",
      genre: undefined,
      format: undefined,
      season: undefined,
    },
    isActive: (s) => s.year === thisYear && !s.genre,
  },
  {
    id: "action",
    label: "Action intense",
    patch: {
      genre: "Action",
      sort: "POPULARITY_DESC",
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.genre === "Action",
  },
  {
    id: "romance",
    label: "Romance",
    patch: {
      genre: "Romance",
      sort: "SCORE_DESC",
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.genre === "Romance",
  },
  {
    id: "scifi",
    label: "Sci-Fi",
    patch: {
      genre: "Sci-Fi",
      sort: "SCORE_DESC",
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.genre === "Sci-Fi",
  },
];

function Catalogue() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [text, setText] = useState(search.q ?? "");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const page = search.page ?? 1;

  const activeFilterCount = [
    search.genre,
    search.year,
    search.season,
    search.format,
    search.sort,
  ].filter(Boolean).length;

  const set = (patch: Partial<CatalogueSearch>) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, ...patch, page: undefined }),
      replace: true,
    });

  const resetFilters = () => {
    setText("");
    navigate({ to: ".", search: {}, replace: true });
  };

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

  const handleSurpriseFromResults = () => {
    const pool = data?.media ?? [];
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    void navigate({
      to: "/anime/$id",
      params: { id: String(pick.id) },
      search: { season: undefined, episode: undefined },
    });
  };

  return (
    <div>
      <PageHeader eyebrow="Archives" title="Catalogue">
        {data
          ? `${data.pageInfo.total.toLocaleString("fr-FR")} œuvres répertoriées — filtrez par genre, époque, saison ou format.`
          : "Explorez l'ensemble du répertoire d'animation."}
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* ——— INTERFACE MOBILE : barre recherche + ambiances + genres tactiles + tiroir filtres ——— */}
        <div className="mb-6 space-y-3 lg:hidden">
          <div className="flex items-center gap-2">
            <label className="flex h-12 flex-1 items-center gap-2.5 rounded-full border border-white/[0.11] bg-[#111116] px-4 focus-within:border-primary">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Rechercher un titre…"
                aria-label="Rechercher un titre"
                className="w-full bg-transparent text-sm text-foreground outline-hidden placeholder:text-muted-foreground"
              />
              {text ? (
                <button
                  type="button"
                  onClick={() => setText("")}
                  aria-label="Effacer la recherche"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-muted-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </label>

            <button
              type="button"
              onClick={handleSurpriseFromResults}
              disabled={!data?.media.length}
              aria-label="Choisir un animé au hasard dans ce filtre"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/[0.11] bg-[#111116] text-primary active:scale-95 disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-expanded={mobileSheetOpen}
              className={cn(
                "flex h-12 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold active:scale-95",
                activeFilterCount > 0
                  ? "bg-primary text-primary-foreground"
                  : "border border-white/[0.11] bg-[#111116] text-foreground",
              )}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
            </button>
          </div>

          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {MOOD_PRESETS.map((preset) => {
              const active = preset.isActive(search);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    set(
                      active
                        ? { genre: undefined, format: undefined, year: undefined, sort: undefined }
                        : preset.patch,
                    )
                  }
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/[0.09] bg-white/[0.04] text-foreground/85",
                  )}
                >
                  <Sparkles className="h-3 w-3 opacity-80" />
                  {preset.label}
                </button>
              );
            })}
            {GENRES.slice(0, 8).map((g) => {
              const active = search.genre === g.value;
              return (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => set({ genre: active ? undefined : g.value })}
                  className={cn(
                    "h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground",
                  )}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tiroir filtres mobile (Bottom Sheet flouté) */}
        <AnimatePresence>
          {mobileSheetOpen ? (
            <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
              <motion.button
                type="button"
                aria-label="Fermer les filtres"
                onClick={() => setMobileSheetOpen(false)}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/75 backdrop-blur-md"
              />
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ duration: 0.3, ease: CINEMA_EASE }}
                className="relative z-10 rounded-t-3xl border-t border-white/[0.1] bg-[#0f0f13]/95 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-2xl"
              >
                <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-serif text-xl font-medium text-foreground">
                    Affiner le catalogue
                  </h2>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.1] text-muted-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3">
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

                <div className="mt-5 flex items-center gap-3">
                  {activeFilterCount > 0 || search.q ? (
                    <button
                      type="button"
                      onClick={() => {
                        resetFilters();
                        setMobileSheetOpen(false);
                      }}
                      className="h-12 flex-1 rounded-full border border-white/[0.12] text-sm font-medium text-muted-foreground"
                    >
                      Réinitialiser
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="nx-gradient-btn h-12 flex-1 rounded-full text-sm font-semibold"
                  >
                    Appliquer
                  </button>
                </div>
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>

        {/* ——— LAYOUT PRINCIPAL : Sidebar éditoriale fixe sur Desktop + Grille affiches ——— */}
        <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-10">
          {/* Rail de filtres éditorial réservé Desktop */}
          <aside className="sticky top-24 hidden space-y-6 border-t border-white/[0.08] pt-6 lg:block">
            <div>
              <p className="mb-2.5 font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                Recherche
              </p>
              <label className="flex h-11 items-center gap-2.5 rounded-full border border-white/[0.11] bg-[#111116] px-4 transition-colors focus-within:border-primary">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Titre, studio, mot-clé…"
                  aria-label="Rechercher un titre"
                  className="w-full bg-transparent text-[13.5px] text-foreground outline-hidden placeholder:text-muted-foreground/75"
                />
                {text ? (
                  <button
                    type="button"
                    onClick={() => setText("")}
                    aria-label="Effacer la recherche"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </label>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                Critères
              </p>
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

            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <p className="font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                  Genres
                </p>
                {search.genre ? (
                  <button
                    type="button"
                    onClick={() => set({ genre: undefined })}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Effacer
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GENRES.map((g) => {
                  const active = search.genre === g.value;
                  return (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => set({ genre: active ? undefined : g.value })}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                      )}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeFilterCount > 0 || search.q ? (
              <button
                type="button"
                onClick={resetFilters}
                className="h-10 w-full rounded-full border border-white/[0.11] text-xs font-semibold text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
              >
                Réinitialiser tous les filtres
              </button>
            ) : null}
          </aside>

          {/* Résultats du catalogue */}
          <CinemaReveal immediate delay={0.08}>
            <div className="mb-6 hidden items-center justify-between gap-4 lg:flex">
              <div className="flex flex-wrap items-center gap-2">
                {MOOD_PRESETS.map((preset) => {
                  const active = preset.isActive(search);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        set(
                          active
                            ? {
                                genre: undefined,
                                format: undefined,
                                year: undefined,
                                sort: undefined,
                              }
                            : preset.patch,
                        )
                      }
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                      )}
                    >
                      <Sparkles className="h-3 w-3 opacity-80" />
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSurpriseFromResults}
                disabled={!data?.media.length}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-primary/40 bg-primary/14 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-primary/24 disabled:opacity-40"
              >
                <Shuffle className="h-3.5 w-3.5 text-primary" />
                Surprise ici
              </button>
            </div>

            {isError ? (
              <ErrorNote message={error.message} />
            ) : data && data.media.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-surface py-16 text-center text-sm text-muted-foreground">
                <p>Aucun animé ne correspond à ces critères.</p>
              </div>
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
                  navigate({
                    to: ".",
                    search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }),
                  });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ) : null}
          </CinemaReveal>
        </div>
      </div>
    </div>
  );
}
