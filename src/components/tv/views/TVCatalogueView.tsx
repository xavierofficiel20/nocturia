import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  FORMAT_LABELS,
  GENRES,
  SEASON_LABELS,
  SORTS,
  type Media,
  type PageInfo,
  type Season,
} from "@/lib/anilist";
import { useTV } from "@/lib/tv-context";
import { TVExpandableRow } from "@/components/tv/TVExpandableRow";
import { cn } from "@/lib/utils";

const ALPHABET = [
  "Tous",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "Y",
  "Z",
] as const;

const QUICK_CATEGORIES: {
  id: string;
  label: string;
  patch: { genre?: string; format?: string; sort?: string };
}[] = [
  { id: "all", label: "Tout", patch: {} },
  { id: "trending", label: "Tendances", patch: { sort: "TRENDING_DESC" } },
  { id: "top", label: "Mieux notés", patch: { sort: "SCORE_DESC" } },
  { id: "action", label: "Action", patch: { genre: "Action", sort: "POPULARITY_DESC" } },
  { id: "fantasy", label: "Fantasy", patch: { genre: "Fantasy", sort: "SCORE_DESC" } },
  { id: "romance", label: "Romance", patch: { genre: "Romance", sort: "SCORE_DESC" } },
  { id: "scifi", label: "Sci-Fi", patch: { genre: "Sci-Fi", sort: "SCORE_DESC" } },
  { id: "movies", label: "Films", patch: { format: "MOVIE", sort: "SCORE_DESC" } },
];

const LANGUAGES = ["Tous", "VOSTFR", "VF"] as const;
const SEASONS = Object.keys(SEASON_LABELS) as Season[];
const THIS_YEAR = new Date().getFullYear();
const QUICK_YEARS = [THIS_YEAR, THIS_YEAR - 1, THIS_YEAR - 2, THIS_YEAR - 3, 2020, 2015, 2010];

export interface TVCatalogueFilters {
  q?: string | undefined;
  genre?: string | undefined;
  year?: number | undefined;
  season?: Season | undefined;
  format?: string | undefined;
  sort?: string | undefined;
  page: number;
}

interface TVCatalogueViewProps {
  filters: TVCatalogueFilters;
  media: Media[];
  pageInfo?: PageInfo | undefined;
  isLoading: boolean;
  onPatchFilters: (patch: Partial<TVCatalogueFilters>) => void;
  onResetFilters: () => void;
  onChangePage: (page: number) => void;
  onSurprise: () => void;
}

