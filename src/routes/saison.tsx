import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  Play,
  Search,
  Shuffle,
  Star,
} from "lucide-react";
import {
  browseQuery,
  cleanDescription,
  currentSeason,
  FORMAT_LABELS,
  formatAiringCountdown,
  genreLabel,
  mediaByIdsQuery,
  scoreOf,
  SEASON_LABELS,
  titleOf,
  type Media,
  type Season,
} from "@/lib/anilist";
import { generateAiringIcs } from "@/lib/nocturia-tools";
import { useProfile } from "@/lib/profiles";
import { PageHeader, ErrorNote } from "@/components/nocturia/PageHeader";
import { GlassSelect } from "@/components/nocturia/GlassSelect";
import { AnimeGrid } from "@/components/nocturia/AnimeCard";
import { Pagination } from "@/components/nocturia/Pagination";
import { CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { buildPublicPageHead } from "@/lib/seo";
import { useTV } from "@/lib/tv-context";
import { TVSeasonView } from "@/components/tv/views/TVSeasonAndPopularViews";
import { cn } from "@/lib/utils";

const SEASONS = Object.keys(SEASON_LABELS) as Season[];
const WEEKDAYS = [
  { idx: 1, label: "Lundi", short: "Lun" },
  { idx: 2, label: "Mardi", short: "Mar" },
  { idx: 3, label: "Mercredi", short: "Mer" },
  { idx: 4, label: "Jeudi", short: "Jeu" },
  { idx: 5, label: "Vendredi", short: "Ven" },
  { idx: 6, label: "Samedi", short: "Sam" },
  { idx: 0, label: "Dimanche", short: "Dim" },
] as const;

interface SaisonSearch {
  season?: Season | undefined;
  year?: number | undefined;
  page?: number | undefined;
  mode?: "grid" | "calendar" | "personal" | undefined;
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
    if (s["mode"] === "grid" || s["mode"] === "calendar" || s["mode"] === "personal") {
      out.mode = s["mode"];
    }
    return out;
  },
  head: () =>
    buildPublicPageHead({
      title: "Animés de la saison & Calendrier — Nocturia",
      description:
        "Toutes les sorties animées de l'hiver, du printemps, de l'été et de l'automne avec calendrier par jour de diffusion sur Nocturia.",
      path: "/saison",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Saison", path: "/saison" },
      ],
    }),
  component: SaisonRoute,
});

function SaisonRoute() {
  const { isTVMode } = useTV();
  if (isTVMode) return <TVSeasonView />;
  return <Saison />;
}

function shiftSeason(
  season: Season,
  year: number,
  delta: -1 | 1,
): { season: Season; year: number } {
  const idx = SEASONS.indexOf(season);
  const nextIdx = idx + delta;
  if (nextIdx < 0) return { season: SEASONS[SEASONS.length - 1]!, year: year - 1 };
  if (nextIdx >= SEASONS.length) return { season: SEASONS[0]!, year: year + 1 };
  return { season: SEASONS[nextIdx]!, year };
}

