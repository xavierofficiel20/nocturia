import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  CalendarDays,
  Check,
  Clock,
  Copy,
  Download,
  Folder,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Play,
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
import { useProfile, type WatchListEntry } from "@/lib/profiles";
import { useAllAnimeNotes } from "@/lib/anime-notes";
import {
  ANIME_TAG_OPTIONS,
  createCollection,
  deleteCollection,
  setYearlyGoalEpisodes,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import { decodeCollectionShare, encodeCollectionShare } from "@/lib/nocturia-share";
import { exportWatchListCsv, exportWatchListMarkdown } from "@/lib/nocturia-tools";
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
  head: () => ({
    meta: [
      { title: "Ma Liste — Nocturia" },
      {
        name: "description",
        content:
          "Tes animés en cours, à voir, terminés, favoris, collections et objectif annuel au même endroit.",
      },
      { property: "og:title", content: "Ma Liste — Nocturia" },
      { property: "og:description", content: "Ta liste d'animés, collections et favoris." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MaListe,
});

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
  const [copiedExport, setCopiedExport] = useState(false);
  const [copiedColId, setCopiedColId] = useState<string | null>(null);
  const [picked, setPicked] = useState<WatchListEntry | null>(null);
  const { activeProfile, watchList } = useProfile();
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

  const handleCopyListText = async () => {
    const lines = [
      `Ma Liste Nocturia (${watchList.length} animés · ${stats.totalEpisodes} épisodes vus)`,
      ...watchList.map(
        (e) => `• ${e.title} [${e.status}] — Ép. ${e.episode}/${e.totalEpisodes || "?"}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedExport(true);
      window.setTimeout(() => setCopiedExport(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(watchList, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nocturia-ma-liste.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const csv = exportWatchListCsv(watchList);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nocturia-ma-liste.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    const md = exportWatchListMarkdown(watchList);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nocturia-ma-liste.md";
    link.click();
    URL.revokeObjectURL(url);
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
    }
    void navigate({ search: {}, replace: true });
  };

  if (!activeProfile) {
    return (
      <div className="flex min-h-[80svh] items-center justify-center px-4 pt-20 sm:px-6">
        <CinemaReveal
          immediate
          className="w-full max-w-md rounded-3xl border border-white/[0.1] bg-surface p-8 text-center"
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
        Votre bibliothèque personnelle — séries en cours, collections, tags et objectif de l'année.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Résumé chiffré + Objectif annuel + Actions */}
        {watchList.length > 0 ? (
          <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="flex flex-col justify-between gap-4 rounded-3xl border border-white/[0.08] bg-surface/85 p-5">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <span>
                  <strong className="font-mono text-base font-semibold text-foreground tabular-nums">
                    {stats.total}
                  </strong>{" "}
                  animés
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-base font-semibold text-foreground tabular-nums">
                    {stats.totalEpisodes}
                  </strong>{" "}
                  épisodes vus
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-base font-semibold text-foreground tabular-nums">
                    ~{stats.hours}h
                  </strong>{" "}
                  de visionnage
                </span>
                {stats.avgPersonalRating ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                      <strong className="font-mono text-base font-semibold text-foreground tabular-nums">
                        {stats.avgPersonalRating}
                      </strong>{" "}
                      moyenne perso
                    </span>
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePickForMe}
                  className="nx-gradient-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Choisis pour moi
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyListText()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground hover:bg-white/[0.09]"
                >
                  {copiedExport ? (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedExport ? "Copiée" : "Copier"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground hover:bg-white/[0.09]"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground hover:bg-white/[0.09]"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-foreground hover:bg-white/[0.09]"
                >
                  <Download className="h-3.5 w-3.5" />
                  MD
                </button>
                <Link
                  to="/outils"
                  search={{ tab: "tierlist" }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-primary/35 bg-primary/14 px-4 text-xs font-semibold text-foreground hover:bg-primary/22"
                >
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  Tier List
                </Link>
              </div>
            </div>

            {/* Objectif annuel d'épisodes */}
            <div className="rounded-3xl border border-white/[0.08] bg-surface/85 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Target className="h-4 w-4 text-primary" />
                  Objectif {new Date().getFullYear()}
                </span>
                <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                  {stats.totalEpisodes} / {extras.yearlyGoalEpisodes} ép. ({goalPct}%)
                </span>
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-muted-foreground">Cible :</span>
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
          </div>
        ) : null}

        {/* Résultat de la roulette Ma Liste */}
        {picked ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-primary/35 bg-primary/12 p-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-3.5">
              {picked.coverImage ? (
                <img
                  src={picked.coverImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-14 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                />
              ) : null}
              <div className="min-w-0">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary">
                  Sélection aléatoire dans ta liste
                </p>
                <p className="mt-0.5 truncate font-serif text-lg font-medium text-foreground">
                  {picked.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/anime/$id"
                params={{ id: String(picked.animeId) }}
                search={{
                  season: undefined,
                  episode: picked.episode || undefined,
                }}
                className="nx-gradient-btn inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Regarder
              </Link>
              <button
                type="button"
                onClick={handlePickForMe}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.12]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Autre
              </button>
              <button
                type="button"
                onClick={() => setPicked(null)}
                aria-label="Fermer la suggestion"
                className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Bannière d'import d'une collection partagée (?importCol=...) */}
        {sharedImportCol ? (
          <div className="mb-6 rounded-3xl border border-primary/40 bg-primary/14 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary">
                  Collection partagée
                  {sharedImportCol.author ? ` par ${sharedImportCol.author}` : ""}
                </p>
                <h2 className="mt-0.5 truncate font-serif text-xl font-medium text-foreground">
                  {sharedImportCol.name} ({sharedImportCol.animeIds.length} animés)
                </h2>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {(sharedColMediaQuery.data && sharedColMediaQuery.data.length > 0
                    ? sharedColMediaQuery.data.slice(0, 6).map((m) => ({
                        id: m.id,
                        title: titleOf(m),
                        coverImage: m.coverImage.large ?? m.coverImage.extraLarge ?? "",
                      }))
                    : (sharedImportCol.items ?? []).slice(0, 6)
                  ).map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-background/60 px-2.5 py-1 text-[11px] text-foreground"
                    >
                      {item.coverImage ? (
                        <img
                          src={item.coverImage}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 rounded-full object-cover"
                        />
                      ) : null}
                      <span className="max-w-[140px] truncate">{item.title}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCloneSharedCollection}
                  className="nx-gradient-btn inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Cloner dans mes collections
                </button>
                <button
                  type="button"
                  onClick={() => void navigate({ search: {}, replace: true })}
                  aria-label="Ignorer la collection partagée"
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Aperçu rapide Prochaines sorties & Nouveaux épisodes (onglet En cours) */}
        {tab === "En cours" && !activeCollection && airingAlerts.length > 0 ? (
          <div className="mb-6 rounded-3xl border border-white/[0.09] bg-surface/85 p-4 sm:px-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                <BellRing className="h-4 w-4 text-primary" />
                Prochaines sorties &amp; Nouveaux épisodes
              </span>
              <Link
                to="/saison"
                search={{ mode: "personal" }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Ouvrir Mon Planning →
              </Link>
            </div>
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {airingAlerts.slice(0, 6).map((alert) => (
                <Link
                  key={alert.entry.animeId}
                  to="/anime/$id"
                  params={{ id: String(alert.entry.animeId) }}
                  search={{ season: undefined, episode: alert.entry.episode + 1 }}
                  className="flex min-w-[230px] shrink-0 items-center gap-3 rounded-2xl border border-white/[0.08] bg-background/60 p-2.5 transition-colors hover:border-primary/45"
                >
                  {alert.coverImage ? (
                    <img
                      src={alert.coverImage}
                      alt={alert.title}
                      referrerPolicy="no-referrer"
                      className="h-14 w-10 shrink-0 rounded-lg object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{alert.title}</p>
                    {alert.behindCount > 0 ? (
                      <p className="mt-0.5 font-mono text-[11px] font-semibold text-primary tabular-nums">
                        +{alert.behindCount} ép. dispo (Ép. {alert.latestAired})
                      </p>
                    ) : alert.next ? (
                      <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                        <Clock className="h-3 w-3 text-primary" />
                        Ép. {alert.next.episode} ·{" "}
                        {formatAiringCountdown(alert.next.timeUntilAiring)}
                      </p>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {/* Collections personnalisées */}
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Folder className="h-3.5 w-3.5 text-primary" />
            Collections :
          </span>
          <button
            type="button"
            onClick={() => setSelectedCollectionId(null)}
            className={cn(
              "h-8 rounded-full border px-3.5 text-xs font-semibold transition-colors",
              selectedCollectionId === null
                ? "border-primary bg-primary/20 text-foreground"
                : "border-white/[0.1] bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            Par statut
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
                      : "border-white/[0.1] bg-surface text-muted-foreground hover:text-foreground",
                  )}
                >
                  {col.name}
                  <span className="font-mono text-[10px] opacity-75">({col.animeIds.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareCollection(col)}
                  aria-label={`Partager la collection ${col.name}`}
                  title={copiedCol ? "Lien copié !" : "Copier le lien de partage"}
                  className={cn(
                    "grid h-8 w-7 place-items-center border border-r-0 text-muted-foreground hover:text-primary",
                    active ? "border-primary bg-primary/20" : "border-white/[0.1] bg-surface",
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
                    active ? "border-primary bg-primary/20" : "border-white/[0.1] bg-surface",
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
              className="h-8 w-40 rounded-full border border-white/[0.1] bg-surface px-3 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/70 focus:border-primary/50"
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

        {/* Barre d'onglets + recherche + tri + Vue Grille/Liste */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {!activeCollection ? (
            <div
              role="tablist"
              className="no-scrollbar inline-flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-white/[0.09] bg-surface/90 p-1.5 backdrop-blur-md"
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
                      "h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t}
                    {count > 0 ? (
                      <span className="ml-2 font-mono text-xs opacity-80 tabular-nums">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/14 px-4 py-2 text-xs font-semibold text-foreground">
              <Folder className="h-4 w-4 text-primary" />
              Collection : {activeCollection.name} ({items.length})
            </div>
          )}

          {watchList.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filtrer ma liste…"
                  aria-label="Filtrer ma liste"
                  className="h-10 w-full rounded-full border border-white/[0.1] bg-surface pl-10 pr-4 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/75 focus:border-primary/50"
                />
              </div>
              <div className="inline-flex rounded-full border border-white/[0.09] bg-surface p-1">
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
                      "h-8 rounded-full px-3 text-xs font-medium transition-colors",
                      sortBy === mode
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-full border border-white/[0.09] bg-surface p-1">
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

        {/* Filtre par tag personnel */}
        {Object.keys(extras.tagsByAnime).length > 0 ? (
          <div className="no-scrollbar mb-7 flex items-center gap-1.5 overflow-x-auto pb-1">
            <Tag className="mr-1 h-3.5 w-3.5 shrink-0 text-primary" />
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className={cn(
                "h-7 shrink-0 rounded-full border px-3 text-[11px] font-semibold transition-colors",
                selectedTag === null
                  ? "border-primary bg-primary/20 text-foreground"
                  : "border-white/[0.09] bg-surface text-muted-foreground hover:text-foreground",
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
                      : "border-white/[0.09] bg-surface text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        ) : null}

        {items.length === 0 ? (
          <CinemaReveal
            immediate
            className="rounded-3xl border border-white/[0.08] bg-surface p-10 text-center"
          >
            <p className="text-sm text-muted-foreground">
              {selectedTag
                ? `Aucun animé étiqueté « ${selectedTag} » ici.`
                : activeCollection
                  ? `Aucun animé de ta liste dans la collection « ${activeCollection.name} ». Ajoutes-en depuis une fiche animé !`
                  : filterText.trim()
                    ? `Aucun animé ne correspond à « ${filterText.trim()} » dans « ${tab} ».`
                    : `Aucun animé dans « ${tab} » pour le moment.`}
            </p>
            <Link
              to="/catalogue"
              className="nx-gradient-btn mt-6 inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-semibold"
            >
              Parcourir le catalogue
            </Link>
          </CinemaReveal>
        ) : viewMode === "list" ? (
          <div className="space-y-2.5">
            {items.map((entry) => {
              const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
              const pct = Math.min(100, Math.round((entry.episode / total) * 100));
              const note = notesMap[String(entry.animeId)];
              const tags = extras.tagsByAnime[String(entry.animeId)] ?? [];
              return (
                <Link
                  key={entry.animeId}
                  to="/anime/$id"
                  params={{ id: String(entry.animeId) }}
                  search={{ season: undefined, episode: entry.episode || undefined }}
                  className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-surface p-3 transition-colors hover:border-primary/45 hover:bg-surface/95"
                >
                  {entry.coverImage ? (
                    <img
                      src={entry.coverImage}
                      alt={entry.title}
                      className="h-16 w-12 shrink-0 rounded-xl object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-serif text-base font-medium text-foreground group-hover:text-primary">
                        {entry.title}
                      </p>
                      {note?.rating ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/18 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          {note.rating}/10
                        </span>
                      ) : null}
                      {tags.slice(0, 2).map((tg) => (
                        <span
                          key={tg}
                          className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-muted-foreground"
                        >
                          {tg}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 max-w-xs flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        Ép. {entry.episode}/{total} ({pct}%)
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="anime-grid">
            {items.map((entry) => {
              const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
              const pct = total > 0 ? Math.round((entry.episode / total) * 100) : 0;
              return tab === "En cours" ? (
                <AnimeCard
                  key={entry.animeId}
                  media={entryToMedia(entry)}
                  progress={{
                    label: `Ép. ${entry.episode}`,
                    sub: `${entry.episode} / ${total}`,
                    pct,
                  }}
                />
              ) : (
                <AnimeCard key={entry.animeId} media={entryToMedia(entry)} />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
