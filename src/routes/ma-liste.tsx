import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpDown, LayoutGrid, List, Play, Plus, Search, Shuffle, X } from "lucide-react";
import type { Media } from "@/lib/anilist";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { ImportExportModal } from "@/components/nocturia/ImportExportModal";
import { useProfile, type WatchListEntry, type WatchStatus } from "@/lib/profiles";
import { useThemePreferences } from "@/lib/theme";
import { buildAnimeAtmosphericPalette } from "@/lib/anime-palette";
import { resolveSettingsAccentHex } from "@/lib/settings-cinema";
import { buildAnimeSlugParam, buildNoIndexHead } from "@/lib/seo";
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
      description: "Tes animés en cours, à voir, terminés et favoris sur Nocturia.",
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
  const [tab, setTab] = useState<Tab>("En cours");
  const [filterText, setFilterText] = useState("");
  const [sortBy, setSortBy] = useState<SortMode>("recent");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [picked, setPicked] = useState<WatchListEntry | null>(null);
  const [busyAnimeId, setBusyAnimeId] = useState<number | null>(null);

  const { activeProfile, watchList, updateWatchEntry } = useProfile();
  const { preferences } = useThemePreferences();

  const isLightTheme = preferences.theme === "kaze";
  const accentHex = resolveSettingsAccentHex(preferences.theme, preferences.customAccent);
  const atmospheric = useMemo(() => buildAnimeAtmosphericPalette(accentHex), [accentHex]);

  const stats = useMemo(() => {
    const totalEpisodes = watchList.reduce((acc, item) => acc + Math.max(0, item.episode), 0);
    const hours = Math.round((totalEpisodes * 24) / 60);
    return { total: watchList.length, totalEpisodes, hours };
  }, [watchList]);

  const items = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const filtered = watchList.filter((e) => {
      if (e.status !== tab) return false;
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
  }, [filterText, sortBy, tab, watchList]);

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

  return (
    <div
      data-testid="ma-liste-page"
      className="relative isolate min-h-screen overflow-x-clip pb-28"
      style={isLightTheme ? undefined : { background: atmospheric.pageGradient }}
    >
      {/* Atmosphère cinéma dynamique alignée sur Accueil, Catalogue et Paramètres */}
      {!isLightTheme ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -top-32 left-[-8%] h-[600px] w-[760px] rounded-full blur-[140px]"
            style={{ background: atmospheric.topGlowRgba }}
          />
          <div
            className="absolute top-[18%] right-[-8%] h-[540px] w-[620px] rounded-full blur-[150px]"
            style={{ background: atmospheric.midGlowRgba }}
          />
          <div
            className="absolute bottom-[-8%] left-[22%] h-[500px] w-[720px] rounded-full blur-[160px]"
            style={{ background: atmospheric.bottomGlowRgba }}
          />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background via-background/70 to-transparent" />
        </div>
      ) : null}

      {!activeProfile ? (
        <div className="mx-auto flex min-h-[78svh] max-w-[1440px] items-center justify-center px-4 pt-24 sm:px-8 lg:px-10">
          <CinemaReveal
            immediate
            className={cn(
              "w-full max-w-md rounded-[26px] border p-8 text-center backdrop-blur-xl",
              isLightTheme
                ? "border-black/10 bg-white/80"
                : "border-white/14 bg-white/[0.05] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
            )}
          >
            <h1
              className={cn(
                "font-display text-3xl font-bold tracking-[-0.03em]",
                isLightTheme ? "text-foreground" : "text-white",
              )}
            >
              Ma Liste
            </h1>
            <p
              className={cn(
                "mt-2.5 text-sm",
                isLightTheme ? "text-muted-foreground" : "text-white/68",
              )}
            >
              Choisis un profil pour retrouver ta liste.
            </p>
            <Link
              to="/profils"
              className={cn(
                "mt-7 inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-sm font-semibold transition-all active:scale-[0.98]",
                isLightTheme
                  ? "bg-foreground text-background hover:bg-foreground/90"
                  : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
              )}
            >
              Choisir un profil
            </Link>
          </CinemaReveal>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1440px] px-4 pt-28 sm:px-8 sm:pt-32 lg:px-10">
          {/* En-tête épuré */}
          <header className="flex flex-col gap-5 pb-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1
                className={cn(
                  "font-display text-4xl font-bold leading-[1.03] tracking-[-0.03em] sm:text-5xl lg:text-[54px]",
                  isLightTheme ? "text-foreground" : "text-white",
                )}
              >
                Ma Liste
              </h1>
              <p
                className={cn(
                  "mt-3 font-mono text-xs tabular-nums",
                  isLightTheme ? "text-muted-foreground" : "text-white/62",
                )}
              >
                {activeProfile.name} · {stats.total} {stats.total > 1 ? "animés" : "animé"} ·{" "}
                {stats.totalEpisodes} ép. · ~{stats.hours}h
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {watchList.length > 0 ? (
                <button
                  type="button"
                  onClick={handlePickForMe}
                  className={cn(
                    "inline-flex h-11 items-center gap-2 rounded-full px-5 text-xs font-semibold transition-all active:scale-[0.97]",
                    isLightTheme
                      ? "bg-foreground text-background hover:bg-foreground/90"
                      : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)] hover:bg-white",
                  )}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Hasard</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setImportExportOpen(true)}
                data-testid="open-import-export"
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-full border px-5 text-xs font-medium backdrop-blur-md transition-all active:scale-[0.97]",
                  isLightTheme
                    ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                    : "border-white/16 bg-white/[0.06] text-white/88 hover:border-white/32 hover:bg-white/[0.12] hover:text-white",
                )}
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span>Importer / Exporter</span>
              </button>
            </div>
          </header>

          {/* Suggestion aléatoire compacte (uniquement après clic sur Hasard) */}
          {picked ? (
            <div
              className={cn(
                "mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border px-5 py-3.5 backdrop-blur-xl",
                isLightTheme ? "border-black/10 bg-white/80" : "border-white/16 bg-white/[0.06]",
              )}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                {picked.coverImage ? (
                  <img
                    src={picked.coverImage}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-12 w-9 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                  />
                ) : null}
                <div className="min-w-0">
                  <p
                    className={cn(
                      "truncate font-display text-base font-semibold",
                      isLightTheme ? "text-foreground" : "text-white",
                    )}
                  >
                    {picked.title}
                  </p>
                  <p
                    className={cn(
                      "font-mono text-xs tabular-nums",
                      isLightTheme ? "text-muted-foreground" : "text-white/58",
                    )}
                  >
                    Ép. {picked.episode}
                    {picked.totalEpisodes > 0 ? ` / ${picked.totalEpisodes}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/anime/$id"
                  params={{ id: buildAnimeSlugParam(picked.animeId, picked.title) }}
                  search={{ season: undefined, episode: picked.episode || undefined }}
                  className={cn(
                    "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all",
                    isLightTheme
                      ? "bg-foreground text-background"
                      : "bg-[#f5f0e6] text-[#111318] hover:bg-white",
                  )}
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Regarder</span>
                </Link>
                <button
                  type="button"
                  onClick={handlePickForMe}
                  className={cn(
                    "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors",
                    isLightTheme
                      ? "border-black/12 bg-black/[0.04] text-foreground"
                      : "border-white/16 bg-white/[0.06] text-white/88 hover:bg-white/[0.12]",
                  )}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Autre</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPicked(null)}
                  aria-label="Fermer"
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-full border transition-colors",
                    isLightTheme
                      ? "border-black/10 text-muted-foreground hover:text-foreground"
                      : "border-white/14 bg-white/[0.05] text-white/70 hover:text-white",
                  )}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Onglets statuts + recherche et tri */}
          <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="tablist"
              aria-label="Statut de la liste"
              className="no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto pb-0.5"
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
                      "inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-5 text-xs transition-all active:scale-[0.97]",
                      active
                        ? isLightTheme
                          ? "bg-foreground font-semibold text-background"
                          : "bg-[#f5f0e6] font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)]"
                        : isLightTheme
                          ? "border border-black/10 bg-black/[0.04] font-medium text-foreground/80 hover:bg-black/[0.08]"
                          : "border border-white/14 bg-white/[0.06] font-medium text-white/80 backdrop-blur-md hover:border-white/30 hover:bg-white/[0.12] hover:text-white",
                    )}
                  >
                    <span>{t}</span>
                    {count > 0 ? (
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">{count}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {watchList.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
                  <Search
                    className={cn(
                      "pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2",
                      isLightTheme ? "text-muted-foreground" : "text-white/55",
                    )}
                  />
                  <input
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Rechercher…"
                    aria-label="Rechercher dans ma liste"
                    className={cn(
                      "h-11 w-full rounded-full border pl-11 pr-9 text-xs outline-hidden transition-colors backdrop-blur-xl",
                      isLightTheme
                        ? "border-black/12 bg-white/80 text-foreground placeholder:text-muted-foreground focus:border-foreground/40"
                        : "border-white/16 bg-[#0c0f18]/65 text-white placeholder:text-white/48 focus:border-white/38",
                    )}
                  />
                  {filterText ? (
                    <button
                      type="button"
                      onClick={() => setFilterText("")}
                      aria-label="Effacer la recherche"
                      className={cn(
                        "absolute right-3 top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full transition-colors",
                        isLightTheme
                          ? "text-muted-foreground hover:text-foreground"
                          : "text-white/60 hover:text-white",
                      )}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <div
                  className={cn(
                    "inline-flex items-center rounded-full border p-1 backdrop-blur-md",
                    isLightTheme
                      ? "border-black/10 bg-black/[0.04]"
                      : "border-white/14 bg-white/[0.05]",
                  )}
                >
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
                        "h-9 rounded-full px-3.5 text-xs transition-colors",
                        sortBy === mode
                          ? isLightTheme
                            ? "bg-foreground font-semibold text-background"
                            : "bg-white/[0.16] font-semibold text-white"
                          : isLightTheme
                            ? "font-medium text-muted-foreground hover:text-foreground"
                            : "font-medium text-white/65 hover:text-white",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === "grid" ? "list" : "grid"))}
                  aria-label={viewMode === "grid" ? "Passer en vue liste" : "Passer en vue grille"}
                  className={cn(
                    "grid h-11 w-11 place-items-center rounded-full border backdrop-blur-md transition-colors",
                    isLightTheme
                      ? "border-black/10 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                      : "border-white/14 bg-white/[0.06] text-white/80 hover:border-white/30 hover:bg-white/[0.12] hover:text-white",
                  )}
                >
                  {viewMode === "grid" ? (
                    <List className="h-4 w-4" />
                  ) : (
                    <LayoutGrid className="h-4 w-4" />
                  )}
                </button>
              </div>
            ) : null}
          </div>

          {/* Contenu principal */}
          {items.length === 0 ? (
            <CinemaReveal
              immediate
              className={cn(
                "rounded-[26px] border p-10 text-center backdrop-blur-xl sm:p-14",
                isLightTheme
                  ? "border-black/10 bg-white/75"
                  : "border-white/11 bg-white/[0.045] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
              )}
            >
              <p
                className={cn("text-sm", isLightTheme ? "text-muted-foreground" : "text-white/68")}
              >
                {filterText.trim()
                  ? `Aucun résultat pour « ${filterText.trim()} ».`
                  : `Aucun animé dans « ${tab} ».`}
              </p>
              <div className="mt-6 flex justify-center">
                <Link
                  to="/catalogue"
                  className={cn(
                    "inline-flex h-11 items-center justify-center rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.97]",
                    isLightTheme
                      ? "bg-foreground text-background hover:bg-foreground/90"
                      : "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white",
                  )}
                >
                  Parcourir le catalogue
                </Link>
              </div>
            </CinemaReveal>
          ) : viewMode === "list" ? (
            <div
              className={cn(
                "overflow-hidden rounded-[26px] border backdrop-blur-xl divide-y",
                isLightTheme
                  ? "border-black/10 bg-white/75 divide-black/[0.07]"
                  : "border-white/11 bg-white/[0.045] divide-white/[0.08] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.72)]",
              )}
            >
              {items.map((entry) => {
                const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                const pct = Math.min(100, Math.round((entry.episode / total) * 100));
                const isBusy = busyAnimeId === entry.animeId;
                return (
                  <div
                    key={entry.animeId}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-white/[0.03] sm:flex-row sm:items-center sm:px-6"
                  >
                    <Link
                      to="/anime/$id"
                      params={{ id: buildAnimeSlugParam(entry.animeId, entry.title) }}
                      search={{ season: undefined, episode: entry.episode || undefined }}
                      className="flex min-w-0 flex-1 items-center gap-4"
                    >
                      {entry.coverImage ? (
                        <img
                          src={entry.coverImage}
                          alt={entry.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/12"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate font-display text-sm font-semibold tracking-tight",
                            isLightTheme ? "text-foreground" : "text-white",
                          )}
                        >
                          {entry.title}
                        </p>
                        <div className="mt-2 flex items-center gap-3">
                          <div className="h-1.5 max-w-[200px] flex-1 overflow-hidden rounded-full bg-white/12">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span
                            className={cn(
                              "font-mono text-xs tabular-nums",
                              isLightTheme ? "text-muted-foreground" : "text-white/58",
                            )}
                          >
                            Ép. {entry.episode}/{total}
                          </span>
                        </div>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          (entry.totalEpisodes > 0 && entry.episode >= entry.totalEpisodes)
                        }
                        onClick={() => void handleQuickPlusOne(entry)}
                        className={cn(
                          "inline-flex h-9 items-center gap-1 rounded-full border px-3.5 font-mono text-xs font-semibold transition-colors disabled:opacity-40",
                          isLightTheme
                            ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                            : "border-white/16 bg-white/[0.07] text-white hover:border-white/32 hover:bg-white/[0.14]",
                        )}
                      >
                        <Plus className="h-3 w-3" />
                        <span>1 ép.</span>
                      </button>
                      <select
                        aria-label={`Changer le statut de ${entry.title}`}
                        value={entry.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleQuickStatusChange(entry, e.target.value as WatchStatus)
                        }
                        className={cn(
                          "h-9 rounded-full border px-3.5 text-xs font-medium outline-hidden transition-colors",
                          isLightTheme
                            ? "border-black/12 bg-white text-foreground"
                            : "border-white/16 bg-[#0d1018]/90 text-white/90 focus:border-white/38",
                        )}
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
              {items.map((entry, idx) => {
                const total = entry.totalEpisodes > 0 ? entry.totalEpisodes : 12;
                const pct =
                  total > 0 ? Math.min(100, Math.round((entry.episode / total) * 100)) : 0;
                const isBusy = busyAnimeId === entry.animeId;
                return (
                  <div key={entry.animeId} className="flex flex-col gap-2">
                    <AnimeCard
                      media={entryToMedia(entry)}
                      staggerIndex={idx}
                      staggerMode="grid"
                      {...(tab === "En cours"
                        ? {
                            progress: {
                              label: `Ép. ${entry.episode}`,
                              sub: `${entry.episode} / ${total}`,
                              pct,
                            },
                          }
                        : {})}
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          (entry.totalEpisodes > 0 && entry.episode >= entry.totalEpisodes)
                        }
                        onClick={() => void handleQuickPlusOne(entry)}
                        title="Épisode suivant"
                        className={cn(
                          "inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border px-2.5 font-mono text-[11px] font-semibold transition-colors disabled:opacity-40",
                          isLightTheme
                            ? "border-black/12 bg-black/[0.04] text-foreground hover:bg-black/[0.08]"
                            : "border-white/14 bg-white/[0.06] text-white/90 hover:border-white/30 hover:bg-white/[0.12]",
                        )}
                      >
                        <Plus className="h-3 w-3" />1
                      </button>
                      <select
                        aria-label={`Statut de ${entry.title}`}
                        value={entry.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleQuickStatusChange(entry, e.target.value as WatchStatus)
                        }
                        className={cn(
                          "h-8 min-w-0 flex-1 rounded-full border px-2.5 text-[11px] font-medium outline-hidden transition-colors",
                          isLightTheme
                            ? "border-black/12 bg-white text-foreground"
                            : "border-white/14 bg-[#0d1018]/80 text-white/80 focus:border-white/35 focus:text-white",
                        )}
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
      )}

      <ImportExportModal open={importExportOpen} onClose={() => setImportExportOpen(false)} />
    </div>
  );
}
