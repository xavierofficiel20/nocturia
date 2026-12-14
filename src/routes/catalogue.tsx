import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  Copy,
  EyeOff,
  LayoutGrid,
  List,
  Plus,
  Scale,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { buildAniListServerFilterVars } from "@/lib/nocturia-pro";
import {
  browseQuery,
  FORMAT_LABELS,
  GENRES,
  genreLabel,
  scoreOf,
  SEASON_LABELS,
  SORTS,
  titleOf,
  type Media,
  type Season,
} from "@/lib/anilist";
import { stripHtmlToPlainText } from "@/lib/nocturia-tools";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { GlassSelect } from "@/components/nocturia/GlassSelect";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { Pagination } from "@/components/nocturia/Pagination";
import { CINEMA_EASE, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { useProfile } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { openComparatorModal, toggleCompareAnime, useNocturiaExtras } from "@/lib/nocturia-extras";
import {
  addSavedPreset,
  DECADE_OPTIONS,
  filterCatalogueMedia,
  formatCatalogueExportList,
  normalizeSavedPresets,
  removeSavedPreset,
  type DecadeId,
  type SavedCataloguePreset,
} from "@/lib/nocturia-wave2";
import { buildPublicPageHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { TVCatalogueView } from "@/components/tv/views/TVCatalogueView";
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
const PRESETS_STORAGE_KEY = "nocturia:catalogue-presets.v1";
const MIN_SCORE_OPTIONS = [
  { value: 0, label: "Toutes notes" },
  { value: 7, label: "7.0+" },
  { value: 8, label: "8.0+" },
  { value: 8.5, label: "8.5+" },
] as const;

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
  head: () =>
    buildPublicPageHead({
      title: "Catalogue d'animés VOSTFR & VF — Nocturia",
      description:
        "Explore tout le catalogue d'animés sur Nocturia : recherche par titre, genres, années, saisons, formats et notes.",
      path: "/catalogue",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Catalogue", path: "/catalogue" },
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
  {
    id: "mystery",
    label: "Mystère",
    patch: {
      genre: "Mystery",
      sort: "SCORE_DESC",
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.genre === "Mystery",
  },
  {
    id: "sol",
    label: "Slice of Life",
    patch: {
      genre: "Slice of Life",
      sort: "SCORE_DESC",
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.genre === "Slice of Life",
  },
];

function CatalogueDetailedList({
  items,
  watchedIds,
  compareIds,
  onQuickAdd,
  onToggleCompare,
}: {
  items: readonly Media[];
  watchedIds: ReadonlySet<number>;
  compareIds: ReadonlySet<number>;
  onQuickAdd: (media: Media) => void;
  onToggleCompare: (media: Media) => void;
}) {
  const { preferences } = useThemePreferences();

  return (
    <div className="space-y-3">
      {items.map((media) => {
        const title = titleOf(media, preferences.titleFormat);
        const score = scoreOf(media);
        const inList = watchedIds.has(media.id);
        const inCompare = compareIds.has(media.id);
        const synopsis = preferences.spoilerFree
          ? "Mode anti-spoiler actif — ouvre la fiche pour lire le synopsis."
          : stripHtmlToPlainText(media.description ?? "").slice(0, 220);
        const studio = media.studios?.nodes[0]?.name ?? null;

        return (
          <article
            key={media.id}
            className="group flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-surface/80 p-3.5 transition-colors hover:border-white/[0.18] sm:flex-row sm:items-center sm:p-4"
          >
            <Link
              to="/anime/$id"
              params={{ id: String(media.id) }}
              search={{ season: undefined, episode: undefined }}
              className="flex shrink-0 items-center gap-3.5 sm:block"
            >
              <img
                src={media.coverImage.large ?? media.coverImage.extraLarge ?? ""}
                alt={title}
                referrerPolicy="no-referrer"
                className={cn(
                  "h-28 w-20 shrink-0 rounded-xl object-cover ring-1 ring-white/10 transition-transform duration-300 group-hover:scale-[1.03]",
                  preferences.privacyMode && "blur-md",
                )}
              />
              <div className="min-w-0 sm:hidden">
                <h3 className="line-clamp-2 font-serif text-lg font-medium text-foreground">
                  {title}
                </h3>
                <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
                  {[
                    score ? `★ ${score}` : null,
                    media.seasonYear,
                    media.episodes ? `${media.episodes} ép.` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </Link>

            <div className="min-w-0 flex-1">
              <div className="hidden items-start justify-between gap-3 sm:flex">
                <Link
                  to="/anime/$id"
                  params={{ id: String(media.id) }}
                  search={{ season: undefined, episode: undefined }}
                  className="min-w-0"
                >
                  <h3 className="truncate font-serif text-xl font-medium text-foreground transition-colors group-hover:text-primary">
                    {title}
                  </h3>
                </Link>
                {score ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/35 bg-primary/14 px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground tabular-nums">
                    <Star className="h-3 w-3 fill-primary text-primary" />
                    {score}
                  </span>
                ) : null}
              </div>

              <div className="mt-1 hidden flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-muted-foreground tabular-nums sm:flex">
                {media.format ? <span>{FORMAT_LABELS[media.format] ?? media.format}</span> : null}
                {media.seasonYear ? <span>· {media.seasonYear}</span> : null}
                {media.episodes ? <span>· {media.episodes} ép.</span> : null}
                {studio ? <span>· {studio}</span> : null}
              </div>

              {synopsis ? (
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {synopsis}
                  {!preferences.spoilerFree && synopsis.length >= 220 ? "…" : ""}
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {media.genres.slice(0, 4).map((g) => (
                    <span
                      key={g}
                      className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {genreLabel(g)}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onQuickAdd(media)}
                    aria-label={
                      inList ? `${title} déjà dans Ma Liste` : `Ajouter ${title} à Ma Liste`
                    }
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95",
                      inList
                        ? "border-primary/45 bg-primary/18 text-foreground"
                        : "border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:border-white/25 hover:text-foreground",
                    )}
                  >
                    {inList ? (
                      <BookmarkCheck className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" />
                    )}
                    <span>{inList ? "Dans Ma Liste" : "Suivre"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleCompare(media)}
                    aria-label={`Comparer ${title}`}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95",
                      inCompare
                        ? "border-primary/45 bg-primary/18 text-foreground"
                        : "border-white/[0.1] bg-white/[0.04] text-muted-foreground hover:border-white/25 hover:text-foreground",
                    )}
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span>{inCompare ? "Comparé" : "Comparer"}</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Catalogue() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { watchList, addToWatchList } = useProfile();
  const { preferences } = useThemePreferences();
  const extras = useNocturiaExtras();

  const [text, setText] = useState(search.q ?? "");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [decade, setDecade] = useState<DecadeId>("all");
  const [minScore, setMinScore] = useState<number>(0);
  const [shortOnly, setShortOnly] = useState(false);
  const [hideWatched, setHideWatched] = useState(false);
  const [excludeGenres, setExcludeGenres] = useState<string[]>([]);
  const [savedPresets, setSavedPresets] = useState<SavedCataloguePreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [savingPresetOpen, setSavingPresetOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [copiedList, setCopiedList] = useState(false);
  const page = search.page ?? 1;
  const { isTVMode } = useTV();

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
      if (raw) setSavedPresets(normalizeSavedPresets(JSON.parse(raw)));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const persistPresets = (next: SavedCataloguePreset[]) => {
    setSavedPresets(next);
    try {
      window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
  };

  const activeFilterCount =
    [search.genre, search.year, search.season, search.format, search.sort].filter(Boolean).length +
    (decade !== "all" ? 1 : 0) +
    (minScore > 0 ? 1 : 0) +
    (shortOnly ? 1 : 0) +
    (hideWatched ? 1 : 0) +
    excludeGenres.length;

  const set = (patch: Partial<CatalogueSearch>) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, ...patch, page: undefined }),
      replace: true,
    });

  const resetFilters = () => {
    setText("");
    setDecade("all");
    setMinScore(0);
    setShortOnly(false);
    setHideWatched(false);
    setExcludeGenres([]);
    navigate({ to: ".", search: {}, replace: true });
  };

  const handleSavePreset = () => {
    const clean = presetName.trim();
    if (!clean) return;
    const next = addSavedPreset(savedPresets, {
      name: clean,
      ...(search.q ? { q: search.q } : {}),
      ...(search.genre ? { genre: search.genre } : {}),
      ...(search.year ? { year: search.year } : {}),
      ...(search.season ? { season: search.season } : {}),
      ...(search.format ? { format: search.format } : {}),
      ...(search.sort ? { sort: search.sort } : {}),
      ...(minScore > 0 ? { minScore } : {}),
      ...(decade !== "all" ? { decade } : {}),
    });
    persistPresets(next);
    setPresetName("");
    setSavingPresetOpen(false);
  };

  const applySavedPreset = (preset: SavedCataloguePreset) => {
    setText(preset.q ?? "");
    setDecade(preset.decade ?? "all");
    setMinScore(preset.minScore ?? 0);
    navigate({
      to: ".",
      search: {
        q: preset.q,
        genre: preset.genre,
        year: preset.year,
        season: preset.season,
        format: preset.format,
        sort: preset.sort,
      },
      replace: true,
    });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== text.trim()) set({ q: text.trim() || undefined });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const serverAdvancedVars = useMemo(
    () =>
      buildAniListServerFilterVars({
        minScore,
        decade,
        shortOnly,
        excludeGenres,
      }),
    [minScore, decade, shortOnly, excludeGenres],
  );

  const advancedFilterCount =
    (search.year ? 1 : 0) +
    (search.season ? 1 : 0) +
    (decade !== "all" ? 1 : 0) +
    (minScore > 0 ? 1 : 0) +
    (shortOnly ? 1 : 0) +
    (hideWatched ? 1 : 0) +
    excludeGenres.length;

  const { data, isLoading, isError, error, isFetching } = useQuery(
    browseQuery({
      page,
      ...(search.q ? { search: search.q } : {}),
      ...(search.genre ? { genre: search.genre } : {}),
      ...(search.year ? { year: search.year } : {}),
      ...(search.season ? { season: search.season } : {}),
      ...(search.format ? { format: search.format } : {}),
      ...(search.sort ? { sort: search.sort } : {}),
      ...serverAdvancedVars,
    }),
  );

  const watchedIds = useMemo(() => new Set(watchList.map((w) => w.animeId)), [watchList]);
  const compareIds = useMemo(
    () => new Set(extras.compareItems.map((c) => c.id)),
    [extras.compareItems],
  );

  const filteredMedia = useMemo(() => {
    const source = data?.media ?? [];
    return filterCatalogueMedia(source, {
      minScore,
      excludeGenres,
      hideIds: hideWatched ? watchedIds : undefined,
      decade,
      maxEpisodes: shortOnly ? 13 : 0,
    });
  }, [data?.media, minScore, excludeGenres, hideWatched, watchedIds, decade, shortOnly]);

  const toggleExcludeGenre = (genreValue: string) => {
    setExcludeGenres((prev) =>
      prev.includes(genreValue) ? prev.filter((g) => g !== genreValue) : [...prev, genreValue],
    );
  };

  const handleQuickAddWatchList = (media: Media) => {
    if (watchedIds.has(media.id)) return;
    void addToWatchList({
      animeId: media.id,
      title: titleOf(media, preferences.titleFormat),
      coverImage: media.coverImage.large ?? media.coverImage.extraLarge ?? null,
      status: "À voir",
      episode: 1,
      totalEpisodes: media.episodes ?? 12,
      language: preferences.defaultLanguage ?? "VOSTFR",
      isFavorite: false,
    });
  };

  const handleToggleCompare = (media: Media) => {
    const added = toggleCompareAnime({
      id: media.id,
      title: titleOf(media, preferences.titleFormat),
      coverImage: media.coverImage.large ?? media.coverImage.extraLarge ?? null,
      score: media.averageScore,
      episodes: media.episodes ?? 0,
      year: media.seasonYear,
      format: media.format,
      popularity: media.popularity,
      studio: media.studios?.nodes[0]?.name ?? null,
      genres: media.genres,
    });
    if (added && extras.compareItems.length >= 1) {
      openComparatorModal();
    }
  };

  const handleCopyVisibleList = async () => {
    if (filteredMedia.length === 0) return;
    try {
      await navigator.clipboard.writeText(formatCatalogueExportList(filteredMedia));
      setCopiedList(true);
      window.setTimeout(() => setCopiedList(false), 2000);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handleSurpriseFromResults = () => {
    const pool = filteredMedia;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    void navigate({
      to: "/anime/$id",
      params: { id: String(pick.id) },
      search: { season: undefined, episode: undefined },
    });
  };

  if (isTVMode) {
    return (
      <TVCatalogueView
        filters={{
          q: search.q,
          genre: search.genre,
          year: search.year,
          season: search.season,
          format: search.format,
          sort: search.sort,
          page,
        }}
        media={filteredMedia}
        pageInfo={data?.pageInfo}
        isLoading={isLoading}
        onPatchFilters={(patch) => set(patch)}
        onResetFilters={resetFilters}
        onChangePage={(p) =>
          void navigate({
            to: ".",
            search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }),
          })
        }
        onSurprise={handleSurpriseFromResults}
      />
    );
  }

  return (
    <div>
      <PageHeader eyebrow="Archives" title="Catalogue">
        {data
          ? `${data.pageInfo.total.toLocaleString("fr-FR")} œuvres répertoriées — filtrez par genre, époque, note ou sauvegardez vos recherches.`
          : "Explorez l'ensemble du répertoire d'animation."}
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* ——— INTERFACE MOBILE : barre recherche pleine largeur + actions alignées + ambiances ——— */}
        <div className="mb-6 space-y-2.5 lg:hidden">
          <label className="flex h-12 w-full items-center gap-2.5 rounded-full border border-white/[0.11] bg-[#111116] px-4 focus-within:border-primary">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Rechercher un titre, studio, genre…"
              aria-label="Rechercher un titre"
              className="w-full bg-transparent text-sm text-foreground outline-hidden placeholder:text-muted-foreground"
            />
            {text ? (
              <button
                type="button"
                onClick={() => setText("")}
                aria-label="Effacer la recherche"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-expanded={mobileSheetOpen}
              className={cn(
                "flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-semibold active:scale-95",
                activeFilterCount > 0
                  ? "bg-primary text-primary-foreground"
                  : "border border-white/[0.11] bg-[#111116] text-foreground",
              )}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span>Filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode((v) => (v === "grid" ? "list" : "grid"))}
              aria-label={viewMode === "grid" ? "Passer en vue liste" : "Passer en vue grille"}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.11] bg-[#111116] px-3.5 text-xs font-semibold text-foreground active:scale-95"
            >
              {viewMode === "grid" ? (
                <>
                  <List className="h-4 w-4 shrink-0" />
                  <span>Liste</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="h-4 w-4 shrink-0" />
                  <span>Grille</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSurpriseFromResults}
              disabled={filteredMedia.length === 0}
              aria-label="Choisir un animé au hasard dans ce filtre"
              className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.11] bg-[#111116] px-3.5 text-xs font-semibold text-primary active:scale-95 disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4 shrink-0" />
              <span>Hasard</span>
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
            {DECADE_OPTIONS.filter((d) => d.id !== "all").map((d) => {
              const active = decade === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDecade(active ? "all" : d.id)}
                  className={cn(
                    "h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground",
                  )}
                >
                  {d.label}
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
                className="absolute inset-0 bg-black/75 backdrop-blur-sm"
              />
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ duration: 0.3, ease: CINEMA_EASE }}
                className="relative z-10 max-h-[85svh] overflow-y-auto rounded-t-3xl border-t border-white/[0.1] bg-[#0f0f13] px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-3"
              >
                <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-serif text-xl font-medium text-foreground">
                    Affiner le catalogue
                  </h2>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    aria-label="Fermer"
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
                  <GlassSelect
                    label="Note minimale"
                    value={String(minScore)}
                    onChange={(v) => setMinScore(Number(v) || 0)}
                    options={MIN_SCORE_OPTIONS.map((o) => ({
                      value: String(o.value),
                      label: o.label,
                    }))}
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShortOnly((v) => !v)}
                      className={cn(
                        "h-9 rounded-full border px-3.5 text-xs font-semibold",
                        shortOnly
                          ? "border-primary/45 bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-white/[0.04] text-muted-foreground",
                      )}
                    >
                      Courts (≤ 13 ép.)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHideWatched((v) => !v)}
                      className={cn(
                        "h-9 rounded-full border px-3.5 text-xs font-semibold",
                        hideWatched
                          ? "border-primary/45 bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-white/[0.04] text-muted-foreground",
                      )}
                    >
                      Masquer Ma Liste
                    </button>
                  </div>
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

        {/* ——— LAYOUT PRINCIPAL : Sidebar éditoriale fixe sur Desktop + Grille/Liste affiches ——— */}
        <div className="lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start lg:gap-10">
          {/* Rail de filtres éditorial simplifié Desktop */}
          <aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] space-y-5 overflow-y-auto border-t border-white/[0.08] pb-8 pr-1 pt-5 lg:block">
            <div>
              <p className="mb-2 font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                Recherche
              </p>
              <label className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.11] bg-[#111116] px-3.5 transition-colors focus-within:border-primary">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Titre, studio, mot-clé…"
                  aria-label="Rechercher un titre"
                  className="w-full bg-transparent text-[13px] text-foreground outline-hidden placeholder:text-muted-foreground/75"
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
                Essentiels
              </p>
              <GlassSelect
                label="Tri"
                value={search.sort ?? ""}
                onChange={(v) => set({ sort: v || undefined })}
                options={[
                  { value: "", label: search.q ? "Pertinence" : "Popularité" },
                  ...SORTS.filter((s) => s.value !== "POPULARITY_DESC" || search.q),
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
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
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
                        "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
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

            {/* Section repliable : Filtres avancés (serveur AniList + presets) */}
            <div className="border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                aria-expanded={advancedOpen}
                data-testid="catalogue-advanced-toggle"
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-xs font-semibold text-foreground transition-colors hover:border-white/20"
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                  Filtres avancés
                  {advancedFilterCount > 0 ? (
                    <span className="font-mono text-[11px] text-primary tabular-nums">
                      ({advancedFilterCount})
                    </span>
                  ) : null}
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-muted-foreground transition-transform",
                    advancedOpen && "rotate-180",
                  )}
                />
              </button>

              {advancedOpen ? (
                <div className="mt-4 space-y-5">
                  <div>
                    <p className="mb-2 font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                      Époque
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {DECADE_OPTIONS.map((d) => {
                        const active = decade === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setDecade(d.id)}
                            className={cn(
                              "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                              active
                                ? "bg-primary text-primary-foreground"
                                : "border border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground",
                            )}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <GlassSelect
                      label="Note minimale"
                      value={String(minScore)}
                      onChange={(v) => setMinScore(Number(v) || 0)}
                      options={MIN_SCORE_OPTIONS.map((o) => ({
                        value: String(o.value),
                        label: o.label,
                      }))}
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
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShortOnly((v) => !v)}
                      aria-pressed={shortOnly}
                      className={cn(
                        "flex h-9 w-full items-center justify-between rounded-xl border px-3 text-xs font-medium transition-colors",
                        shortOnly
                          ? "border-primary/45 bg-primary/18 text-foreground"
                          : "border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span>Format court (≤ 13 ép.)</span>
                      <span>{shortOnly ? "Actif" : "Off"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHideWatched((v) => !v)}
                      aria-pressed={hideWatched}
                      className={cn(
                        "flex h-9 w-full items-center justify-between rounded-xl border px-3 text-xs font-medium transition-colors",
                        hideWatched
                          ? "border-primary/45 bg-primary/18 text-foreground"
                          : "border-white/[0.09] bg-white/[0.03] text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <EyeOff className="h-3.5 w-3.5" />
                        Masquer Ma Liste
                      </span>
                      <span>{hideWatched ? "Actif" : "Off"}</span>
                    </button>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                        Exclure genres
                      </p>
                      {excludeGenres.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setExcludeGenres([])}
                          className="text-[11px] text-primary hover:underline"
                        >
                          Effacer
                        </button>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {GENRES.slice(0, 8).map((g) => {
                        const excluded = excludeGenres.includes(g.value);
                        return (
                          <button
                            key={`ex-${g.value}`}
                            type="button"
                            onClick={() => toggleExcludeGenre(g.value)}
                            className={cn(
                              "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors",
                              excluded
                                ? "border border-destructive/50 bg-destructive/20 text-foreground line-through"
                                : "border border-white/[0.07] bg-white/[0.02] text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {g.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
                        Filtres sauvegardés
                      </p>
                      <button
                        type="button"
                        onClick={() => setSavingPresetOpen((o) => !o)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        Sauver
                      </button>
                    </div>
                    {savingPresetOpen ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSavePreset();
                        }}
                        className="mb-2.5 flex items-center gap-1.5"
                      >
                        <input
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          placeholder="Nom du filtre…"
                          aria-label="Nom du filtre sauvegardé"
                          maxLength={32}
                          className="h-9 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-[#111116] px-3 text-xs text-foreground outline-hidden focus:border-primary"
                        />
                        <button
                          type="submit"
                          disabled={!presetName.trim()}
                          className="h-9 shrink-0 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                        >
                          OK
                        </button>
                      </form>
                    ) : null}
                    {savedPresets.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {savedPresets.map((preset) => (
                          <div
                            key={preset.id}
                            className="inline-flex items-center overflow-hidden rounded-lg border border-primary/30 bg-primary/10 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => applySavedPreset(preset)}
                              className="px-2.5 py-1 font-medium text-foreground hover:bg-primary/20"
                            >
                              {preset.name}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                persistPresets(removeSavedPreset(savedPresets, preset.id))
                              }
                              aria-label={`Supprimer le filtre ${preset.name}`}
                              className="px-1.5 py-1 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground/75">
                        Sauvegarde tes recherches favorites.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {activeFilterCount > 0 || search.q ? (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 w-full rounded-xl border border-white/[0.11] text-xs font-semibold text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
              >
                Réinitialiser tous les filtres
              </button>
            ) : null}
          </aside>

          {/* Résultats du catalogue */}
          <CinemaReveal immediate delay={0.08}>
            <div className="mb-5 hidden flex-wrap items-center justify-between gap-3 lg:flex">
              <div className="flex flex-wrap items-center gap-2">
                {MOOD_PRESETS.slice(0, 6).map((preset) => {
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

              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label="Mode d'affichage"
                  className="inline-flex rounded-full border border-white/[0.1] bg-surface p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-pressed={viewMode === "grid"}
                    aria-label="Vue grille"
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                      viewMode === "grid"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Grille
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    aria-pressed={viewMode === "list"}
                    aria-label="Vue liste détaillée"
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                      viewMode === "list"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                    Liste
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyVisibleList()}
                  disabled={filteredMedia.length === 0}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.1] bg-surface px-3.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground disabled:opacity-40"
                >
                  {copiedList ? (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedList ? "Copié !" : "Copier"}
                </button>

                <button
                  type="button"
                  onClick={handleSurpriseFromResults}
                  disabled={filteredMedia.length === 0}
                  className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-primary/40 bg-primary/14 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-primary/24 disabled:opacity-40"
                >
                  <Shuffle className="h-3.5 w-3.5 text-primary" />
                  Surprise ici
                </button>
              </div>
            </div>

            {/* Barre de filtres actifs amovibles en 1 clic */}
            {activeFilterCount > 0 || search.q ? (
              <div
                data-testid="active-filter-chips"
                className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-surface/70 px-4 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-mono text-muted-foreground tabular-nums">
                    {filteredMedia.length} affichés ·
                  </span>
                  {search.q ? (
                    <button
                      type="button"
                      onClick={() => {
                        setText("");
                        set({ q: undefined });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      « {search.q} » <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {search.genre ? (
                    <button
                      type="button"
                      onClick={() => set({ genre: undefined })}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      {genreLabel(search.genre)} <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {search.format ? (
                    <button
                      type="button"
                      onClick={() => set({ format: undefined })}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      {FORMAT_LABELS[search.format] ?? search.format} <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {search.year ? (
                    <button
                      type="button"
                      onClick={() => set({ year: undefined })}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      {search.year} <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {search.season ? (
                    <button
                      type="button"
                      onClick={() => set({ season: undefined })}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      {SEASON_LABELS[search.season]} <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {decade !== "all" ? (
                    <button
                      type="button"
                      onClick={() => setDecade("all")}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      {DECADE_OPTIONS.find((d) => d.id === decade)?.label} <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {minScore > 0 ? (
                    <button
                      type="button"
                      onClick={() => setMinScore(0)}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      Note ≥ {minScore} <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {shortOnly ? (
                    <button
                      type="button"
                      onClick={() => setShortOnly(false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      ≤ 13 ép. <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {hideWatched ? (
                    <button
                      type="button"
                      onClick={() => setHideWatched(false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-primary/15 px-2.5 py-1 text-foreground hover:bg-primary/25"
                    >
                      Ma Liste masquée <X className="h-3 w-3" />
                    </button>
                  ) : null}
                  {excludeGenres.map((g) => (
                    <button
                      key={`chip-ex-${g}`}
                      type="button"
                      onClick={() => toggleExcludeGenre(g)}
                      className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 bg-destructive/15 px-2.5 py-1 text-foreground hover:bg-destructive/25"
                    >
                      Sans {genreLabel(g)} <X className="h-3 w-3" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-medium text-primary hover:underline"
                >
                  Tout effacer
                </button>
              </div>
            ) : null}

            {isError ? (
              <ErrorNote message={error.message} />
            ) : !isLoading && data && filteredMedia.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-surface py-16 text-center text-sm text-muted-foreground">
                <p>Aucun animé ne correspond à ces critères sur cette page.</p>
                {activeFilterCount > 0 ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 inline-flex h-10 items-center rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
                  >
                    Réinitialiser les filtres
                  </button>
                ) : null}
              </div>
            ) : (
              <div className={isFetching && !isLoading ? "opacity-60 transition" : "transition"}>
                {viewMode === "list" && !isLoading ? (
                  <CatalogueDetailedList
                    items={filteredMedia}
                    watchedIds={watchedIds}
                    compareIds={compareIds}
                    onQuickAdd={handleQuickAddWatchList}
                    onToggleCompare={handleToggleCompare}
                  />
                ) : (
                  <AnimeGrid items={data ? filteredMedia : undefined} loading={isLoading} />
                )}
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
