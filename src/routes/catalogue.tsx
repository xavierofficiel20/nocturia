import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  EyeOff,
  LayoutGrid,
  List,
  Play,
  Plus,
  Scale,
  Search,
  Shuffle,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { buildAniListServerFilterVars } from "@/lib/nocturia-pro";
import {
  browseQuery,
  episodeCount,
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
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import {
  buildCatalogueHeroCopy,
  buildCatalogueMetaSegments,
  pickCatalogueSpotlight,
} from "@/lib/catalogue-cinema";
import { stripHtmlToPlainText } from "@/lib/nocturia-tools";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { BlockedContentNotice } from "@/components/nocturia/BlockedContentNotice";
import { GlassSelect } from "@/components/nocturia/GlassSelect";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { Pagination } from "@/components/nocturia/Pagination";
import { isBlockedAdultSearchQuery } from "@/lib/content-safety";
import { CINEMA_EASE, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { computePosterStaggerDelayMs } from "@/lib/poster-motion";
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
import { buildAnimeSlugParam, buildPublicPageHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { cn } from "@/lib/utils";

const TVCatalogueView = lazy(() =>
  import("@/components/tv/views/TVCatalogueView").then((m) => ({ default: m.TVCatalogueView })),
);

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

const GLASS_PILL =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/18 bg-white/[0.08] px-4 text-xs font-medium text-white/90 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all hover:border-white/34 hover:bg-white/[0.16] hover:text-white active:scale-[0.98]";

const GLASS_PILL_ACTIVE =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-transparent bg-[#f5f0e6] px-4 text-xs font-semibold text-[#111318] shadow-[0_10px_28px_-10px_rgba(0,0,0,0.6)] transition-all hover:bg-white active:scale-[0.98]";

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
    id: "all",
    label: "Tout",
    patch: {
      sort: undefined,
      genre: undefined,
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => !s.sort && !s.genre && !s.format && !s.year && !s.season,
  },
  {
    id: "trending",
    label: "Tendances",
    patch: {
      sort: "TRENDING_DESC",
      genre: undefined,
      format: undefined,
      year: undefined,
      season: undefined,
    },
    isActive: (s) => s.sort === "TRENDING_DESC" && !s.genre && !s.format && !s.year,
  },
  {
    id: "pepites",
    label: "Mieux notés",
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
    label: "Films",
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
    label: `Sorties ${thisYear}`,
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
    label: "Action",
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
      {items.map((media, idx) => {
        const title = titleOf(media, preferences.titleFormat);
        const score = scoreOf(media);
        const eps = episodeCount(media);
        const inList = watchedIds.has(media.id);
        const inCompare = compareIds.has(media.id);
        const synopsis = preferences.spoilerFree
          ? "Mode anti-spoiler actif — ouvre la fiche pour lire le synopsis."
          : stripHtmlToPlainText(media.description ?? "").slice(0, 220);
        const studio = media.studios?.nodes[0]?.name ?? null;
        const slug = buildAnimeSlugParam(media.id, title);
        const delayMs = computePosterStaggerDelayMs(idx, { mode: "grid", wrapSize: 8 });

        return (
          <article
            key={media.id}
            style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
            className="nx-poster-enter group flex flex-col gap-4 rounded-2xl border border-white/18 bg-white/[0.08] p-3.5 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-300 hover:border-white/30 hover:bg-white/[0.12] sm:flex-row sm:items-center sm:p-4"
          >
            <Link
              to="/anime/$id"
              params={{ id: slug }}
              className="flex shrink-0 items-center gap-3.5 sm:block"
            >
              <img
                src={media.coverImage.large ?? media.coverImage.extraLarge ?? ""}
                alt={title}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="h-24 w-17 shrink-0 rounded-xl object-cover shadow-md transition-transform duration-300 group-hover:scale-[1.03] sm:h-28 sm:w-20"
              />
              <div className="min-w-0 sm:hidden">
                <h3 className="line-clamp-2 font-display text-sm font-bold text-foreground">
                  {title}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-white/65 tabular-nums">
                  {[
                    score ? `★ ${score}` : null,
                    media.seasonYear,
                    media.format ? (FORMAT_LABELS[media.format] ?? media.format) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </Link>

            <div className="min-w-0 flex-1">
              <Link to="/anime/$id" params={{ id: slug }} className="hidden sm:block">
                <h3 className="truncate font-display text-base font-bold tracking-[-0.015em] text-foreground transition-colors group-hover:text-white">
                  {title}
                </h3>
              </Link>
              <p className="mt-1 hidden flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11.5px] text-white/65 tabular-nums sm:flex">
                {score ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-white">
                    <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                    {score}
                  </span>
                ) : null}
                {[
                  media.seasonYear ? String(media.seasonYear) : null,
                  media.format ? (FORMAT_LABELS[media.format] ?? media.format) : null,
                  eps > 0 ? `${eps} ép.` : null,
                  studio,
                  ...media.genres.slice(0, 2).map((g) => genreLabel(g)),
                ]
                  .filter(Boolean)
                  .map((seg, i) => (
                    <span key={`${media.id}-seg-${i}`} className="inline-flex items-center gap-2">
                      {score || i > 0 ? <span aria-hidden="true">·</span> : null}
                      <span>{seg}</span>
                    </span>
                  ))}
              </p>
              {synopsis ? (
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/70">
                  {synopsis}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch">
              <Link
                to="/anime/$id"
                params={{ id: slug }}
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#f5f0e6] px-4 text-xs font-semibold text-[#111318] transition-all hover:bg-white active:scale-[0.98]"
              >
                <Play className="h-3 w-3 fill-current" />
                Regarder
              </Link>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onQuickAdd(media)}
                  title={inList ? "Dans Ma Liste" : "Ajouter à Ma Liste"}
                  className={cn(
                    "inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium backdrop-blur-md transition-all",
                    inList
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                      : "border-white/14 bg-white/[0.06] text-white/80 hover:border-white/30 hover:bg-white/[0.12] hover:text-white",
                  )}
                >
                  {inList ? (
                    <BookmarkCheck className="h-3.5 w-3.5" />
                  ) : (
                    <Bookmark className="h-3.5 w-3.5" />
                  )}
                  <span className="sm:hidden">{inList ? "Ajouté" : "Ma Liste"}</span>
                </button>
                {preferences.enableComparator ? (
                  <button
                    type="button"
                    onClick={() => onToggleCompare(media)}
                    title={inCompare ? "Retirer du comparateur" : "Comparer 1v1"}
                    className={cn(
                      "inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-medium backdrop-blur-md transition-all",
                      inCompare
                        ? "border-primary/45 bg-primary/20 text-white"
                        : "border-white/14 bg-white/[0.06] text-white/80 hover:border-white/30 hover:bg-white/[0.12] hover:text-white",
                    )}
                  >
                    <Scale className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Catalogue() {
  const { isTVMode } = useTV();
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const { preferences } = useThemePreferences();
  const { watchList, addToWatchList } = useProfile();
  const extras = useNocturiaExtras();

  const [input, setInput] = useState(s.q ?? "");
  const [excludeGenres, setExcludeGenres] = useState<string[]>([]);
  const [decade, setDecade] = useState<DecadeId>("all");
  const [minScore, setMinScore] = useState<number>(0);
  const [shortOnly, setShortOnly] = useState(false);
  const [hideWatched, setHideWatched] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [savedPresets, setSavedPresets] = useState<SavedCataloguePreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [copiedExport, setCopiedExport] = useState(false);

  useEffect(() => {
    setInput(s.q ?? "");
  }, [s.q]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
      if (raw) {
        setSavedPresets(normalizeSavedPresets(JSON.parse(raw)));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistPresets = (next: SavedCataloguePreset[]) => {
    setSavedPresets(next);
    try {
      window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      const trimmed = input.trim() || undefined;
      if (trimmed !== s.q) {
        void navigate({ to: ".", search: (prev) => ({ ...prev, q: trimmed, page: undefined }) });
      }
    }, 320);
    return () => window.clearTimeout(t);
  }, [input, s.q, navigate]);

  const page = s.page ?? 1;
  const blockedQueryText = input.trim() || s.q?.trim() || "";
  const isBlockedSearch = isBlockedAdultSearchQuery(blockedQueryText);

  const serverFilters = useMemo(
    () =>
      buildAniListServerFilterVars({
        decade,
        minScore,
        shortOnly,
        excludeGenres,
      }),
    [decade, minScore, shortOnly, excludeGenres],
  );

  const { data, isLoading, isFetching, isError, error } = useQuery({
    ...browseQuery({
      page,
      perPage: 24,
      ...(s.q ? { search: s.q } : {}),
      ...(s.genre ? { genre: s.genre } : {}),
      ...(s.year ? { year: s.year } : {}),
      ...(s.season ? { season: s.season } : {}),
      ...(s.format ? { format: s.format } : {}),
      ...(s.sort ? { sort: s.sort } : {}),
      ...serverFilters,
    }),
    enabled: !isBlockedSearch,
  });

  const watchedIds = useMemo(() => new Set(watchList.map((w) => w.animeId)), [watchList]);
  const compareIds = useMemo(() => new Set(extras.compareItems.map((c) => c.id)), [extras]);

  const filteredMedia = useMemo(() => {
    const raw = data?.media ?? [];
    return filterCatalogueMedia(raw, {
      excludeGenres,
      decade,
      minScore,
      maxEpisodes: shortOnly ? 13 : 0,
      hideIds: hideWatched ? watchedIds : undefined,
    });
  }, [data?.media, excludeGenres, decade, minScore, shortOnly, hideWatched, watchedIds]);

  const spotlight = useMemo(() => pickCatalogueSpotlight(filteredMedia), [filteredMedia]);
  const heroPalette = useMemo(
    () => buildAnimeAtmosphericPalette(spotlight?.coverImage.color),
    [spotlight?.coverImage.color],
  );

  const update = (patch: Partial<CatalogueSearch>) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch, page: undefined }) });

  const toggleExcludeGenre = (genre: string) => {
    setExcludeGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  };

  const resetFilters = () => {
    setInput("");
    setExcludeGenres([]);
    setDecade("all");
    setMinScore(0);
    setShortOnly(false);
    setHideWatched(false);
    void navigate({ to: ".", search: {} });
  };

  const pickRandomFromResults = () => {
    if (filteredMedia.length === 0) return;
    const picked = filteredMedia[Math.floor(Math.random() * filteredMedia.length)];
    if (!picked) return;
    const pickedTitle = titleOf(picked, preferences.titleFormat);
    void navigate({
      to: "/anime/$id",
      params: { id: buildAnimeSlugParam(picked.id, pickedTitle) },
    });
  };

  const handleSavePreset = () => {
    const label = presetName.trim() || "Ma vue perso";
    const next = addSavedPreset(savedPresets, {
      name: label,
      q: s.q,
      genre: s.genre,
      year: s.year,
      season: s.season,
      format: s.format,
      sort: s.sort,
      decade,
      minScore,
    });
    persistPresets(next);
    setPresetName("");
  };

  const applyPreset = (preset: SavedCataloguePreset) => {
    setDecade(preset.decade ?? "all");
    setMinScore(preset.minScore ?? 0);
    setInput(preset.q ?? "");
    void navigate({
      to: ".",
      search: {
        q: preset.q,
        genre: preset.genre,
        year: preset.year,
        season: preset.season,
        format: preset.format,
        sort: preset.sort,
      },
    });
  };

  const handleCopyExport = async () => {
    if (filteredMedia.length === 0) return;
    const text = formatCatalogueExportList(filteredMedia);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedExport(true);
      window.setTimeout(() => setCopiedExport(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleQuickAddWatchList = (media: Media) => {
    void addToWatchList({
      animeId: media.id,
      title: titleOf(media, preferences.titleFormat),
      coverImage: media.coverImage.large ?? media.coverImage.extraLarge ?? "",
      status: "À voir",
      episode: 0,
      totalEpisodes: episodeCount(media),
      language: preferences.defaultLanguage,
    });
  };

  const handleToggleCompare = (media: Media) => {
    toggleCompareAnime({
      id: media.id,
      title: titleOf(media, preferences.titleFormat),
      coverImage: media.coverImage.large ?? media.coverImage.extraLarge ?? null,
      score: media.averageScore,
      episodes: episodeCount(media),
      year: media.seasonYear,
      format: media.format,
      popularity: media.popularity,
      studio: media.studios?.nodes[0]?.name ?? null,
      genres: media.genres,
    });
  };

  const advancedFilterCount =
    (s.year ? 1 : 0) +
    (s.season ? 1 : 0) +
    excludeGenres.length +
    (decade !== "all" ? 1 : 0) +
    (minScore > 0 ? 1 : 0) +
    (shortOnly ? 1 : 0) +
    (hideWatched ? 1 : 0);

  const activeFilterCount =
    (s.q ? 1 : 0) + (s.genre ? 1 : 0) + (s.format ? 1 : 0) + advancedFilterCount;

  const isLightTheme = preferences.theme === "kaze";

  const heroCopy = useMemo(
    () =>
      buildCatalogueHeroCopy({
        q: s.q,
        genre: s.genre,
        format: s.format,
        year: s.year,
        season: s.season,
        sort: s.sort,
      }),
    [s.q, s.genre, s.format, s.year, s.season, s.sort],
  );

  const sortLabel = useMemo(
    () => SORTS.find((o) => o.value === (s.sort ?? "TRENDING_DESC"))?.label ?? "Tendances",
    [s.sort],
  );

  const metaSegments = useMemo(
    () =>
      buildCatalogueMetaSegments({
        shownCount: filteredMedia.length,
        totalCount: data?.pageInfo.total,
        page,
        lastPage: data?.pageInfo.lastPage,
        sortLabel,
        loading: isLoading,
      }),
    [
      filteredMedia.length,
      data?.pageInfo.total,
      data?.pageInfo.lastPage,
      page,
      sortLabel,
      isLoading,
    ],
  );

  const spotlightBackdrop =
    spotlight?.bannerImage ??
    spotlight?.coverImage.extraLarge ??
    spotlight?.coverImage.large ??
    null;
  const spotlightTitle = spotlight ? titleOf(spotlight, preferences.titleFormat) : "";
  const spotlightScore = spotlight ? scoreOf(spotlight) : null;

  if (isTVMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <TVCatalogueView
          filters={{
            q: s.q,
            genre: s.genre,
            year: s.year,
            season: s.season,
            format: s.format,
            sort: s.sort,
            page,
          }}
          media={filteredMedia}
          pageInfo={data?.pageInfo}
          isLoading={isLoading}
          onPatchFilters={(patch) => update(patch as Partial<CatalogueSearch>)}
          onResetFilters={resetFilters}
          onChangePage={(p) =>
            void navigate({
              to: ".",
              search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }),
            })
          }
          onSurprise={pickRandomFromResults}
        />
      </Suspense>
    );
  }

  return (
    <div
      data-testid="catalogue-atmospheric-canvas"
      data-spotlight-id={spotlight?.id ?? ""}
      className={cn(
        "relative isolate min-h-screen overflow-x-clip pb-20",
        isLightTheme && "bg-background",
      )}
      style={!isLightTheme ? { background: heroPalette.pageGradient } : undefined}
    >
      {/* Dégradé atmosphérique dynamique identique à l'accueil et aux fiches d'animé */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
        >
          <div
            className="absolute inset-0 transition-[background] duration-700 ease-out"
            style={{ background: heroPalette.pageGradient }}
          >
            {spotlightBackdrop ? (
              <div
                className="absolute inset-x-0 top-0 h-[960px] overflow-hidden opacity-[0.18]"
                style={{
                  WebkitMaskImage:
                    "linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.45) 56%, transparent 100%)",
                  maskImage:
                    "linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.45) 56%, transparent 100%)",
                }}
              >
                <img
                  src={spotlightBackdrop}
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
                backgroundImage: `radial-gradient(66% 42% at 72% 12%, ${heroPalette.topGlowRgba}, transparent 72%), radial-gradient(62% 46% at 18% 48%, ${heroPalette.midGlowRgba}, transparent 74%), radial-gradient(70% 50% at 64% 84%, ${heroPalette.bottomGlowRgba}, transparent 78%)`,
              }}
            />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      <div className="relative z-10">
        {/* 1. Hero Cinéma plein cadre du catalogue */}
        <section
          aria-label="En-tête du catalogue"
          className="relative isolate flex min-h-[260px] flex-col justify-end overflow-hidden pb-7 pt-26 sm:min-h-[300px] sm:pb-8 sm:pt-30"
        >
          {spotlightBackdrop && !isLightTheme ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden"
              style={{
                WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%)",
                maskImage: "linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%)",
              }}
            >
              <img
                src={spotlightBackdrop}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full scale-[1.03] object-cover object-center opacity-42 transition-opacity duration-700"
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(96deg, ${heroPalette.heroScrimColor}f2 0%, ${heroPalette.heroScrimColor}cc 44%, ${heroPalette.heroScrimColor}55 78%, ${heroPalette.heroScrimColor}22 100%)`,
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top, ${heroPalette.heroScrimColor} 0%, ${heroPalette.heroScrimColor}88 32%, transparent 72%)`,
                }}
              />
            </div>
          ) : null}

          <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <h1 className="font-display text-4xl font-bold leading-[1.03] tracking-[-0.03em] text-white sm:text-5xl lg:text-[54px]">
                  {heroCopy.title}
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-white/78 sm:text-[15px]">
                  {heroCopy.subtitle}
                </p>
                {metaSegments.length > 0 ? (
                  <p className="mt-2.5 font-mono text-xs text-white/65 tabular-nums">
                    {metaSegments.join(" · ")}
                  </p>
                ) : null}
              </div>

              {/* Carte discrète de l'œuvre qui habille l'arrière-plan cinéma (desktop) */}
              {spotlight && !isLoading ? (
                <Link
                  to="/anime/$id"
                  params={{ id: buildAnimeSlugParam(spotlight.id, spotlightTitle) }}
                  className="group hidden max-w-[320px] shrink-0 items-center gap-3.5 rounded-2xl border border-white/18 bg-white/[0.08] p-2.5 pr-4 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-300 hover:border-white/34 hover:bg-white/[0.15] lg:flex"
                >
                  {spotlight.coverImage.large || spotlight.coverImage.extraLarge ? (
                    <img
                      src={spotlight.coverImage.large ?? spotlight.coverImage.extraLarge ?? ""}
                      alt={spotlightTitle}
                      referrerPolicy="no-referrer"
                      className="h-16 w-12 shrink-0 rounded-xl object-cover shadow-md transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[10px] tracking-[0.12em] text-white/60 uppercase">
                      À l&apos;affiche
                    </p>
                    <p className="mt-0.5 truncate font-display text-sm font-bold text-white">
                      {spotlightTitle}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-white/70 tabular-nums">
                      {[
                        spotlightScore ? `★ ${spotlightScore}` : null,
                        spotlight.seasonYear,
                        spotlight.format
                          ? (FORMAT_LABELS[spotlight.format] ?? spotlight.format)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-white/65 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
                </Link>
              ) : null}
            </div>
          </div>
        </section>

        {/* 2. Barre principale organisée : Recherche verre dépoli + Actions alignées */}
        <div className="mx-auto max-w-[1440px] space-y-5 px-4 sm:px-8 lg:px-10">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {/* Barre de recherche verre dépoli translucide avec icône toujours visible */}
            <label className="group flex h-11 min-w-0 shrink-0 items-center gap-3 rounded-full border border-white/18 bg-white/[0.08] px-4 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-200 hover:border-white/30 hover:bg-white/[0.12] focus-within:border-white/40 focus-within:bg-white/[0.15] lg:flex-1">
              <Search className="h-4 w-4 shrink-0 text-white/75 transition-colors group-focus-within:text-white" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Rechercher un animé…"
                aria-label="Rechercher dans le catalogue"
                className="h-full w-full min-w-0 bg-transparent text-sm text-white placeholder:text-white/55 outline-hidden"
              />
              {input ? (
                <button
                  type="button"
                  onClick={() => setInput("")}
                  aria-label="Effacer la recherche"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </label>

            {/* Actions principales regroupées à droite, hauteur uniforme h-11 */}
            <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                className={cn(
                  "h-11 whitespace-nowrap",
                  filtersOpen || advancedFilterCount > 0 ? GLASS_PILL_ACTIVE : GLASS_PILL,
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filtres</span>
                {advancedFilterCount > 0 ? (
                  <span className="font-mono text-[11px] tabular-nums">
                    ({advancedFilterCount})
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={pickRandomFromResults}
                disabled={filteredMedia.length === 0}
                className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-[#f5f0e6] px-5 text-xs font-semibold text-[#111318] shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] transition-all hover:bg-white active:scale-[0.98] disabled:opacity-40"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Hasard</span>
              </button>

              <span aria-hidden="true" className="mx-0.5 hidden h-6 w-px bg-white/16 sm:block" />

              {preferences.enableComparator && extras.compareItems.length > 0 ? (
                <button
                  type="button"
                  onClick={() => openComparatorModal()}
                  className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-primary/40 bg-primary/18 px-4 text-xs font-semibold text-white backdrop-blur-md transition-all hover:bg-primary/28"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Comparer ({extras.compareItems.length}/2)</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleCopyExport()}
                disabled={filteredMedia.length === 0}
                className={cn(GLASS_PILL, "h-11 px-3.5 disabled:opacity-40 sm:px-4")}
                title="Copier la liste des titres affichés"
              >
                {copiedExport ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">{copiedExport ? "Copié" : "Exporter"}</span>
              </button>

              <div
                role="group"
                aria-label="Mode d'affichage"
                className="ml-auto inline-flex h-11 items-center rounded-full border border-white/18 bg-white/[0.08] p-1 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md lg:ml-0"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-pressed={viewMode === "grid"}
                  title="Vue grille"
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all",
                    viewMode === "grid"
                      ? "bg-[#f5f0e6] font-semibold text-[#111318]"
                      : "text-white/78 hover:text-white",
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Grille</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-pressed={viewMode === "list"}
                  title="Vue liste détaillée"
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all",
                    viewMode === "list"
                      ? "bg-[#f5f0e6] font-semibold text-[#111318]"
                      : "text-white/78 hover:text-white",
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Liste</span>
                </button>
              </div>
            </div>
          </div>

          {/* Ruban de raccourcis en pilules verre dépoli */}
          <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-wrap lg:px-0">
            {MOOD_PRESETS.map((preset) => {
              const active = preset.isActive(s);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update(preset.patch)}
                  className={cn(
                    "h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-xs transition-all active:scale-[0.98]",
                    active
                      ? "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.45)]"
                      : "border border-white/18 bg-white/[0.08] font-medium text-white/88 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.35)] backdrop-blur-md hover:border-white/34 hover:bg-white/[0.16] hover:text-white",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Sélecteurs compacts alignés : Genre · Format · Tri */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center lg:gap-2.5">
            <GlassSelect
              label="Genre"
              value={s.genre ?? ""}
              onChange={(v) => update({ genre: v || undefined })}
              options={[{ value: "", label: "Tous" }, ...GENRES]}
              className="lg:w-48"
            />
            <GlassSelect
              label="Format"
              value={s.format ?? ""}
              onChange={(v) => update({ format: v || undefined })}
              options={[
                { value: "", label: "Tous" },
                ...Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label })),
              ]}
              className="lg:w-44"
            />
            <GlassSelect
              label="Tri"
              value={s.sort ?? "TRENDING_DESC"}
              onChange={(v) => update({ sort: v === "TRENDING_DESC" ? undefined : v })}
              options={[...SORTS]}
              className="lg:w-52"
            />
          </div>

          {/* Panneau de filtres avancés en verre dépoli */}
          <AnimatePresence initial={false}>
            {filtersOpen ? (
              <motion.section
                aria-label="Filtres avancés"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: CINEMA_EASE }}
                className="overflow-hidden"
              >
                <div className="space-y-5 rounded-[24px] border border-white/18 bg-white/[0.08] p-5 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md sm:p-6">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <GlassSelect
                      label="Année"
                      value={s.year ? String(s.year) : ""}
                      onChange={(v) => update({ year: v ? Number(v) : undefined })}
                      options={[
                        { value: "", label: "Toutes" },
                        ...YEARS.map((y) => ({ value: y, label: y })),
                      ]}
                    />
                    <GlassSelect
                      label="Saison"
                      value={s.season ?? ""}
                      onChange={(v) => update({ season: (v as Season) || undefined })}
                      options={[
                        { value: "", label: "Toutes" },
                        ...SEASONS.map((k) => ({ value: k, label: SEASON_LABELS[k] })),
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => setShortOnly((v) => !v)}
                      className={cn(
                        "h-10 w-full justify-center",
                        shortOnly ? GLASS_PILL_ACTIVE : GLASS_PILL,
                      )}
                    >
                      Courts (≤ 13 ép.)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHideWatched((v) => !v)}
                      className={cn(
                        "h-10 w-full justify-center",
                        hideWatched ? GLASS_PILL_ACTIVE : GLASS_PILL,
                      )}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Masquer Ma Liste
                    </button>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div>
                      <p className="mb-2 font-mono text-[10.5px] tracking-[0.12em] text-white/55 uppercase">
                        Décennie
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DECADE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDecade(opt.id)}
                            className={cn(
                              "h-8 rounded-full px-3.5 text-xs transition-all",
                              decade === opt.id
                                ? "bg-[#f5f0e6] font-semibold text-[#111318]"
                                : "border border-white/12 bg-white/[0.05] text-white/75 hover:border-white/28 hover:text-white",
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 font-mono text-[10.5px] tracking-[0.12em] text-white/55 uppercase">
                        Note minimale
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {MIN_SCORE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setMinScore(opt.value)}
                            className={cn(
                              "h-8 rounded-full px-3.5 text-xs transition-all",
                              minScore === opt.value
                                ? "bg-[#f5f0e6] font-semibold text-[#111318]"
                                : "border border-white/12 bg-white/[0.05] text-white/75 hover:border-white/28 hover:text-white",
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 font-mono text-[10.5px] tracking-[0.12em] text-white/55 uppercase">
                      Exclure des genres
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {GENRES.slice(0, 14).map((g) => {
                        const excluded = excludeGenres.includes(g.value);
                        return (
                          <button
                            key={`ex-${g.value}`}
                            type="button"
                            onClick={() => toggleExcludeGenre(g.value)}
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs transition-all",
                              excluded
                                ? "border-rose-400/50 bg-rose-500/20 font-medium text-rose-200"
                                : "border-white/10 bg-white/[0.04] text-white/70 hover:border-white/24 hover:text-white",
                            )}
                          >
                            {excluded ? "Sans " : ""}
                            {g.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Vues enregistrées */}
                  <div className="border-t border-white/[0.08] pt-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="font-mono text-[10.5px] tracking-[0.12em] text-white/55 uppercase">
                        Vues enregistrées ({savedPresets.length})
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          placeholder="Nom de la vue…"
                          className="h-9 w-44 rounded-full border border-white/14 bg-white/[0.05] px-3.5 text-xs text-white placeholder:text-white/45 focus:border-white/35 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={handleSavePreset}
                          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#f5f0e6] px-4 text-xs font-semibold text-[#111318] transition-all hover:bg-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Enregistrer
                        </button>
                      </div>
                    </div>

                    {savedPresets.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {savedPresets.map((preset) => (
                          <div
                            key={preset.id}
                            className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-white/[0.06] pl-3.5 pr-1.5 py-1 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => applyPreset(preset)}
                              className="font-medium text-white/90 hover:text-white"
                            >
                              {preset.name}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                persistPresets(removeSavedPreset(savedPresets, preset.id))
                              }
                              aria-label={`Supprimer ${preset.name}`}
                              className="grid h-6 w-6 place-items-center rounded-full text-white/55 hover:bg-rose-500/20 hover:text-rose-200"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </motion.section>
            ) : null}
          </AnimatePresence>

          {/* Résumé des filtres actifs */}
          {activeFilterCount > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {s.q ? (
                  <button
                    type="button"
                    onClick={() => setInput("")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    « {s.q} » <X className="h-3 w-3" />
                  </button>
                ) : null}
                {s.genre ? (
                  <button
                    type="button"
                    onClick={() => update({ genre: undefined })}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    {genreLabel(s.genre)} <X className="h-3 w-3" />
                  </button>
                ) : null}
                {s.format ? (
                  <button
                    type="button"
                    onClick={() => update({ format: undefined })}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    {FORMAT_LABELS[s.format] ?? s.format} <X className="h-3 w-3" />
                  </button>
                ) : null}
                {s.year ? (
                  <button
                    type="button"
                    onClick={() => update({ year: undefined })}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    {s.year} <X className="h-3 w-3" />
                  </button>
                ) : null}
                {s.season ? (
                  <button
                    type="button"
                    onClick={() => update({ season: undefined })}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    {SEASON_LABELS[s.season]} <X className="h-3 w-3" />
                  </button>
                ) : null}
                {decade !== "all" ? (
                  <button
                    type="button"
                    onClick={() => setDecade("all")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    {DECADE_OPTIONS.find((d) => d.id === decade)?.label} <X className="h-3 w-3" />
                  </button>
                ) : null}
                {minScore > 0 ? (
                  <button
                    type="button"
                    onClick={() => setMinScore(0)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    Note ≥ {minScore} <X className="h-3 w-3" />
                  </button>
                ) : null}
                {shortOnly ? (
                  <button
                    type="button"
                    onClick={() => setShortOnly(false)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    ≤ 13 ép. <X className="h-3 w-3" />
                  </button>
                ) : null}
                {hideWatched ? (
                  <button
                    type="button"
                    onClick={() => setHideWatched(false)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.08] px-3 text-white hover:bg-white/[0.15]"
                  >
                    Ma Liste masquée <X className="h-3 w-3" />
                  </button>
                ) : null}
                {excludeGenres.map((g) => (
                  <button
                    key={`chip-ex-${g}`}
                    type="button"
                    onClick={() => toggleExcludeGenre(g)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/18 px-3 text-rose-100 hover:bg-rose-500/28"
                  >
                    Sans {genreLabel(g)} <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-white/75 underline-offset-4 transition-colors hover:text-white hover:underline"
              >
                Tout effacer
              </button>
            </div>
          ) : null}

          {/* 3. Grille cinéma pleine largeur (zéro badge sur les affiches) */}
          <CinemaReveal immediate delay={0.04}>
            {isBlockedSearch ? (
              <BlockedContentNotice
                variant="inline"
                query={blockedQueryText}
                onClear={resetFilters}
              />
            ) : isError ? (
              <ErrorNote message={error.message} />
            ) : !isLoading && data && filteredMedia.length === 0 ? (
              <div className="rounded-[24px] border border-white/10 bg-white/[0.04] px-6 py-16 text-center backdrop-blur-md">
                <p className="font-display text-lg font-semibold text-white">
                  Aucun animé trouvé avec ces critères
                </p>
                <p className="mt-1.5 text-sm text-white/65">
                  Essaie d&apos;élargir ta recherche ou de retirer un filtre actif.
                </p>
                {activeFilterCount > 0 ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-5 inline-flex h-10 items-center rounded-full bg-[#f5f0e6] px-6 text-xs font-semibold text-[#111318] transition-all hover:bg-white"
                  >
                    Réinitialiser les filtres
                  </button>
                ) : null}
              </div>
            ) : (
              <div
                className={cn(
                  "transition-opacity duration-200",
                  isFetching && !isLoading && "opacity-60",
                )}
              >
                {viewMode === "list" && !isLoading ? (
                  <CatalogueDetailedList
                    items={filteredMedia}
                    watchedIds={watchedIds}
                    compareIds={compareIds}
                    onQuickAdd={handleQuickAddWatchList}
                    onToggleCompare={handleToggleCompare}
                  />
                ) : (
                  <AnimeGrid
                    items={data ? filteredMedia : []}
                    loading={isLoading}
                    staggerKey={`${s.q ?? ""}|${s.genre ?? ""}|${s.format ?? ""}|${s.sort ?? ""}|${s.year ?? ""}|${s.season ?? ""}|${page}|${viewMode}`}
                  />
                )}
              </div>
            )}

            {data && !isBlockedSearch ? (
              <Pagination
                page={page}
                lastPage={data.pageInfo.lastPage}
                onPage={(p) => {
                  void navigate({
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