function Saison() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const routerNavigate = useNavigate();
  const now = currentSeason();
  const season = search.season ?? now.season;
  const year = search.year ?? now.year;
  const page = search.page ?? 1;
  const years = Array.from({ length: 30 }, (_, i) => String(now.year + 1 - i));

  const { watchList } = useProfile();
  const [viewMode, setViewMode] = useState<"grid" | "calendar" | "personal">(search.mode ?? "grid");
  const [localQuery, setLocalQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<"ALL" | "TV" | "MOVIE" | "ONA">("ALL");
  const [sortBy, setSortBy] = useState<"POPULARITY" | "SCORE" | "AIRING">("POPULARITY");
  const [selectedDay, setSelectedDay] = useState<number | "ALL">("ALL");

  useEffect(() => {
    if (search.mode) setViewMode(search.mode);
  }, [search.mode]);

  const watchingEntries = useMemo(
    () => watchList.filter((e) => e.status === "En cours"),
    [watchList],
  );
  const watchingIds = useMemo(() => watchingEntries.map((e) => e.animeId), [watchingEntries]);

  const { data, isLoading, isError, error } = useQuery(
    browseQuery({ season, year, page, perPage: 36 }),
  );
  const personalMediaQuery = useQuery(mediaByIdsQuery(watchingIds, "saison-personal"));

  const isCurrentSeason = season === now.season && year === now.year;
  const [todayIdx, setTodayIdx] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const d = new Date();
    setTodayIdx(d.getDay());
    setNowMs(d.getTime());
  }, []);

  const filteredMedia = useMemo(() => {
    const items = [...(data?.media ?? [])];
    const q = localQuery.trim().toLowerCase();
    const filtered = items.filter((m) => {
      if (formatFilter !== "ALL" && m.format !== formatFilter) return false;
      if (q) {
        const hay =
          `${titleOf(m)} ${m.title.romaji ?? ""} ${m.title.english ?? ""} ${m.genres.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "SCORE") {
      filtered.sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
    } else if (sortBy === "AIRING") {
      filtered.sort(
        (a, b) =>
          (a.nextAiringEpisode?.timeUntilAiring ?? Number.MAX_SAFE_INTEGER) -
          (b.nextAiringEpisode?.timeUntilAiring ?? Number.MAX_SAFE_INTEGER),
      );
    }
    return filtered;
  }, [data?.media, formatFilter, localQuery, sortBy]);

  const seasonStats = useMemo(() => {
    const list = data?.media ?? [];
    const scored = list.filter((m) => typeof m.averageScore === "number" && m.averageScore > 0);
    const avgScore =
      scored.length > 0
        ? (scored.reduce((acc, m) => acc + (m.averageScore ?? 0), 0) / scored.length / 10).toFixed(
            1,
          )
        : "—";
    const genreCounts = new Map<string, number>();
    for (const m of list) {
      for (const g of m.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }
    const topGenre = [...genreCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const airingCount = list.filter((m) => Boolean(m.nextAiringEpisode?.timeUntilAiring)).length;
    return {
      total: data?.pageInfo.total ?? list.length,
      avgScore,
      topGenre: topGenre ? genreLabel(topGenre) : "—",
      airingCount,
    };
  }, [data]);

  // Regroupement par jour de la semaine pour le Calendrier hebdo
  const byWeekday = useMemo(() => {
    const map = new Map<number, Media[]>();
    for (const day of WEEKDAYS) map.set(day.idx, []);
    if (nowMs === null) return map;
    for (const m of filteredMedia) {
      const sec = m.nextAiringEpisode?.timeUntilAiring;
      if (!sec || sec <= 0) continue;
      const airDate = new Date(nowMs + sec * 1000);
      const dayIdx = airDate.getDay();
      map.get(dayIdx)?.push(m);
    }
    for (const [, list] of map) {
      list.sort(
        (a, b) =>
          (a.nextAiringEpisode?.timeUntilAiring ?? 0) - (b.nextAiringEpisode?.timeUntilAiring ?? 0),
      );
    }
    return map;
  }, [filteredMedia, nowMs]);

  const personalItems = useMemo(() => {
    const mediaById = new Map<number, Media>();
    for (const m of personalMediaQuery.data ?? []) {
      mediaById.set(m.id, m);
    }
    return watchingEntries.map((entry) => {
      const media = mediaById.get(entry.animeId) ?? null;
      const nextAiring =
        media?.nextAiringEpisode &&
        typeof media.nextAiringEpisode.timeUntilAiring === "number" &&
        media.nextAiringEpisode.timeUntilAiring > 0
          ? media.nextAiringEpisode
          : null;
      const latestAiredEp = nextAiring
        ? Math.max(0, nextAiring.episode - 1)
        : media?.status === "FINISHED" && typeof media.episodes === "number"
          ? media.episodes
          : entry.episode;
      const behindCount = Math.max(0, latestAiredEp - entry.episode);
      const totalEps = media?.episodes ?? (entry.totalEpisodes > 0 ? entry.totalEpisodes : null);
      return {
        entry,
        media,
        title: media ? titleOf(media) : entry.title,
        coverImage:
          media?.coverImage.large ?? media?.coverImage.extraLarge ?? entry.coverImage ?? "",
        nextAiring,
        latestAiredEp,
        behindCount,
        totalEps,
      };
    });
  }, [personalMediaQuery.data, watchingEntries]);

  const personalBehind = useMemo(
    () => personalItems.filter((it) => it.behindCount > 0),
    [personalItems],
  );

  const personalByWeekday = useMemo(() => {
    const map = new Map<number, typeof personalItems>();
    for (const day of WEEKDAYS) map.set(day.idx, []);
    if (nowMs === null) return map;
    for (const item of personalItems) {
      const sec = item.nextAiring?.timeUntilAiring;
      if (!sec || sec <= 0) continue;
      const airDate = new Date(nowMs + sec * 1000);
      map.get(airDate.getDay())?.push(item);
    }
    for (const [, list] of map) {
      list.sort(
        (a, b) => (a.nextAiring?.timeUntilAiring ?? 0) - (b.nextAiring?.timeUntilAiring ?? 0),
      );
    }
    return map;
  }, [nowMs, personalItems]);

  const personalUnscheduled = useMemo(
    () => personalItems.filter((it) => !it.nextAiring),
    [personalItems],
  );

  const handleSeasonSurprise = () => {
    const list = filteredMedia.length > 0 ? filteredMedia : (data?.media ?? []);
    if (list.length === 0) return;
    const pick = list[Math.floor(Math.random() * list.length)]!;
    void routerNavigate({
      to: "/anime/$id",
      params: { id: String(pick.id) },
      search: { season: undefined, episode: undefined },
    });
  };

  const goShift = (delta: -1 | 1) => {
    const target = shiftSeason(season, year, delta);
    void navigate({
      to: ".",
      search: { season: target.season, year: target.year, page: undefined },
    });
  };

  const lead =
    page === 1 && !localQuery && formatFilter === "ALL" && sortBy === "POPULARITY"
      ? filteredMedia[0]
      : undefined;
  const rest = lead ? filteredMedia.slice(1) : filteredMedia;

  return (
    <div className="pb-16">
      <PageHeader eyebrow="Programmation" title={`${SEASON_LABELS[season]} ${year}`}>
        Toutes les sorties de la saison, le calendrier hebdomadaire des épisodes et le meilleur du
        moment.
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        {/* Barre principale : Précédente / Saisons / Suivante / Année */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goShift(-1)}
              aria-label="Saison précédente"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-surface text-foreground transition-colors hover:border-primary/40 hover:bg-primary/14 sm:h-11 sm:w-11"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div
              role="tablist"
              aria-label="Saison"
              className="no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto rounded-full border border-white/[0.09] bg-[#111116]/90 p-1 backdrop-blur-md sm:gap-1 sm:p-1.5 lg:flex-none"
            >
              {SEASONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={s === season}
                  onClick={() =>
                    navigate({
                      to: ".",
                      search: (prev) => ({ ...prev, season: s, page: undefined }),
                    })
                  }
                  className={cn(
                    "h-8 flex-1 whitespace-nowrap rounded-full px-2 text-[11px] font-semibold transition-colors sm:h-9 sm:flex-none sm:px-4 sm:text-sm",
                    s === season
                      ? "bg-primary text-primary-foreground shadow-[0_6px_18px_-8px_var(--primary)]"
                      : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
                  )}
                >
                  {SEASON_LABELS[s]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => goShift(1)}
              aria-label="Saison suivante"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-surface text-foreground transition-colors hover:border-primary/40 hover:bg-primary/14 sm:h-11 sm:w-11"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!isCurrentSeason ? (
              <button
                type="button"
                onClick={() =>
                  navigate({
                    to: ".",
                    search: { season: now.season, year: now.year, page: undefined },
                  })
                }
                className="hidden h-10 shrink-0 whitespace-nowrap rounded-full border border-primary/35 bg-primary/14 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-primary/25 sm:inline-flex sm:items-center"
              >
                Saison actuelle
              </button>
            ) : null}
          </div>

          <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {/* Switch Grille / Calendrier / Mon Planning */}
            <div className="inline-flex shrink-0 flex-nowrap rounded-full border border-white/[0.1] bg-surface p-1">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors",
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
                onClick={() => setViewMode("calendar")}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors",
                  viewMode === "calendar"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Calendrier
              </button>
              <button
                type="button"
                onClick={() => setViewMode("personal")}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors",
                  viewMode === "personal"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <BellRing className="h-3.5 w-3.5" />
                Mon Planning
                {watchingEntries.length > 0 ? (
                  <span className="ml-0.5 rounded-full bg-black/25 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                    {watchingEntries.length}
                  </span>
                ) : null}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const baseNow = nowMs ?? Date.now();
                const airingItems =
                  viewMode === "personal"
                    ? personalItems.flatMap((it) => {
                        if (!it.nextAiring) return [];
                        return [
                          {
                            id: it.entry.animeId,
                            title: it.title,
                            episode: it.nextAiring.episode,
                            airingAtMs: baseNow + it.nextAiring.timeUntilAiring * 1000,
                            durationMinutes: 24,
                            url:
                              typeof window !== "undefined"
                                ? `${window.location.origin}/anime/${it.entry.animeId}`
                                : undefined,
                          },
                        ];
                      })
                    : filteredMedia.flatMap((m) => {
                        const next = m.nextAiringEpisode;
                        if (
                          !next ||
                          typeof next.timeUntilAiring !== "number" ||
                          next.timeUntilAiring <= 0
                        )
                          return [];
                        return [
                          {
                            id: m.id,
                            title: titleOf(m),
                            episode: next.episode,
                            airingAtMs: baseNow + next.timeUntilAiring * 1000,
                            durationMinutes: 24,
                            url:
                              typeof window !== "undefined"
                                ? `${window.location.origin}/anime/${m.id}`
                                : undefined,
                          },
                        ];
                      });
                if (airingItems.length === 0) return;
                const icsLabel =
                  viewMode === "personal"
                    ? "Nocturia — Mon Planning perso"
                    : `Nocturia — ${SEASON_LABELS[season]} ${year}`;
                const ics = generateAiringIcs(airingItems, icsLabel, baseNow);
                const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download =
                  viewMode === "personal"
                    ? "nocturia-mon-planning.ics"
                    : `nocturia-${season.toLowerCase()}-${year}.ics`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              disabled={
                viewMode === "personal"
                  ? personalItems.every((it) => !it.nextAiring)
                  : seasonStats.airingCount === 0
              }
              title="Exporter les prochaines sorties dans Google Calendar ou Apple Calendrier"
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/[0.1] bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/14 disabled:opacity-40"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-primary" />
              {viewMode === "personal" ? "Export .ics perso" : "Export .ics"}
            </button>

            <GlassSelect
              label="Année"
              className="w-32"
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
        </div>

        {/* Bandeau Stats de la saison + Surprise de la saison */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/[0.08] bg-surface/80 px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <span>
              <strong className="font-mono text-sm text-foreground tabular-nums">
                {seasonStats.total}
              </strong>{" "}
              <span className="text-muted-foreground">titres</span>
            </span>
            <span>
              <strong className="font-mono text-sm text-primary tabular-nums">
                {seasonStats.avgScore}
              </strong>{" "}
              <span className="text-muted-foreground">note moyenne</span>
            </span>
            <span>
              <strong className="text-foreground">{seasonStats.topGenre}</strong>{" "}
              <span className="text-muted-foreground">genre #1</span>
            </span>
            {seasonStats.airingCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                <strong className="font-mono text-foreground tabular-nums">
                  {seasonStats.airingCount}
                </strong>{" "}
                en diffusion hebdo
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={!data?.media.length}
            onClick={handleSeasonSurprise}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/18 disabled:opacity-40"
          >
            <Shuffle className="h-3.5 w-3.5 text-primary" />
            Surprise de la saison
          </button>
        </div>

        {/* Filtres rapides : Recherche locale, Format, Tri */}
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Filtrer dans cette saison…"
              aria-label="Filtrer dans cette saison"
              className="h-10 w-full rounded-full border border-white/[0.1] bg-surface pl-10 pr-4 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/75 focus:border-primary/50"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "TV", "MOVIE", "ONA"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={cn(
                  "h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                  formatFilter === fmt
                    ? "border-primary bg-primary/20 text-foreground"
                    : "border-white/[0.09] bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {fmt === "ALL" ? "Tous formats" : (FORMAT_LABELS[fmt] ?? fmt)}
              </button>
            ))}

            <div className="ml-1 inline-flex rounded-full border border-white/[0.09] bg-surface p-0.5">
              {(
                [
                  { id: "POPULARITY", label: "Populaire" },
                  { id: "SCORE", label: "Note" },
                  { id: "AIRING", label: "Prochain ép." },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={cn(
                    "h-8 rounded-full px-3 text-[11px] font-semibold transition-colors",
                    sortBy === s.id
                      ? "bg-white/[0.12] text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mode Mon Planning Personnel */}
        {viewMode === "personal" ? (
          <div className="space-y-6">
            {watchingEntries.length === 0 ? (
              <div className="rounded-3xl border border-white/[0.08] bg-surface px-6 py-14 text-center">
                <p className="font-serif text-xl text-foreground">
                  Aucun animé « En cours » dans ta liste
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Ajoute tes séries en cours de visionnage pour suivre leurs prochains épisodes, les
                  comptes à rebours et tes épisodes à rattraper.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <Link
                    to="/catalogue"
                    className="nx-gradient-btn inline-flex h-10 items-center rounded-full px-5 text-xs font-semibold"
                  >
                    Explorer le catalogue
                  </Link>
                  <Link
                    to="/ma-liste"
                    className="inline-flex h-10 items-center rounded-full border border-white/[0.12] bg-white/[0.05] px-5 text-xs font-semibold text-foreground hover:bg-white/[0.1]"
                  >
                    Voir Ma Liste
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Alertes Nouveaux épisodes / À rattraper */}
                {personalBehind.length > 0 ? (
                  <section className="rounded-3xl border border-primary/35 bg-primary/10 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <BellRing className="h-4 w-4 text-primary" />
                        <h2 className="font-serif text-xl font-medium text-foreground">
                          Épisodes disponibles à rattraper ({personalBehind.length})
                        </h2>
                      </div>
                      <span className="font-mono text-xs text-primary tabular-nums">
                        Mis à jour via AniList
                      </span>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {personalBehind.map((item) => (
                        <Link
                          key={item.entry.animeId}
                          to="/anime/$id"
                          params={{ id: String(item.entry.animeId) }}
                          search={{ season: undefined, episode: item.entry.episode + 1 }}
                          className="group flex items-center gap-3.5 rounded-2xl border border-primary/30 bg-background/70 p-3 transition-colors hover:border-primary/60"
                        >
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="h-20 w-14 shrink-0 rounded-xl object-cover"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <span className="inline-block rounded-full bg-primary px-2 py-0.5 font-mono text-[10px] font-semibold text-primary-foreground tabular-nums">
                              +{item.behindCount} ép. dispo{item.behindCount > 1 ? "s" : ""}
                            </span>
                            <p className="mt-1 line-clamp-1 text-sm font-semibold text-foreground group-hover:text-primary">
                              {item.title}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                              Vu : Ép. {item.entry.episode} · Dispo : Ép. {item.latestAiredEp}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Tu es à jour sur tous tes animés « En cours » !
                  </div>
                )}

                {/* Calendrier hebdomadaire filtré sur En cours */}
                {personalMediaQuery.isLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-28 animate-pulse rounded-2xl border border-white/[0.08] bg-surface"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {WEEKDAYS.map((day) => {
                      const list = personalByWeekday.get(day.idx) ?? [];
                      if (list.length === 0) return null;
                      return (
                        <section
                          key={day.idx}
                          className="rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <h2 className="font-serif text-xl font-medium text-foreground">
                                {day.label}
                              </h2>
                              {day.idx === todayIdx ? (
                                <span className="rounded-full bg-primary/20 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                                  Aujourd&apos;hui
                                </span>
                              ) : null}
                            </div>
                            <span className="font-mono text-xs text-muted-foreground tabular-nums">
                              {list.length} série{list.length > 1 ? "s" : ""} suivie
                              {list.length > 1 ? "s" : ""}
                            </span>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {list.map((item) => (
                              <Link
                                key={item.entry.animeId}
                                to="/anime/$id"
                                params={{ id: String(item.entry.animeId) }}
                                search={{
                                  season: undefined,
                                  episode: item.entry.episode || undefined,
                                }}
                                className="group flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-background/55 p-3 transition-all hover:border-primary/45 hover:bg-primary/10"
                              >
                                {item.coverImage ? (
                                  <img
                                    src={item.coverImage}
                                    alt={item.title}
                                    referrerPolicy="no-referrer"
                                    className="h-20 w-14 shrink-0 rounded-xl object-cover"
                                  />
                                ) : null}
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 text-sm font-semibold text-foreground group-hover:text-primary">
                                    {item.title}
                                  </p>
                                  <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-primary tabular-nums">
                                    <Clock className="h-3 w-3" />
                                    Ép. {item.nextAiring?.episode} ·{" "}
                                    {formatAiringCountdown(item.nextAiring?.timeUntilAiring)}
                                  </p>
                                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                                    Ta progression : Ép. {item.entry.episode}
                                    {item.totalEps ? `/${item.totalEps}` : ""}
                                  </p>
                                </div>
                              </Link>
                            ))}
                          </div>
                        </section>
                      );
                    })}

                    {personalUnscheduled.length > 0 ? (
                      <section className="rounded-3xl border border-white/[0.08] bg-surface/80 p-5 sm:p-6">
                        <h2 className="font-serif text-lg font-medium text-foreground">
                          Autres séries « En cours » (diffusion terminée ou horaire non annoncé)
                        </h2>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {personalUnscheduled.map((item) => (
                            <Link
                              key={item.entry.animeId}
                              to="/anime/$id"
                              params={{ id: String(item.entry.animeId) }}
                              search={{
                                season: undefined,
                                episode: item.entry.episode || undefined,
                              }}
                              className="group flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-background/55 p-3 transition-colors hover:border-primary/45"
                            >
                              {item.coverImage ? (
                                <img
                                  src={item.coverImage}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="h-16 w-12 shrink-0 rounded-xl object-cover"
                                />
                              ) : null}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                                  {item.title}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                                  Ép. {item.entry.episode}
                                  {item.totalEps ? `/${item.totalEps}` : ""}
                                </p>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </section>
                    ) : null}
                  </div>
                )}
              </>
            )}
          </div>
        ) : /* Mode Calendrier Hebdomadaire */
        viewMode === "calendar" ? (
          <div className="space-y-6">
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedDay("ALL")}
                className={cn(
                  "h-9 shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors",
                  selectedDay === "ALL"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-white/[0.1] bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                Toute la semaine
              </button>
              {WEEKDAYS.map((day) => {
                const count = byWeekday.get(day.idx)?.length ?? 0;
                const isToday = day.idx === todayIdx;
                return (
                  <button
                    key={day.idx}
                    type="button"
                    onClick={() => setSelectedDay(day.idx)}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors",
                      selectedDay === day.idx
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-white/[0.1] bg-surface text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{day.label}</span>
                    {isToday ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> : null}
                    <span className="font-mono text-[10px] opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>

            {seasonStats.airingCount === 0 && !isLoading ? (
              <div className="rounded-3xl border border-white/[0.08] bg-surface px-6 py-14 text-center">
                <p className="font-serif text-xl text-foreground">
                  Aucun horaire de diffusion actif pour {SEASON_LABELS[season]} {year}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Le calendrier hebdomadaire affiche les séries actuellement en cours de diffusion.
                </p>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className="nx-gradient-btn mt-5 h-10 rounded-full px-5 text-xs font-semibold"
                >
                  Revenir à la vue grille
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {WEEKDAYS.filter((d) => selectedDay === "ALL" || selectedDay === d.idx).map(
                  (day) => {
                    const list = byWeekday.get(day.idx) ?? [];
                    if (list.length === 0 && selectedDay === "ALL") return null;
                    return (
                      <section
                        key={day.idx}
                        className="rounded-3xl border border-white/[0.09] bg-surface p-5 sm:p-6"
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <h2 className="font-serif text-xl font-medium text-foreground">
                              {day.label}
                            </h2>
                            {day.idx === todayIdx ? (
                              <span className="rounded-full bg-primary/20 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                                Aujourd'hui
                              </span>
                            ) : null}
                          </div>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {list.length} épisode{list.length > 1 ? "s" : ""}
                          </span>
                        </div>

                        {list.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            Aucune sortie prévue ce jour-là sur cette page.
                          </p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {list.map((m) => (
                              <Link
                                key={m.id}
                                to="/anime/$id"
                                params={{ id: String(m.id) }}
                                search={{ season: undefined, episode: undefined }}
                                className="group flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-background/55 p-3 transition-all hover:border-primary/45 hover:bg-primary/10"
                              >
                                <img
                                  src={m.coverImage.large ?? m.coverImage.extraLarge ?? ""}
                                  alt={titleOf(m)}
                                  className="h-20 w-14 shrink-0 rounded-xl object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 text-sm font-semibold text-foreground group-hover:text-primary">
                                    {titleOf(m)}
                                  </p>
                                  <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-primary tabular-nums">
                                    <Clock className="h-3 w-3" />
                                    Ép. {m.nextAiringEpisode?.episode} ·{" "}
                                    {formatAiringCountdown(m.nextAiringEpisode?.timeUntilAiring)}
                                  </p>
                                  {scoreOf(m) ? (
                                    <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                                      <Star className="h-3 w-3 fill-primary text-primary" />
                                      {scoreOf(m)}
                                    </p>
                                  ) : null}
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  },
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Coup de projecteur #1 de la saison */}
            {lead ? (
              <CinemaReveal immediate className="mb-10">
                <Link
                  to="/anime/$id"
                  params={{ id: String(lead.id) }}
                  search={{ season: undefined, episode: undefined }}
                  className="group relative block overflow-hidden rounded-3xl border border-white/[0.1] bg-surface"
                >
                  <img
                    src={lead.bannerImage ?? lead.coverImage.extraLarge ?? ""}
                    alt={titleOf(lead)}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/70 to-[#08080a]/20 lg:bg-gradient-to-r lg:from-[#08080a]/95 lg:via-[#08080a]/65 lg:to-transparent" />
                  <div className="relative z-10 flex flex-col justify-end p-6 sm:p-8 lg:min-h-[300px] lg:max-w-2xl lg:p-10">
                    <p className="font-mono text-[11px] tracking-[0.14em] text-primary uppercase tabular-nums">
                      En tête · {SEASON_LABELS[season]} {year}
                    </p>
                    <h2 className="mt-2 font-serif text-2xl font-medium leading-tight text-foreground sm:text-4xl">
                      {titleOf(lead)}
                    </h2>
                    <p className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground tabular-nums">
                      {scoreOf(lead) ? (
                        <span className="inline-flex items-center gap-1 text-foreground">
                          <Star className="h-3 w-3 fill-primary text-primary" />
                          {scoreOf(lead)}
                        </span>
                      ) : null}
                      {lead.genres.slice(0, 3).map((g) => (
                        <span key={g}>· {genreLabel(g)}</span>
                      ))}
                    </p>
                    <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-foreground/80">
                      {cleanDescription(lead.description)}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Voir la fiche
                    </span>
                  </div>
                </Link>
              </CinemaReveal>
            ) : null}

            {isError ? (
              <ErrorNote message={error.message} />
            ) : data && filteredMedia.length === 0 ? (
              <div className="rounded-3xl border border-white/[0.08] bg-surface py-16 text-center text-sm text-muted-foreground">
                Aucun animé ne correspond à ce filtre dans {SEASON_LABELS[season]} {year}.
              </div>
            ) : (
              <AnimeGrid items={rest} loading={isLoading} />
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
          </>
        )}
      </div>
    </div>
  );
}
