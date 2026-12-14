import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpDown,
  BellRing,
  CalendarDays,
  Check,
  Clock,
  Folder,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Play,
  Plus,
  Search,
  Share2,
  Shuffle,
  Star,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { formatAiringCountdown, mediaByIdsQuery, titleOf, type Media } from "@/lib/anilist";
import { PageHeader } from "@/components/nocturia/PageHeader";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { ImportExportModal } from "@/components/nocturia/ImportExportModal";
import { useProfile, type WatchListEntry, type WatchStatus } from "@/lib/profiles";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import {
  ANIME_TAG_OPTIONS,
  createCollection,
  deleteCollection,
  setYearlyGoalEpisodes,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import { decodeCollectionShare, encodeCollectionShare } from "@/lib/nocturia-share";
import { buildNoIndexHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { TVMyListView } from "@/components/tv/views/TVMyListView";
import { cn } from "@/lib/utils";

interface MaListeSearch {
  importCol?: string | undefined;
}

export const Route = createFileRoute("/ma-liste")({
  validateSearch: (s: Record<string, unknown>): MaListeSearch => {
    if (
      typeof s["importCol"] === "string" &&
      s["importCol"].trim().length > 0 &&
      s["importCol"].length <= 8192
    ) {
      return { importCol: s["importCol"].trim() };
    }
    return {};
  },
  head: () =>
    buildNoIndexHead({
      title: "Ma Liste — Nocturia",
      description:
        "Tes animés en cours, à voir, terminés, favoris, collections et objectif annuel au même endroit.",
    }),
  component: MaListeRoute,
});

function MaListeRoute() {
  const { isTVMode } = useTV();
  if (isTVMode) return <TVMyListView />;
  return <MaListe />;
}

const TABS = ["En cours", "À voir", "Terminés", "Favoris"] as const;
type Tab = (typeof TABS)[number];
type SortMode = "recent" | "alpha" | "progress";

function entryToMedia(entry: WatchListEntry): Media {
  return {
    id: entry.animeId,
    title: { romaji: entry.title, english: null, native: null, userPreferred: entry.title },
    coverImage: { extraLarge: entry.coverImage, large: entry.coverImage, color: null },
    bannerImage: null,
    averageScore: null,
    genres: [],
    seasonYear: null,
    season: null,
    format: null,
    episodes: entry.totalEpisodes,
    status: null,
    description: null,
    popularity: null,
    trailer: null,
    studios: null,
    nextAiringEpisode: null,
  };
}

function MaListe() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [tab, setTab] = useState<Tab>("En cours");
  const [filterText, setFilterText] = useState("");
  const [sortBy, setSortBy] = useState<SortMode>("recent");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [newColName, setNewColName] = useState("");
  const [showGoalPicker, setShowGoalPicker] = useState(false);
  const [showCollectionsBar, setShowCollectionsBar] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [copiedColId, setCopiedColId] = useState<string | null>(null);
  const [picked, setPicked] = useState<WatchListEntry | null>(null);
  const [busyAnimeId, setBusyAnimeId] = useState<number | null>(null);
  const { activeProfile, watchList, updateWatchEntry } = useProfile();
  const extras = useNocturiaExtras();

  const notesMap = useAllAnimeNotes();

  const sharedImportCol = useMemo(
    () => (search.importCol ? decodeCollectionShare(search.importCol) : null),
    [search.importCol],
  );

  const watchingIds = useMemo(
    () => watchList.filter((e) => e.status === "En cours").map((e) => e.animeId),
    [watchList],
  );
  const watchingAiringQuery = useQuery(mediaByIdsQuery(watchingIds, "maliste-airing"));
  const sharedColMediaQuery = useQuery(
    mediaByIdsQuery(sharedImportCol?.animeIds ?? [], "maliste-import-preview"),
  );

  const airingAlerts = useMemo(() => {
    const mediaMap = new Map<number, Media>();
    for (const m of watchingAiringQuery.data ?? []) mediaMap.set(m.id, m);

    return watchList
      .filter((e) => e.status === "En cours")
      .map((entry) => {
        const media = mediaMap.get(entry.animeId);
        if (!media) return null;
        const next =
          media.nextAiringEpisode &&
          typeof media.nextAiringEpisode.timeUntilAiring === "number" &&
          media.nextAiringEpisode.timeUntilAiring > 0
            ? media.nextAiringEpisode
            : null;
        const latestAired = next
          ? Math.max(0, next.episode - 1)
          : media.status === "FINISHED" && typeof media.episodes === "number"
            ? media.episodes
            : entry.episode;
        const behindCount = Math.max(0, latestAired - entry.episode);
        if (!next && behindCount === 0) return null;
        return {
          entry,
          title: titleOf(media),
          coverImage:
            media.coverImage.large ?? media.coverImage.extraLarge ?? entry.coverImage ?? "",
          next,
          behindCount,
          latestAired,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort(
        (a, b) =>
          b.behindCount - a.behindCount ||
          (a.next?.timeUntilAiring ?? 9e9) - (b.next?.timeUntilAiring ?? 9e9),
      );
  }, [watchList, watchingAiringQuery.data]);

  const stats = useMemo(() => {
    const totalEpisodes = watchList.reduce((acc, item) => acc + Math.max(0, item.episode), 0);
    const hours = Math.round((totalEpisodes * 24) / 60);
    const completed = watchList.filter((item) => item.status === "Terminés").length;
    const ratedValues = Object.values(notesMap)
      .map((n) => n.rating)
      .filter((r): r is number => typeof r === "number" && r > 0);
    const avgPersonalRating =
      ratedValues.length > 0
        ? (ratedValues.reduce((a, b) => a + b, 0) / ratedValues.length).toFixed(1)
        : null;
    return { total: watchList.length, totalEpisodes, hours, completed, avgPersonalRating };
  }, [notesMap, watchList]);

  const activeCollection = useMemo(
    () => extras.collections.find((c) => c.id === selectedCollectionId) ?? null,
    [extras.collections, selectedCollectionId],
  );

  const items = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const filtered = watchList.filter((e) => {
      if (!activeCollection && e.status !== tab) return false;
      if (activeCollection && !activeCollection.animeIds.includes(e.animeId)) return false;
      if (selectedTag) {
        const tags = extras.tagsByAnime[String(e.animeId)] ?? [];
        if (!tags.includes(selectedTag)) return false;
      }
      if (q && !e.title.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortBy === "alpha") {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title, "fr"));
    }
    if (sortBy === "progress") {
      return [...filtered].sort((a, b) => {
        const pctA = a.totalEpisodes > 0 ? a.episode / a.totalEpisodes : 0;
        const pctB = b.totalEpisodes > 0 ? b.episode / b.totalEpisodes : 0;
        return pctB - pctA;
      });
    }
    return filtered;
  }, [activeCollection, extras.tagsByAnime, filterText, selectedTag, sortBy, tab, watchList]);

  const goalPct = Math.min(
    100,
    Math.round((stats.totalEpisodes / Math.max(1, extras.yearlyGoalEpisodes)) * 100),
  );

  const handleQuickPlusOne = async (entry: WatchListEntry) => {
    setBusyAnimeId(entry.animeId);
    try {
      const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 0;
      const nextEp = total > 0 ? Math.min(total, entry.episode + 1) : entry.episode + 1;
      const nextStatus: WatchStatus =
        total > 0 && nextEp >= total && entry.status !== "Favoris"
          ? "Terminés"
          : entry.status === "À voir"
            ? "En cours"
            : entry.status;
      await updateWatchEntry(entry.animeId, { episode: nextEp, status: nextStatus });
    } finally {
      setBusyAnimeId(null);
    }
  };

  const handleQuickStatusChange = async (entry: WatchListEntry, nextStatus: WatchStatus) => {
    setBusyAnimeId(entry.animeId);
    try {
      const patch: Partial<WatchListEntry> = {
        status: nextStatus,
        isFavorite: nextStatus === "Favoris" ? true : entry.isFavorite,
      };
      if (nextStatus === "Terminés" && entry.totalEpisodes > 0) {
        patch.episode = entry.totalEpisodes;
      }
      await updateWatchEntry(entry.animeId, patch);
    } finally {
      setBusyAnimeId(null);
    }
  };

  const handlePickForMe = () => {
    const pool =
      items.length > 0
        ? items
        : watchList.filter((e) => e.status === "À voir" || e.status === "En cours");
    const candidates = pool.length > 0 ? pool : watchList;
    if (candidates.length === 0) return;
    const other =
      candidates.length > 1 && picked
        ? candidates.filter((c) => c.animeId !== picked.animeId)
        : candidates;
    const chosen = other[Math.floor(Math.random() * other.length)] ?? candidates[0] ?? null;
    setPicked(chosen);
  };

  const handleShareCollection = async (col: { id: string; name: string; animeIds: number[] }) => {
    if (typeof window === "undefined") return;
    const previewItems = col.animeIds
      .map((id) => {
        const found = watchList.find((e) => e.animeId === id);
        if (!found) return null;
        return {
          id,
          title: found.title,
          coverImage: found.coverImage ?? "",
        };
      })
      .filter((x): x is { id: number; title: string; coverImage: string } => Boolean(x));

    const token = encodeCollectionShare({
      name: col.name,
      ...(activeProfile?.name ? { author: activeProfile.name } : {}),
      animeIds: col.animeIds,
      items: previewItems,
    });

    try {
      await navigator.clipboard.writeText(`${window.location.origin}/ma-liste?importCol=${token}`);
      setCopiedColId(col.id);
      window.setTimeout(() => setCopiedColId(null), 2200);
    } catch {
      // ignore
    }
  };

  const handleCloneSharedCollection = () => {
    if (!sharedImportCol) return;
    const createdId = createCollection(sharedImportCol.name, sharedImportCol.animeIds);
    if (createdId) {
      setSelectedCollectionId(createdId);
      setShowCollectionsBar(true);
    }
    void navigate({ search: {}, replace: true });
  };

  if (!activeProfile) {
    return (
      <div className="flex min-h-[80svh] items-center justify-center px-4 pt-20 sm:px-6">
        <CinemaReveal
          immediate
          className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-surface p-8 text-center"
        >
          <p className="nx-eyebrow text-primary">Espace personnel</p>
          <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-balance text-foreground">
            Créez un profil pour commencer
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Votre liste et votre reprise de lecture sont enregistrées par profil.
          </p>
          <div className="mt-7">
            <Link
              to="/profils"
              className="nx-gradient-btn inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-sm font-semibold sm:w-auto"
            >
              Créer mon premier profil
            </Link>
          </div>
        </CinemaReveal>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <PageHeader eyebrow={`Profil · ${activeProfile.name}`} title="Ma Liste">
        Bibliothèque personnelle — progression en 1 clic, synchro AniList et collections.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Bandeau supérieur compact & épuré : stats typographiques + objectif + 3 actions clés */}
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-surface/80 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              <strong className="font-mono text-sm font-semibold text-foreground">
                {stats.total}
              </strong>{" "}
              animés
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              <strong className="font-mono text-sm font-semibold text-foreground">
                {stats.totalEpisodes}
              </strong>{" "}
              ép. vus
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              <strong className="font-mono text-sm font-semibold text-foreground">
                ~{stats.hours}h
              </strong>
            </span>
            {stats.avgPersonalRating ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                  <strong className="font-mono text-sm font-semibold text-foreground">
                    {stats.avgPersonalRating}
                  </strong>
                </span>
              </>
            ) : null}
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <button
              type="button"
              onClick={() => setShowGoalPicker((v) => !v)}
              className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
              title="Modifier l'objectif annuel d'épisodes"
            >
              <Target className="h-3.5 w-3.5 text-primary" />
              <span className="font-mono tabular-nums text-foreground">Objectif {goalPct}%</span>
              <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08] sm:inline-block">
                <span
                  className="block h-full rounded-full bg-primary transition-all"
                  style={{ width: `${goalPct}%` }}
                />
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {watchList.length > 0 ? (
              <button
                type="button"
                onClick={handlePickForMe}
                className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Choisis pour moi
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setImportExportOpen(true)}
              data-testid="open-import-export"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-white/[0.08]"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-primary" />
              Importer / Exporter
            </button>
            <Link
              to="/outils"
              search={{ tab: "tierlist" }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-white/25"
            >
              <Layers className="h-3.5 w-3.5 text-primary" />
              Tier List
            </Link>
          </div>
        </div>

        {/* Réglage rapide de l'objectif annuel (affiché uniquement à la demande) */}
        {showGoalPicker ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-surface/60 px-4 py-2.5 text-xs">
            <span className="font-mono text-muted-foreground tabular-nums">
              Objectif {new Date().getFullYear()} : {stats.totalEpisodes} /{" "}
              {extras.yearlyGoalEpisodes} épisodes ({goalPct}%)
            </span>
            <div className="flex items-center gap-1.5">
              {[50, 100, 250, 500].map((target) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => setYearlyGoalEpisodes(target)}
                  className={cn(
                    "h-7 rounded-full border px-3 font-mono text-[11px] font-semibold transition-colors",
                    extras.yearlyGoalEpisodes === target
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-white/[0.1] bg-background/55 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {target}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Résultat de la roulette Ma Liste */}
        {picked ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/35 bg-primary/10 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              {picked.coverImage ? (
                <img
                  src={picked.coverImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-12 w-9 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                />
              ) : null}
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                  Sélection aléatoire
                </p>
                <p className="truncate font-serif text-base font-medium text-foreground">
                  {picked.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/anime/$id"
                params={{ id: String(picked.animeId) }}
                search={{ season: undefined, episode: picked.episode || undefined }}
                className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Regarder
              </Link>
              <button
                type="button"
                onClick={handlePickForMe}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-foreground hover:bg-white/[0.12]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Autre
              </button>
              <button
                type="button"
                onClick={() => setPicked(null)}
                aria-label="Fermer la suggestion"
                className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Bannière d'import d'une collection partagée (?importCol=...) */}
        {sharedImportCol ? (
          <div className="mb-5 rounded-2xl border border-primary/40 bg-primary/12 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                  Collection partagée
                  {sharedImportCol.author ? ` par ${sharedImportCol.author}` : ""}
                </p>
                <h2 className="mt-0.5 truncate font-serif text-lg font-medium text-foreground">
                  {sharedImportCol.name} ({sharedImportCol.animeIds.length} animés)
                </h2>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {(sharedColMediaQuery.data && sharedColMediaQuery.data.length > 0
                    ? sharedColMediaQuery.data.slice(0, 5).map((m) => titleOf(m))
                    : (sharedImportCol.items ?? []).slice(0, 5).map((i) => i.title)
                  ).join(" · ")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCloneSharedCollection}
                  className="nx-gradient-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Cloner
                </button>
                <button
                  type="button"
                  onClick={() => void navigate({ search: {}, replace: true })}
                  aria-label="Ignorer la collection partagée"
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Barre principale : Onglets + Recherche + Tri + Vue + Toggle Collections (affiches visibles dès la ligne de flottaison) */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {!activeCollection ? (
              <div
                role="tablist"
                className="no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-white/[0.09] bg-surface/90 p-1 backdrop-blur-md"
              >
                {TABS.map((t) => {
                  const count = watchList.filter((e) => e.status === t).length;
                  const active = tab === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(t)}
                      className={cn(
                        "h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t}
                      {count > 0 ? (
                        <span className="ml-1.5 font-mono text-[11px] opacity-80 tabular-nums">
                          {count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/14 px-4 py-2 text-xs font-semibold text-foreground">
                <Folder className="h-3.5 w-3.5 text-primary" />
                <span>
                  {activeCollection.name} ({items.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId(null)}
                  aria-label="Quitter la collection"
                  className="ml-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowCollectionsBar((v) => !v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors",
                showCollectionsBar || selectedCollectionId || selectedTag
                  ? "border-primary/40 bg-primary/15 text-foreground"
                  : "border-white/[0.09] bg-surface text-muted-foreground hover:text-foreground",
              )}
            >
              <Folder className="h-3.5 w-3.5 text-primary" />
              Collections
              {extras.collections.length > 0 ? (
                <span className="font-mono text-[10px] opacity-80">
                  ({extras.collections.length})
                </span>
              ) : null}
            </button>
          </div>

          {watchList.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-48 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filtrer ma liste…"
                  aria-label="Filtrer ma liste"
                  className="h-9 w-full rounded-full border border-white/[0.1] bg-surface pl-9 pr-3 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/75 focus:border-primary/50"
                />
              </div>
              <div className="inline-flex rounded-full border border-white/[0.09] bg-surface p-0.5">
                {(
                  [
                    ["recent", "Récents"],
                    ["alpha", "A–Z"],
                    ["progress", "Avancée"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSortBy(mode)}
                    className={cn(
                      "h-8 rounded-full px-2.5 text-xs font-medium transition-colors",
                      sortBy === mode
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-full border border-white/[0.09] bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-label="Vue grille"
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-full transition-colors",
                    viewMode === "grid"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-label="Vue liste compacte"
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-full transition-colors",
                    viewMode === "list"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Bandeau Collections & Tags pliable */}
        {showCollectionsBar ? (
          <div className="mb-5 space-y-3 rounded-2xl border border-white/[0.08] bg-surface/75 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCollectionId(null)}
                className={cn(
                  "h-8 rounded-full border px-3 text-xs font-semibold transition-colors",
                  selectedCollectionId === null
                    ? "border-primary bg-primary/20 text-foreground"
                    : "border-white/[0.1] bg-background/40 text-muted-foreground hover:text-foreground",
                )}
              >
                Tous les statuts
              </button>
              {extras.collections.map((col) => {
                const active = selectedCollectionId === col.id;
                const copiedCol = copiedColId === col.id;
                return (
                  <div key={col.id} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => setSelectedCollectionId(active ? null : col.id)}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-l-full border border-r-0 px-3 text-xs font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary/20 text-foreground"
                          : "border-white/[0.1] bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {col.name}
                      <span className="font-mono text-[10px] opacity-75">
                        ({col.animeIds.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareCollection(col)}
                      aria-label={`Partager la collection ${col.name}`}
                      className={cn(
                        "grid h-8 w-7 place-items-center border border-r-0 text-muted-foreground hover:text-primary",
                        active
                          ? "border-primary bg-primary/20"
                          : "border-white/[0.1] bg-background/40",
                      )}
                    >
                      {copiedCol ? (
                        <Check className="h-3 w-3 text-primary" />
                      ) : (
                        <Share2 className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (active) setSelectedCollectionId(null);
                        deleteCollection(col.id);
                      }}
                      aria-label={`Supprimer la collection ${col.name}`}
                      className={cn(
                        "grid h-8 w-7 place-items-center rounded-r-full border text-muted-foreground hover:text-destructive",
                        active
                          ? "border-primary bg-primary/20"
                          : "border-white/[0.1] bg-background/40",
                      )}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (createCollection(newColName)) setNewColName("");
                }}
                className="inline-flex items-center gap-1.5"
              >
                <input
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="+ Nouvelle collection…"
                  className="h-8 w-40 rounded-full border border-white/[0.1] bg-background/60 px-3 text-xs text-foreground outline-hidden focus:border-primary/50"
                />
                {newColName.trim() ? (
                  <button
                    type="submit"
                    aria-label="Créer la collection"
                    className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </form>
            </div>

            {Object.keys(extras.tagsByAnime).length > 0 ? (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-1">
                <Tag className="mr-1 h-3.5 w-3.5 shrink-0 text-primary" />
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className={cn(
                    "h-7 shrink-0 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                    selectedTag === null
                      ? "border-primary bg-primary/20 text-foreground"
                      : "border-white/[0.09] bg-background/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  Tous les tags
                </button>
                {ANIME_TAG_OPTIONS.map((tag) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(active ? null : tag)}
                      className={cn(
                        "h-7 shrink-0 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.09] bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Alerte compacte sur une ligne pour nouveaux épisodes en cours */}
        {tab === "En cours" && !activeCollection && airingAlerts.length > 0 ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-surface/65 px-4 py-2.5 text-xs">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <BellRing className="h-3.5 w-3.5 text-primary" />
                Sorties à jour :
              </span>
              {airingAlerts.slice(0, 3).map((alert) => (
                <Link
                  key={alert.entry.animeId}
                  to="/anime/$id"
                  params={{ id: String(alert.entry.animeId) }}
                  search={{ season: undefined, episode: alert.entry.episode + 1 }}
                  className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary"
                >
                  <span className="max-w-[160px] truncate font-medium text-foreground">
                    {alert.title}
                  </span>
                  <span className="font-mono text-[11px] text-primary tabular-nums">
                    {alert.behindCount > 0
                      ? `+${alert.behindCount} ép.`
                      : alert.next
                        ? `Ép. ${alert.next.episode} (${formatAiringCountdown(alert.next.timeUntilAiring)})`
                        : ""}
                  </span>
                </Link>
              ))}
            </div>
            <Link
              to="/saison"
              search={{ mode: "personal" }}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Mon Planning
            </Link>
          </div>
        ) : null}

        {/* Contenu principal : Liste / Grille avec actions rapides +1 ép. & changement de statut */}
        {items.length === 0 ? (
          <CinemaReveal
            immediate
            className="rounded-2xl border border-white/[0.08] bg-surface p-10 text-center"
          >
            <p className="text-sm text-muted-foreground">
              {selectedTag
                ? `Aucun animé étiqueté « ${selectedTag} » ici.`
                : activeCollection
                  ? `Aucun animé dans la collection « ${activeCollection.name} ».`
                  : filterText.trim()
                    ? `Aucun animé ne correspond à « ${filterText.trim()} » dans « ${tab} ».`
                    : `Aucun animé dans « ${tab} » pour le moment.`}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/catalogue"
                className="nx-gradient-btn inline-flex h-10 items-center justify-center rounded-full px-5 text-xs font-semibold"
              >
                Parcourir le catalogue
              </Link>
              <button
                type="button"
                onClick={() => setImportExportOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-xs font-semibold text-foreground hover:bg-white/[0.08]"
              >
                Importer depuis AniList / MAL
              </button>
            </div>
          </CinemaReveal>
        ) : viewMode === "list" ? (
          <div className="space-y-2">
            {items.map((entry) => {
              const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
              const pct = Math.min(100, Math.round((entry.episode / total) * 100));
              const note = notesMap[String(entry.animeId)];
              const isBusy = busyAnimeId === entry.animeId;
              return (
                <div
                  key={entry.animeId}
                  className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-surface p-3 transition-colors hover:border-white/[0.16] sm:flex-row sm:items-center"
                >
                  <Link
                    to="/anime/$id"
                    params={{ id: String(entry.animeId) }}
                    search={{ season: undefined, episode: entry.episode || undefined }}
                    className="flex min-w-0 flex-1 items-center gap-3.5"
                  >
                    {entry.coverImage ? (
                      <img
                        src={entry.coverImage}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="h-14 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-serif text-base font-medium text-foreground hover:text-primary">
                          {entry.title}
                        </p>
                        {note?.rating ? (
                          <span className="font-mono text-[11px] font-semibold text-primary tabular-nums">
                            ★ {note.rating}/10
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          Ép. {entry.episode}/{total} ({pct}%)
                        </span>
                      </div>
                    </div>
                  </Link>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        isBusy || (entry.totalEpisodes > 0 && entry.episode >= entry.totalEpisodes)
                      }
                      onClick={() => void handleQuickPlusOne(entry)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-primary/40 bg-primary/15 px-3 font-mono text-xs font-semibold text-foreground transition-colors hover:bg-primary/25 disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3 text-primary" />1 ép.
                    </button>
                    <select
                      aria-label={`Changer le statut de ${entry.title}`}
                      value={entry.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleQuickStatusChange(entry, e.target.value as WatchStatus)
                      }
                      className="h-8 rounded-lg border border-white/[0.12] bg-background/80 px-2.5 text-xs font-medium text-foreground outline-hidden focus:border-primary"
                    >
                      {TABS.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>
                          {statusOption}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="anime-grid">
            {items.map((entry) => {
              const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
              const pct = total > 0 ? Math.min(100, Math.round((entry.episode / total) * 100)) : 0;
              const isBusy = busyAnimeId === entry.animeId;
              return (
                <div key={entry.animeId} className="flex flex-col gap-1.5">
                  <AnimeCard
                    media={entryToMedia(entry)}
                    {...(tab === "En cours" || activeCollection
                      ? {
                          progress: {
                            label: `Ép. ${entry.episode}`,
                            sub: `${entry.episode} / ${total}`,
                            pct,
                          },
                        }
                      : {})}
                  />
                  <div className="flex items-center gap-1.5 px-0.5">
                    <button
                      type="button"
                      disabled={
                        isBusy || (entry.totalEpisodes > 0 && entry.episode >= entry.totalEpisodes)
                      }
                      onClick={() => void handleQuickPlusOne(entry)}
                      title="Incrémenter d'un épisode"
                      className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.1] bg-surface px-2 font-mono text-[11px] font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3 text-primary" />1
                    </button>
                    <select
                      aria-label={`Statut de ${entry.title}`}
                      value={entry.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleQuickStatusChange(entry, e.target.value as WatchStatus)
                      }
                      className="h-7 min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-surface px-2 text-[11px] text-muted-foreground outline-hidden focus:border-primary focus:text-foreground"
                    >
                      {TABS.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>
                          {statusOption}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ImportExportModal open={importExportOpen} onClose={() => setImportExportOpen(false)} />
    </div>
  );
}