export function TVCatalogueView({
  filters,
  media,
  pageInfo,
  isLoading,
  onPatchFilters,
  onResetFilters,
  onChangePage,
  onSurprise,
}: TVCatalogueViewProps) {
  const { setSearchOpen, setContextHints, pushFocusTrap, popFocusTrap, playSound, settings } =
    useTV();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedLetter, setSelectedLetter] = useState<string>("Tous");
  const [langFilter, setLangFilter] = useState<(typeof LANGUAGES)[number]>("Tous");
  const drawerCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setContextHints([
      { key: "OK", label: "Déplier / Ouvrir" },
      { key: "◄ ► ▲ ▼", label: "Naviguer" },
      { key: "Retour", label: drawerOpen ? "Fermer filtres" : "Sidebar" },
      { key: "M", label: "Menu rapide" },
    ]);
  }, [drawerOpen, setContextHints]);

  useEffect(() => {
    if (!drawerOpen) return;
    pushFocusTrap("tv-catalogue-filters");
    const timer = window.setTimeout(() => {
      drawerCloseRef.current?.focus({ preventScroll: true });
    }, 40);
    const onBack = (e: Event) => {
      e.preventDefault();
      setDrawerOpen(false);
    };
    window.addEventListener("nocturia:tv-back", onBack);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("nocturia:tv-back", onBack);
      popFocusTrap("tv-catalogue-filters");
    };
  }, [drawerOpen, popFocusTrap, pushFocusTrap]);

  // Filter by selected A-Z letter client-side on top of API results for snappy browsing
  const visibleMedia = useMemo(() => {
    if (selectedLetter === "Tous") return media;
    const prefix = selectedLetter.toLowerCase();
    return media.filter((m) => {
      const t = (m.title.english || m.title.romaji || m.title.userPreferred || "")
        .trim()
        .toLowerCase();
      return t.startsWith(prefix);
    });
  }, [media, selectedLetter]);

  // Chunk into rows of 6 items so EVERY result supports horizontal Push-Expand without breaking grid alignment!
  const rows = useMemo(() => {
    const chunks: Media[][] = [];
    const perRow = 6;
    for (let i = 0; i < visibleMedia.length; i += perRow) {
      chunks.push(visibleMedia.slice(i, i + perRow));
    }
    return chunks;
  }, [visibleMedia]);

  const activeFilterCount = [
    filters.genre,
    filters.year,
    filters.season,
    filters.format,
    filters.sort,
    filters.q,
    selectedLetter !== "Tous" ? selectedLetter : null,
    langFilter !== "Tous" ? langFilter : null,
  ].filter(Boolean).length;

  return (
    <div className="space-y-7">
      {/* Header + Top Controls */}
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-xs text-primary">
            Archives Nocturia ·{" "}
            {pageInfo ? `${pageInfo.total.toLocaleString("fr-FR")} œuvres` : "Catalogue"}
          </p>
          <h1 className="mt-1 font-serif text-5xl font-medium tracking-tight text-foreground">
            Catalogue TV
          </h1>
        </div>

        <div data-tv-section="tv-cat-actions" className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-cat-search"
            onClick={() => {
              playSound("select");
              setSearchOpen(true);
            }}
            className="tv-focusable inline-flex h-13 items-center gap-2.5 rounded-2xl border border-white/[0.14] bg-surface px-5 text-sm font-semibold text-foreground"
          >
            <Search className="h-4 w-4 text-primary" />
            <span>{filters.q ? `Recherche : ${filters.q}` : "Rechercher"}</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-cat-filters"
            onClick={() => {
              playSound("select");
              setDrawerOpen(true);
            }}
            className={cn(
              "tv-focusable inline-flex h-13 items-center gap-2.5 rounded-2xl border px-5 text-sm font-semibold",
              activeFilterCount > 0
                ? "border-primary bg-primary text-primary-foreground"
                : "border-white/[0.14] bg-surface text-foreground",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-id="tv-cat-surprise"
            onClick={() => {
              playSound("select");
              onSurprise();
            }}
            disabled={visibleMedia.length === 0}
            className="tv-focusable inline-flex h-13 items-center gap-2.5 rounded-2xl border border-white/[0.14] bg-surface px-5 text-sm font-semibold text-foreground disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4 text-primary" />
            <span>Surprends-moi</span>
          </button>

          {activeFilterCount > 0 ? (
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-id="tv-cat-reset"
              onClick={() => {
                playSound("back");
                setSelectedLetter("Tous");
                setLangFilter("Tous");
                onResetFilters();
              }}
              className="tv-focusable inline-flex h-13 items-center gap-2 rounded-2xl border border-white/[0.12] bg-white/[0.04] px-4 text-sm font-medium text-muted-foreground"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Réinitialiser</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* D-Pad Category Bar */}
      <div
        data-tv-section="tv-cat-moods"
        className="no-scrollbar flex items-center gap-2.5 overflow-x-auto pb-1"
      >
        {QUICK_CATEGORIES.map((cat) => {
          const isActive =
            cat.id === "all"
              ? !filters.genre && !filters.format && !filters.sort
              : (cat.patch.genre ? filters.genre === cat.patch.genre : true) &&
                (cat.patch.format ? filters.format === cat.patch.format : true) &&
                (cat.patch.sort ? filters.sort === cat.patch.sort : true) &&
                (Boolean(cat.patch.genre) || Boolean(cat.patch.format) || Boolean(cat.patch.sort));

          return (
            <button
              key={cat.id}
              type="button"
              data-tv-focusable="true"
              data-tv-id={`tv-cat-mood-${cat.id}`}
              onClick={() => {
                playSound("select");
                setSelectedLetter("Tous");
                if (cat.id === "all") {
                  onPatchFilters({
                    genre: undefined,
                    format: undefined,
                    sort: undefined,
                    year: undefined,
                    season: undefined,
                  });
                } else {
                  onPatchFilters({
                    genre: cat.patch.genre,
                    format: cat.patch.format,
                    sort: cat.patch.sort,
                  });
                }
              }}
              className={cn(
                "tv-focusable h-12 shrink-0 whitespace-nowrap rounded-xl border px-5 text-sm font-semibold transition-colors",
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-white/[0.1] bg-surface text-foreground/85",
              )}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Fast A–Z Letter Jump Bar */}
      <div
        data-tv-section="tv-cat-alpha"
        aria-label="Navigation rapide par lettre"
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {ALPHABET.map((letter) => {
          const active = selectedLetter === letter;
          return (
            <button
              key={letter}
              type="button"
              data-tv-focusable="true"
              data-tv-id={`tv-cat-letter-${letter}`}
              onClick={() => {
                playSound("select");
                setSelectedLetter(letter);
                if (letter !== "Tous" && !filters.q) {
                  // Also allow quick jump without losing current page results
                }
              }}
              className={cn(
                "tv-focusable h-10 shrink-0 rounded-xl border px-3.5 font-mono text-xs font-semibold transition-colors",
                active
                  ? "border-primary bg-primary/25 text-white"
                  : "border-white/[0.08] bg-white/[0.03] text-muted-foreground",
              )}
            >
              {letter}
            </button>
          );
        })}
      </div>

      {/* Results in Push-Expand Rows */}
      {isLoading && visibleMedia.length === 0 ? (
        <TVExpandableRow sectionId="tv-cat-loading" items={[]} loading />
      ) : visibleMedia.length === 0 ? (
        <div className="rounded-3xl border border-white/[0.09] bg-surface p-12 text-center">
          <p className="font-serif text-2xl font-medium text-foreground">
            Aucun animé ne correspond à ces filtres.
          </p>
          <p className="mt-2 text-base text-muted-foreground">
            Essaie de sélectionner « Tous » ou de réinitialiser tes critères.
          </p>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setSelectedLetter("Tous");
              setLangFilter("Tous");
              onResetFilters();
            }}
            className="tv-focusable mt-6 inline-flex h-13 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-bold text-primary-foreground"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Réinitialiser les filtres</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {rows.map((chunk, idx) => (
            <TVExpandableRow
              key={`cat-row-${filters.page}-${idx}`}
              sectionId={`tv-cat-row-${idx}`}
              items={chunk.map((item) => ({ media: item }))}
            />
          ))}
        </div>
      )}

      {/* 10-Foot Pagination */}
      {pageInfo && (pageInfo.currentPage > 1 || pageInfo.hasNextPage) ? (
        <nav
          data-tv-section="tv-cat-pagination"
          aria-label="Pagination du catalogue TV"
          className="flex items-center justify-center gap-4 pt-4"
        >
          <button
            type="button"
            data-tv-focusable="true"
            disabled={filters.page <= 1}
            onClick={() => {
              playSound("select");
              onChangePage(Math.max(1, filters.page - 1));
            }}
            className="tv-focusable inline-flex h-13 items-center gap-2 rounded-2xl border border-white/[0.14] bg-surface px-6 text-sm font-semibold text-foreground disabled:opacity-35"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Page précédente</span>
          </button>
          <span className="font-mono text-base font-semibold text-foreground tabular-nums">
            Page {filters.page} / {Math.max(1, pageInfo.lastPage)}
          </span>
          <button
            type="button"
            data-tv-focusable="true"
            disabled={!pageInfo.hasNextPage}
            onClick={() => {
              playSound("select");
              onChangePage(filters.page + 1);
            }}
            className="tv-focusable inline-flex h-13 items-center gap-2 rounded-2xl border border-white/[0.14] bg-surface px-6 text-sm font-semibold text-foreground disabled:opacity-35"
          >
            <span>Page suivante</span>
            <ChevronRight className="h-5 w-5" />
          </button>
        </nav>
      ) : null}

      {/* D-Pad Filter Side Drawer (Focus Trapped) */}
      {drawerOpen ? (
        <div
          data-tv-trap="tv-catalogue-filters"
          role="dialog"
          aria-modal="true"
          aria-label="Filtres du catalogue TV"
          className="fixed inset-0 z-[80] flex justify-end bg-black/75"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div
            className={cn(
              "flex h-full w-full max-w-xl flex-col justify-between overflow-y-auto border-l border-white/[0.12] p-8 shadow-2xl",
              settings.performanceMode ? "bg-[#0e0e15]" : "bg-[#0d0d14]/96 backdrop-blur-2xl",
            )}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-white/[0.09] pb-4">
                <div>
                  <p className="font-mono text-xs text-primary">Affiner le catalogue</p>
                  <h2 className="mt-1 font-serif text-3xl font-medium text-foreground">Filtres</h2>
                </div>
                <button
                  ref={drawerCloseRef}
                  type="button"
                  data-tv-focusable="true"
                  data-tv-autofocus="true"
                  onClick={() => {
                    playSound("back");
                    setDrawerOpen(false);
                  }}
                  aria-label="Fermer les filtres"
                  className="tv-focusable grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.14] bg-white/[0.06] text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Langue */}
              <div>
                <p className="mb-2.5 font-mono text-xs text-muted-foreground">Langue préférée</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        playSound("select");
                        setLangFilter(l);
                      }}
                      className={cn(
                        "tv-focusable h-11 rounded-xl border text-sm font-semibold",
                        langFilter === l
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/60 text-foreground",
                      )}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tri */}
              <div>
                <p className="mb-2.5 font-mono text-xs text-muted-foreground">Trier par</p>
                <div className="flex flex-wrap gap-2">
                  {SORTS.map((s) => {
                    const active = (filters.sort ?? "POPULARITY_DESC") === s.value;
                    return (
                      <button
                        key={s.value}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => {
                          playSound("select");
                          onPatchFilters({ sort: s.value });
                        }}
                        className={cn(
                          "tv-focusable h-11 rounded-xl border px-4 text-sm font-semibold",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/[0.1] bg-background/60 text-foreground",
                        )}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Genres */}
              <div>
                <p className="mb-2.5 font-mono text-xs text-muted-foreground">Genre</p>
                <div className="flex flex-wrap gap-2">
                  {GENRES.map((g) => {
                    const active = filters.genre === g.value;
                    return (
                      <button
                        key={g.value}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => {
                          playSound("select");
                          onPatchFilters({ genre: active ? undefined : g.value });
                        }}
                        className={cn(
                          "tv-focusable h-11 rounded-xl border px-4 text-sm font-semibold",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/[0.1] bg-background/60 text-foreground",
                        )}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Années */}
              <div>
                <p className="mb-2.5 font-mono text-xs text-muted-foreground">Année</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      playSound("select");
                      onPatchFilters({ year: undefined });
                    }}
                    className={cn(
                      "tv-focusable h-11 rounded-xl border px-4 text-sm font-semibold",
                      !filters.year
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-white/[0.1] bg-background/60 text-foreground",
                    )}
                  >
                    Toutes
                  </button>
                  {QUICK_YEARS.map((y) => {
                    const active = filters.year === y;
                    return (
                      <button
                        key={y}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => {
                          playSound("select");
                          onPatchFilters({ year: active ? undefined : y });
                        }}
                        className={cn(
                          "tv-focusable h-11 rounded-xl border px-4 font-mono text-sm font-semibold",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/[0.1] bg-background/60 text-foreground",
                        )}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saisons & Formats */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="mb-2.5 font-mono text-xs text-muted-foreground">Saison</p>
                  <div className="flex flex-wrap gap-2">
                    {SEASONS.map((s) => {
                      const active = filters.season === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => {
                            playSound("select");
                            onPatchFilters({ season: active ? undefined : s });
                          }}
                          className={cn(
                            "tv-focusable h-10 rounded-xl border px-3 text-xs font-semibold",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-white/[0.1] bg-background/60 text-foreground",
                          )}
                        >
                          {SEASON_LABELS[s]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2.5 font-mono text-xs text-muted-foreground">Format</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(FORMAT_LABELS)
                      .slice(0, 4)
                      .map(([val, label]) => {
                        const active = filters.format === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            data-tv-focusable="true"
                            onClick={() => {
                              playSound("select");
                              onPatchFilters({ format: active ? undefined : val });
                            }}
                            className={cn(
                              "tv-focusable h-10 rounded-xl border px-3 text-xs font-semibold",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-white/[0.1] bg-background/60 text-foreground",
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-7 flex gap-3 border-t border-white/[0.09] pt-5">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  playSound("back");
                  setSelectedLetter("Tous");
                  setLangFilter("Tous");
                  onResetFilters();
                }}
                className="tv-focusable h-13 flex-1 rounded-2xl border border-white/[0.14] bg-white/[0.05] text-sm font-semibold text-foreground"
              >
                Tout effacer
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  playSound("select");
                  setDrawerOpen(false);
                }}
                className="tv-focusable h-13 flex-1 rounded-2xl bg-primary text-sm font-bold text-primary-foreground"
              >
                Appliquer ({visibleMedia.length})
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
