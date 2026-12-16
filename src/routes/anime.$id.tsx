import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  Eye,
  FileText,
  FolderPlus,
  Heart,
  Minus,
  Play,
  Plus,
  Scale,
  Share2,
  Star,
  Tag,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  animeQuery,
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  formatAiringCountdown,
  SEASON_LABELS,
  STATUS_LABELS,
  titleOf,
  type MediaDetail,
} from "@/lib/anilist";
import AnimePlayer from "@/components/nocturia/AnimePlayer";
import { AnimeAiPanel } from "@/components/nocturia/AnimeAiPanel";
import { AnimeIntelPanel } from "@/components/nocturia/AnimeIntelPanel";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { CommunityReviewsPanel } from "@/components/nocturia/CommunityReviewsPanel";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { CinemaAmbientBlur, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import { setTrailerMuted, trailerEmbedUrl, trailerProvider } from "@/lib/trailers";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { useAnimeNote } from "@/lib/anime-notes";
import {
  ANIME_TAG_OPTIONS,
  addEpisodeMoment,
  createCollection,
  openComparatorModal,
  recordRecentlyViewed,
  removeEpisodeMoment,
  toggleAnimeInCollection,
  toggleAnimeTag,
  toggleCompareAnime,
  useNocturiaExtras,
} from "@/lib/nocturia-extras";
import {
  buildAnimeDetailHead,
  buildNoIndexHead,
  parseAnimeIdParam,
  SITE_NAME,
  type AnimeSeoSummary,
} from "@/lib/seo";
import { fetchAnimeSeoSummary } from "@/lib/seo-fetch";
import { BlockedContentNotice } from "@/components/nocturia/BlockedContentNotice";
import { BLOCKED_ADULT_ANIME_IDS, isBlockedAdultAnime } from "@/lib/content-safety";
import { useTV } from "@/lib/tv-context";
import { TVAnimeDetailView } from "@/components/tv/views/TVAnimeDetailView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/anime/$id")({
  loader: async ({ params }) => {
    const id = parseAnimeIdParam(params.id);
    if (!id) throw notFound();
    if (BLOCKED_ADULT_ANIME_IDS.has(id)) {
      return { id, seo: null, isBlocked: true };
    }
    const seo = typeof window === "undefined" ? await fetchAnimeSeoSummary(id) : null;
    if (seo?.isBlocked) {
      return { id, seo: null, isBlocked: true };
    }
    return { id, seo, isBlocked: false };
  },
  head: ({ loaderData, params }) => {
    if (loaderData?.isBlocked) {
      return buildNoIndexHead({
        title: `Contenu bloqué — ${SITE_NAME}`,
        description: "Ce contenu n'est pas autorisé sur Nocturia.",
      });
    }
    const id = loaderData?.id ?? parseAnimeIdParam(params.id) ?? 0;
    return buildAnimeDetailHead(id, loaderData?.seo ?? null);
  },
  component: AnimePage,
  errorComponent: () => (
    <div className="pt-32">
      <div className="mx-auto max-w-3xl px-5">
        <ErrorNote />
      </div>
    </div>
  ),
  notFoundComponent: NotFoundAnime,
});

function NotFoundAnime() {
  return (
    <div className="mx-auto max-w-xl px-5 pt-40 text-center">
      <h1 className="font-serif text-3xl font-medium">Animé introuvable</h1>
      <p className="mt-2 text-muted-foreground">Cet animé n'existe pas ou n'est plus disponible.</p>
      <Link
        to="/catalogue"
        className="nx-gradient-btn mt-6 inline-block rounded-full px-6 py-3 text-sm font-semibold"
      >
        Parcourir le catalogue
      </Link>
    </div>
  );
}

const TABS = [
  "Épisodes",
  "Musiques & Infos",
  "Personnages",
  "Recommandations",
  "Mon avis",
  "Analyse",
] as const;
type Tab = (typeof TABS)[number];

function AnimeSeoInitialView({ seo }: { seo: AnimeSeoSummary }) {
  const primaryTitle =
    seo.title.english || seo.title.romaji || seo.title.native || `Animé #${seo.id}`;
  const year = seo.seasonYear ?? seo.startYear;
  const synopsis = cleanDescription(seo.description);
  const poster = seo.coverImage ?? "";
  const backdrop = seo.bannerImage ?? seo.coverImage ?? "";

  return (
    <article className="nx-hero-stage relative isolate overflow-hidden bg-background pb-16 pt-28 lg:pt-32">
      {backdrop ? (
        <div className="nx-hero-backdrop pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
          <img
            src={backdrop}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/55 via-background/85 to-background" />
          <div className="nx-hero-scrim-bottom absolute inset-x-0 bottom-0 h-44" />
        </div>
      ) : null}

      <div className="relative z-10 mx-auto grid max-w-[1440px] gap-8 px-4 sm:px-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-end lg:gap-12 lg:px-10">
        {poster ? (
          <div className="mx-auto w-44 overflow-hidden rounded-xl border border-white/[0.14] bg-surface shadow-2xl lg:mx-0 lg:w-full">
            <img
              src={poster}
              alt={primaryTitle}
              referrerPolicy="no-referrer"
              className="aspect-[2/3] w-full object-cover"
            />
          </div>
        ) : null}

        <div className="min-w-0 text-center lg:text-left">
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {[
              seo.averageScore ? `★ ${(seo.averageScore / 10).toFixed(1)}` : null,
              seo.status ? (STATUS_LABELS[seo.status] ?? seo.status) : null,
              seo.episodes ? `${seo.episodes} épisodes` : null,
              year,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <h1 className="mt-3 font-serif text-3xl font-medium leading-[1.05] text-foreground lg:text-5xl">
            {primaryTitle}
          </h1>
          {seo.title.native && seo.title.native !== primaryTitle ? (
            <p className="mt-2 font-mono text-xs text-muted-foreground">{seo.title.native}</p>
          ) : null}
          {synopsis ? (
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-foreground/82 lg:text-[15px]">
              {synopsis}
            </p>
          ) : null}
          <dl className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-2 border-y border-white/[0.09] py-3.5 lg:justify-start">
            {seo.studio ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Studio
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground">{seo.studio}</dd>
              </div>
            ) : null}
            {year ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Année
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground tabular-nums">{year}</dd>
              </div>
            ) : null}
            {seo.format ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Format
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground">
                  {FORMAT_LABELS[seo.format] ?? seo.format}
                </dd>
              </div>
            ) : null}
            {seo.genres.length > 0 ? (
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Genres
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-foreground">
                  {seo.genres.join(", ")}
                </dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-6 flex flex-wrap justify-center gap-3 text-xs text-muted-foreground lg:justify-start">
            <Link
              to="/catalogue"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Parcourir le catalogue d'animés
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/saison" className="underline-offset-4 hover:text-foreground hover:underline">
              Animés de la saison
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              to="/populaires"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Top animés populaires
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function AnimePage() {
  const { id, seo, isBlocked: loaderBlocked } = Route.useLoaderData();
  const { isTVMode } = useTV();
  const { data, isLoading, isError, error } = useQuery({
    ...animeQuery(id),
    enabled: !loaderBlocked,
  });
  if (loaderBlocked) return <BlockedContentNotice variant="page" animeId={id} />;
  if (isLoading) {
    if (seo && !seo.isBlocked && !isTVMode) return <AnimeSeoInitialView seo={seo} />;
    return <div className="h-[72vh] animate-pulse bg-surface" />;
  }
  if (isError)
    return (
      <div className="mx-auto max-w-3xl px-5 pt-32">
        <ErrorNote message={error.message} />
      </div>
    );
  if (!data) return <NotFoundAnime />;
  if (data.isBlocked || isBlockedAdultAnime(data)) {
    return <BlockedContentNotice variant="page" animeId={data.id} />;
  }
  if (isTVMode) return <TVAnimeDetailView key={data.id} media={data} />;
  return <AnimeView key={data.id} media={data} />;
}

function AnimeView({ media }: { media: MediaDetail }) {
  const { preferences } = useThemePreferences();
  const {
    activeProfileId,
    watchList,
    watchHistory,
    isWatchHistoryReady,
    addToWatchList,
    removeFromWatchList,
    updateWatchEntry,
  } = useProfile();
  const [tab, setTab] = useState<Tab>("Épisodes");
  const [lang, setLang] = useState<"VOSTFR" | "VF">(preferences.defaultLanguage);
  const [muted, setMuted] = useState(preferences.mutedByDefault);
  const [showTrailer, setShowTrailer] = useState(false);
  const [revealSynopsis, setRevealSynopsis] = useState(false);
  const [shared, setShared] = useState(false);
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [bingePerDay, setBingePerDay] = useState<2 | 3 | 5>(3);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [momentEp, setMomentEp] = useState("1");
  const [momentText, setMomentText] = useState("");
  const extras = useNocturiaExtras();
  const {
    rating: myRating,
    note: myNote,
    setRating: setMyRating,
    setNote: setMyNote,
  } = useAnimeNote(media.id);
  const hideSynopsis = preferences.spoilerFree && !revealSynopsis;

  useEffect(() => {
    if (!preferences.showAnimeIntel && tab === "Musiques & Infos") {
      setTab("Épisodes");
    }
  }, [preferences.showAnimeIntel, tab]);
  const trailerFrame = useRef<HTMLIFrameElement>(null);
  const playerSectionRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const scrollToPlayerRef = useRef(false);

  const handleAnalyzeClick = () => {
    setTab("Analyse");
    window.requestAnimationFrame(() => {
      tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const provider = trailerProvider(media.trailer?.site);
  const trailerUrl = preferences.dataSaver
    ? null
    : trailerEmbedUrl(media.trailer, preferences.mutedByDefault);
  const fallbackImage = media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large;
  const posterImage = media.coverImage.extraLarge ?? media.coverImage.large ?? "";
  const total = episodeCount(media);
  const title = titleOf(media, preferences.titleFormat);
  const airingCountdown = formatAiringCountdown(media.nextAiringEpisode?.timeUntilAiring);

  useEffect(() => {
    if (typeof document !== "undefined" && title) {
      document.title = `${title} en VOSTFR & VF — ${SITE_NAME}`;
    }
  }, [title]);

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `${title} — Nocturia`, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    } catch {
      // ignore user cancel
    }
  };

  const listEntry = useMemo(
    () => watchList.find((item) => Number(item.animeId) === Number(media.id)),
    [watchList, media.id],
  );
  const historyProgress = useMemo(
    () => watchHistory.find((item) => Number(item.animeId) === Number(media.id)) ?? null,
    [watchHistory, media.id],
  );
  const inList = Boolean(listEntry);
  const fav = Boolean(listEntry?.isFavorite);
  const isCompared = extras.compareItems.some((item) => item.id === media.id);
  const animeTags = extras.tagsByAnime[String(media.id)] ?? [];
  const animeMoments = extras.momentsByAnime[String(media.id)] ?? [];

  // Enregistre automatiquement dans "Récemment consultés"
  useEffect(() => {
    recordRecentlyViewed({
      id: media.id,
      title,
      coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
      score: media.averageScore,
      year: media.seasonYear ?? media.startDate?.year ?? null,
    });
  }, [
    media.averageScore,
    media.coverImage.extraLarge,
    media.coverImage.large,
    media.id,
    media.seasonYear,
    media.startDate?.year,
    title,
  ]);

  const handleToggleCompare = () => {
    const added = toggleCompareAnime({
      id: media.id,
      title,
      coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
      score: media.averageScore,
      episodes: total,
      year: media.seasonYear ?? media.startDate?.year ?? null,
      format: media.format,
      popularity: media.popularity,
      studio: media.studios?.nodes[0]?.name ?? null,
      genres: media.genres,
    });
    if (added && extras.compareItems.length >= 1) {
      openComparatorModal();
    }
  };

  const handleCopyTitle = async () => {
    try {
      await navigator.clipboard.writeText(title);
      setCopiedTitle(true);
      window.setTimeout(() => setCopiedTitle(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleEpisodeStep = async (delta: -1 | 1) => {
    if (!activeProfileId || !listEntry) return;
    const nextEp = Math.max(1, Math.min(total || 999, (listEntry.episode || 1) + delta));
    const nextStatus = nextEp >= total && total > 0 ? "Terminés" : "En cours";
    await updateWatchEntry(media.id, { episode: nextEp, status: nextStatus });
  };

  const perEpisodeMin = media.duration && media.duration > 0 ? media.duration : 24;
  const totalMinutes = total * perEpisodeMin;
  const bingeHours = Math.floor(totalMinutes / 60);
  const bingeMins = totalMinutes % 60;
  const bingeDays = Math.max(1, Math.ceil(total / bingePerDay));

  useEffect(() => {
    setLang(preferences.defaultLanguage);
  }, [preferences.defaultLanguage]);

  useEffect(() => {
    setMuted(preferences.mutedByDefault);
  }, [preferences.mutedByDefault]);

  useEffect(() => {
    setShowTrailer(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (trailerUrl && preferences.backgroundTrailers && !reduce) {
      const timer = window.setTimeout(() => setShowTrailer(true), 900);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [preferences.backgroundTrailers, trailerUrl]);

  const toggleTrailerSound = () => {
    const next = !muted;
    setMuted(next);
    setTrailerMuted(trailerFrame.current, provider, next);
  };

  const handleWatchClick = () => {
    if (tab === "Épisodes" && playerSectionRef.current) {
      playerSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    scrollToPlayerRef.current = true;
    setTab("Épisodes");
  };

  useEffect(() => {
    if (tab !== "Épisodes" || !scrollToPlayerRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      playerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      scrollToPlayerRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab]);

  const studio = media.studios?.nodes[0]?.name;
  const facts = [
    studio ? { label: "Studio", value: studio } : null,
    media.season && media.seasonYear
      ? { label: "Saison", value: `${SEASON_LABELS[media.season]} ${media.seasonYear}` }
      : media.seasonYear
        ? { label: "Année", value: String(media.seasonYear) }
        : null,
    { label: "Format", value: media.format ? (FORMAT_LABELS[media.format] ?? media.format) : "TV" },
    { label: "Épisodes", value: String(total) },
    media.popularity
      ? { label: "Communauté", value: `${Math.round(media.popularity / 1000)} k` }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const handleListToggle = async () => {
    if (!activeProfileId) return;
    if (inList) {
      await removeFromWatchList(media.id);
      return;
    }
    await addToWatchList({
      animeId: media.id,
      title,
      coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
      status: "À voir",
      isFavorite: false,
      episode: 1,
      totalEpisodes: total,
      language: lang,
    });
  };

  const handleFavoriteToggle = async () => {
    if (!activeProfileId) return;
    if (!inList) {
      await addToWatchList({
        animeId: media.id,
        title,
        coverImage: media.coverImage.extraLarge ?? media.coverImage.large ?? null,
        status: "Favoris",
        isFavorite: true,
        episode: 1,
        totalEpisodes: total,
        language: lang,
      });
      return;
    }
    await updateWatchEntry(media.id, {
      isFavorite: !fav,
      status: !fav ? "Favoris" : "À voir",
    });
  };

  return (
    <div className="overflow-x-clip">
      {/* ——— EN-TÊTE MOBILE DÉDIÉ : affiche verticale immersive + boutons sous le pouce ——— */}
      <section className="nx-hero-stage relative isolate overflow-hidden bg-background pb-8 pt-16 lg:hidden">
        <div className="nx-hero-backdrop pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
          <CinemaAmbientBlur src={posterImage || fallbackImage} intensity="rich" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/50 via-background/72 to-background" />
          <div className="nx-hero-scrim-bottom pointer-events-none absolute inset-x-0 bottom-0 h-48" />
        </div>

        <CinemaReveal immediate className="relative z-10 px-4 pt-3">
          <div className="mx-auto w-44 overflow-hidden rounded-2xl border border-white/15 bg-surface shadow-[0_24px_60px_-14px_rgba(0,0,0,0.85)]">
            <img
              src={posterImage}
              alt={title}
              referrerPolicy="no-referrer"
              className="aspect-[2/3] w-full object-cover"
            />
          </div>

          <div className="mt-5 text-center">
            <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {[
                media.averageScore ? `★ ${(media.averageScore / 10).toFixed(1)}` : null,
                media.status ? (STATUS_LABELS[media.status] ?? media.status) : null,
                `${total} ép.`,
                media.seasonYear,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-medium leading-[1.08] text-balance text-foreground">
              {title}
            </h1>
            {hideSynopsis ? (
              <div className="mt-3 flex flex-col items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                <p className="line-clamp-2 select-none text-sm leading-relaxed text-foreground/60 blur-sm">
                  {cleanDescription(media.description)}
                </p>
                <button
                  type="button"
                  onClick={() => setRevealSynopsis(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.1]"
                >
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  Afficher le synopsis
                </button>
              </div>
            ) : (
              <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-foreground/78">
                {cleanDescription(media.description)}
              </p>
            )}
          </div>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={handleWatchClick}
              className="nx-gradient-btn flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold"
            >
              <Play className="h-4 w-4 fill-current" /> Regarder l'épisode
            </button>
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2">
              <button
                type="button"
                onClick={() => void handleListToggle()}
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] text-xs font-semibold text-foreground active:scale-95"
              >
                {inList ? <Check className="h-4 w-4 text-primary" /> : <Plus className="h-4 w-4" />}
                {inList ? "Dans ma liste" : "Ma Liste"}
              </button>
              <button
                type="button"
                onClick={() => void handleFavoriteToggle()}
                aria-label="Favori"
                aria-pressed={fav}
                className="grid h-11 w-11 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] active:scale-95"
              >
                <Heart className={cn("h-4 w-4", fav && "fill-primary text-primary")} />
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                aria-label="Partager cet animé"
                className="grid h-11 w-11 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-foreground active:scale-95"
              >
                {shared ? (
                  <Check className="h-4 w-4 text-primary" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleCompare}
                aria-label="Comparer cet animé"
                aria-pressed={isCompared}
                className={cn(
                  "flex h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold active:scale-95",
                  isCompared
                    ? "border-primary bg-primary/20 text-foreground"
                    : "border-white/[0.12] bg-white/[0.05] text-foreground",
                )}
              >
                <Scale className="h-3.5 w-3.5 text-primary" />
                {isCompared ? "Comparé" : "Duel"}
              </button>
            </div>
            {listEntry ? (
              <div className="flex items-center justify-between rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs">
                <span className="font-mono text-muted-foreground tabular-nums">
                  Progression : Ép. {listEntry.episode}/{total}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleEpisodeStep(-1)}
                    aria-label="Épisode précédent"
                    className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.08] text-foreground"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEpisodeStep(1)}
                    aria-label="Épisode suivant"
                    className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}
            {airingCountdown && media.nextAiringEpisode ? (
              <p className="flex items-center justify-center gap-1.5 pt-1 font-mono text-[11px] text-primary tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                Épisode {media.nextAiringEpisode.episode} dans {airingCountdown}
              </p>
            ) : null}
          </div>
        </CinemaReveal>
      </section>

      {/* ——— EN-TÊTE DESKTOP PC DÉDIÉ : salle de projection panoramique + fiche technique ——— */}
      <section className="nx-hero-stage relative isolate hidden min-h-[38rem] overflow-hidden bg-background pb-14 pt-32 lg:block">
        <div className="nx-hero-backdrop pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
          {fallbackImage ? (
            <img
              src={fallbackImage}
              alt=""
              referrerPolicy="no-referrer"
              fetchPriority="high"
              className="absolute inset-0 z-0 h-full w-full scale-110 object-cover opacity-45 blur-2xl"
            />
          ) : (
            <div className="absolute inset-0 z-0 bg-surface" />
          )}
          {showTrailer && trailerUrl ? (
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden animate-in fade-in duration-1000">
              <iframe
                ref={trailerFrame}
                title={`Bande-annonce ${title}`}
                src={trailerUrl}
                allow="autoplay; encrypted-media; picture-in-picture"
                className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-110 opacity-50"
              />
            </div>
          ) : null}
          <div className="cinema-vignette absolute inset-0 z-10" />
          <div className="nx-hero-scrim-t absolute inset-0 z-10" />
          <div className="nx-hero-scrim-r absolute inset-0 z-10" />
          <div className="nx-hero-scrim-bottom absolute inset-x-0 bottom-0 z-10 h-64" />
        </div>

        <CinemaReveal
          immediate
          className="relative z-20 mx-auto grid max-w-[1440px] grid-cols-[260px_minmax(0,1fr)] items-end gap-12 px-10"
        >
          <div className="overflow-hidden rounded-xl border border-white/[0.14] bg-surface shadow-[0_28px_70px_-18px_rgba(0,0,0,0.88)]">
            <img
              src={posterImage}
              alt={title}
              referrerPolicy="no-referrer"
              className="aspect-[2/3] w-full object-cover"
            />
          </div>

          <div className="min-w-0 pb-1">
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground tabular-nums">
              {media.averageScore ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                  {(media.averageScore / 10).toFixed(1)}
                </span>
              ) : null}
              {media.status ? (
                <>
                  {media.averageScore ? <span aria-hidden="true">/</span> : null}
                  <span className="text-primary">
                    {STATUS_LABELS[media.status] ?? media.status}
                  </span>
                </>
              ) : null}
              {media.title.native ? (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="truncate">{media.title.native}</span>
                </>
              ) : null}
              {airingCountdown && media.nextAiringEpisode ? (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="inline-flex items-center gap-1 text-primary">
                    <Clock className="h-3 w-3" />
                    Ép. {media.nextAiringEpisode.episode} dans {airingCountdown}
                  </span>
                </>
              ) : null}
            </div>

            <h1 className="mt-3 font-serif text-5xl font-medium leading-[1.03] tracking-tight text-balance text-foreground xl:text-[58px]">
              {title}
            </h1>

            {hideSynopsis ? (
              <div className="mt-5 flex max-w-3xl items-center justify-between gap-4 rounded-2xl border border-white/[0.09] bg-black/35 px-5 py-3.5 backdrop-blur-md">
                <p className="line-clamp-2 select-none text-[14px] leading-relaxed text-foreground/50 blur-[5px]">
                  {cleanDescription(media.description)}
                </p>
                <button
                  type="button"
                  onClick={() => setRevealSynopsis(true)}
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/[0.15] bg-white/[0.07] px-4 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:bg-white/[0.12]"
                >
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  Afficher le synopsis
                </button>
              </div>
            ) : (
              <p className="mt-5 line-clamp-4 max-w-3xl text-[15px] leading-relaxed text-foreground/82">
                {cleanDescription(media.description)}
              </p>
            )}

            {/* Fiche technique éditoriale tabulaire + durée totale */}
            <dl className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-2 border-y border-white/[0.09] py-3.5">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    {f.label}
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium text-foreground tabular-nums">
                    {f.value}
                  </dd>
                </div>
              ))}
              <div>
                <dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                  Durée totale
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-primary tabular-nums">
                  {bingeHours}h {String(bingeMins).padStart(2, "0")}
                </dd>
              </div>
              {listEntry ? (
                <div className="ml-auto flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/35 px-3 py-1.5 backdrop-blur-md">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    Ép. {listEntry.episode}/{total}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleEpisodeStep(-1)}
                    aria-label="Retirer un épisode"
                    className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.08] text-foreground hover:bg-white/[0.16]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEpisodeStep(1)}
                    aria-label="Ajouter un épisode"
                    className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground hover:brightness-110"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </dl>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleWatchClick}
                className="nx-gradient-btn inline-flex h-11 items-center justify-center gap-2.5 rounded-full px-6 text-sm font-semibold whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" /> Lancer la séance
              </button>
              <button
                type="button"
                onClick={() => void handleListToggle()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.15] bg-black/35 px-5 text-sm font-medium text-foreground whitespace-nowrap backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]"
              >
                {inList ? <Check className="h-4 w-4 text-primary" /> : <Plus className="h-4 w-4" />}
                {inList ? "Dans ma liste" : "Ma Liste"}
              </button>

              <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-white/[0.12] sm:block" />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleFavoriteToggle()}
                  aria-label="Favori"
                  title={fav ? "Retirer des favoris" : "Ajouter aux favoris"}
                  aria-pressed={fav}
                  className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-full border bg-black/35 backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]",
                    fav ? "border-primary/50 text-primary" : "border-white/[0.14] text-foreground",
                  )}
                >
                  <Heart className={cn("h-4 w-4", fav && "fill-primary text-primary")} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  aria-label="Partager cet animé"
                  title={shared ? "Lien copié" : "Partager"}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/[0.14] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]"
                >
                  {shared ? (
                    <Check className="h-4 w-4 text-primary" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleAnalyzeClick}
                  aria-label="Notes et analyse"
                  title="Notes & analyse"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/[0.14] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]"
                >
                  <FileText className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleCompare}
                  aria-pressed={isCompared}
                  aria-label={isCompared ? "Retirer du comparateur" : "Comparer cet animé"}
                  title={isCompared ? "Dans le comparateur" : "Comparer"}
                  className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-full border backdrop-blur-xl transition-colors",
                    isCompared
                      ? "border-primary bg-primary/20 text-primary"
                      : "border-white/[0.14] bg-black/35 text-foreground hover:border-white/30 hover:bg-white/[0.09]",
                  )}
                >
                  <Scale className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyTitle()}
                  aria-label="Copier le titre"
                  title={copiedTitle ? "Titre copié" : "Copier le titre"}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/[0.14] bg-black/35 text-foreground backdrop-blur-xl transition-colors hover:border-white/30 hover:bg-white/[0.09]"
                >
                  {copiedTitle ? (
                    <Check className="h-4 w-4 text-primary" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              {showTrailer && trailerUrl ? (
                <button
                  type="button"
                  onClick={toggleTrailerSound}
                  aria-label={
                    muted
                      ? "Activer le son de la bande-annonce"
                      : "Couper le son de la bande-annonce"
                  }
                  className="ml-auto grid h-11 w-11 place-items-center rounded-full border border-white/[0.14] bg-black/40 backdrop-blur-xl transition-colors hover:border-white/30"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              ) : null}
            </div>
          </div>
        </CinemaReveal>
      </section>

      {/* ——— ONGLETS & CONTENU (Lecteur, Personnages, Recommandations, Analyse) ——— */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10">
        <div
          role="tablist"
          ref={tabsRef}
          className="no-scrollbar flex scroll-mt-24 items-center gap-1 overflow-x-auto border-b border-white/[0.08]"
        >
          {TABS.filter((t) => t !== "Musiques & Infos" || preferences.showAnimeIntel).map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t)}
                className={cn(
                  "relative h-12 shrink-0 whitespace-nowrap px-4 text-sm font-medium transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground/85",
                )}
              >
                {t}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {tab === "Épisodes" ? (
          <div id="lecteur" ref={playerSectionRef} className="scroll-mt-24 pt-7">
            <AnimePlayer
              animeId={media.id}
              title={media.title}
              format={media.format}
              seasonYear={media.seasonYear}
              startYear={media.startDate?.year ?? null}
              synonyms={media.synonyms}
              rootAniListId={media.seriesRoot.id}
              rootSeasons={media.seriesRoot.seasons}
              rootTitle={media.seriesRoot.title}
              rootSynonyms={media.seriesRoot.synonyms}
              rootYear={media.seriesRoot.year}
              targetSeason={media.seriesRoot.targetSeason}
              coverImage={media.coverImage.extraLarge ?? media.coverImage.large ?? null}
              totalEpisodes={total}
              historyProgress={historyProgress}
              isWatchHistoryReady={isWatchHistoryReady}
            />
          </div>
        ) : null}

        {tab === "Personnages" ? (
          <div className="grid gap-3 pt-7 sm:grid-cols-2 lg:grid-cols-3">
            {media.characters.edges.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun personnage renseigné.</p>
            ) : null}
            {media.characters.edges.map((c) => {
              const va = c.voiceActors[0];
              return (
                <div
                  key={c.node.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-xl border border-white/[0.08] bg-surface p-3"
                >
                  <img
                    src={c.node.image.large ?? ""}
                    alt={c.node.name.full}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="h-16 w-12 rounded-lg object-cover ring-1 ring-white/10"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {c.node.name.full}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.role === "MAIN" ? "Principal" : "Secondaire"}
                    </p>
                    {va ? (
                      <p className="truncate text-xs text-muted-foreground/80">
                        VO · {va.name.full}
                      </p>
                    ) : null}
                  </div>
                  {va?.image.large ? (
                    <img
                      src={va.image.large}
                      alt={va.name.full}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-12 w-12 rounded-lg object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
        ) : null}

        {tab === "Recommandations" ? (
          <div className="anime-grid pt-7">
            {media.recommendations.nodes.filter((n) => n.mediaRecommendation).length === 0 ? (
              <p className="col-span-full text-sm text-muted-foreground">
                Pas encore de recommandations.
              </p>
            ) : null}
            {media.recommendations.nodes.map((n) =>
              n.mediaRecommendation ? (
                <AnimeCard key={n.mediaRecommendation.id} media={n.mediaRecommendation} />
              ) : null,
            )}
          </div>
        ) : null}

        {tab === "Mon avis" ? (
          <div className="grid gap-6 pt-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            {/* Colonne gauche : Note, Carnet & Tags personnels */}
            <div className="space-y-6">
              <div className="rounded-3xl border border-white/[0.09] bg-surface p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">Ma note personnelle</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Enregistrée automatiquement sur cet appareil et affichée sur les affiches.
                    </p>
                  </div>
                  {myRating ? (
                    <span className="font-mono text-lg font-semibold text-primary tabular-nums">
                      {myRating} / 10
                    </span>
                  ) : null}
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                    const active = myRating === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMyRating(active ? null : n)}
                        aria-pressed={active}
                        className={cn(
                          "grid h-10 w-10 place-items-center rounded-full border font-mono text-sm font-semibold tabular-nums transition-all active:scale-90",
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-[0_6px_18px_-8px_var(--primary)]"
                            : "border-white/[0.1] bg-background/50 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                        )}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6">
                  <label
                    htmlFor="anime-personal-note"
                    className="block text-sm font-semibold text-foreground"
                  >
                    Carnet de notes personnel
                  </label>
                  <textarea
                    id="anime-personal-note"
                    value={myNote}
                    onChange={(e) => setMyNote(e.target.value)}
                    rows={4}
                    placeholder="Écris ton ressenti, ton épisode préféré ou un rappel pour plus tard…"
                    className="mt-2.5 w-full resize-none rounded-2xl border border-white/[0.1] bg-background/60 p-4 text-sm text-foreground outline-hidden transition-colors placeholder:text-muted-foreground/70 focus:border-primary/50"
                  />
                  <p className="mt-2 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                    {myNote.length} / 500
                  </p>
                </div>
              </div>

              {/* Tags personnels */}
              <div className="rounded-3xl border border-white/[0.09] bg-surface p-6">
                <div className="flex items-center gap-2.5">
                  <Tag className="h-4 w-4 text-primary" />
                  <h3 className="text-base font-semibold text-foreground">Tags personnels</h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Étiquette cet animé pour le retrouver en un clic dans Ma Liste.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {ANIME_TAG_OPTIONS.map((tag) => {
                    const active = animeTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleAnimeTag(media.id, tag)}
                        aria-pressed={active}
                        className={cn(
                          "h-9 rounded-full border px-4 text-xs font-semibold transition-all active:scale-95",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-white/[0.1] bg-background/55 text-muted-foreground hover:border-white/25 hover:text-foreground",
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Colonne droite : Calculateur de Binge, Collections, Moments marquants */}
            <div className="space-y-6">
              {/* Calculateur de Binge */}
              <div className="rounded-3xl border border-white/[0.09] bg-surface p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Clock className="h-4 w-4 text-primary" />
                    Calculateur de Binge
                  </span>
                  <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                    {bingeHours}h {String(bingeMins).padStart(2, "0")} au total
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {total} épisode{total > 1 ? "s" : ""} d'environ {perEpisodeMin} min chacun. À ton
                  rythme :
                </p>
                <div className="mt-4 flex gap-2">
                  {([2, 3, 5] as const).map((pace) => (
                    <button
                      key={pace}
                      type="button"
                      onClick={() => setBingePerDay(pace)}
                      className={cn(
                        "h-9 flex-1 rounded-full border text-xs font-semibold transition-colors",
                        bingePerDay === pace
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-white/[0.1] bg-background/55 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {pace} ép. / jour
                    </button>
                  ))}
                </div>
                <p className="mt-3.5 rounded-2xl border border-white/[0.08] bg-background/55 px-4 py-3 text-center text-xs text-foreground">
                  Terminé en{" "}
                  <strong className="font-mono text-sm text-primary tabular-nums">
                    {bingeDays} jour{bingeDays > 1 ? "s" : ""}
                  </strong>
                </p>
              </div>

              {/* Mes Collections */}
              <div className="rounded-3xl border border-white/[0.09] bg-surface p-6">
                <div className="flex items-center gap-2">
                  <FolderPlus className="h-4 w-4 text-primary" />
                  <h3 className="text-base font-semibold text-foreground">Mes Collections</h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Range cet animé dans tes playlists personnalisées (ex. Top 10, Soirées d'hiver).
                </p>
                {extras.collections.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {extras.collections.map((col) => {
                      const active = col.animeIds.includes(media.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => toggleAnimeInCollection(col.id, media.id)}
                          className={cn(
                            "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                            active
                              ? "border-primary bg-primary/20 text-foreground"
                              : "border-white/[0.1] bg-background/55 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {active ? <Check className="h-3.5 w-3.5 text-primary" /> : null}
                          {col.name}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const createdId = createCollection(newCollectionName);
                    if (createdId) {
                      toggleAnimeInCollection(createdId, media.id);
                      setNewCollectionName("");
                    }
                  }}
                  className="mt-4 flex gap-2"
                >
                  <input
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    placeholder="Nouvelle collection…"
                    className="h-10 flex-1 rounded-full border border-white/[0.1] bg-background/60 px-4 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/70 focus:border-primary/50"
                  />
                  <button
                    type="submit"
                    disabled={!newCollectionName.trim()}
                    className="nx-gradient-btn h-10 rounded-full px-4 text-xs font-semibold disabled:opacity-40"
                  >
                    Créer
                  </button>
                </form>
              </div>

              {/* Moments marquants / Épisodes favoris */}
              <div className="rounded-3xl border border-white/[0.09] bg-surface p-6">
                <div className="flex items-center gap-2">
                  <Bookmark className="h-4 w-4 text-primary" />
                  <h3 className="text-base font-semibold text-foreground">Moments marquants</h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Épingle tes scènes ou épisodes préférés pour t'en souvenir.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addEpisodeMoment(media.id, Number(momentEp) || 1, momentText);
                    setMomentText("");
                  }}
                  className="mt-4 flex gap-2"
                >
                  <input
                    type="number"
                    min={1}
                    max={Math.max(999, total)}
                    value={momentEp}
                    onChange={(e) => setMomentEp(e.target.value)}
                    aria-label="Numéro d'épisode"
                    className="h-10 w-20 rounded-full border border-white/[0.1] bg-background/60 px-3 text-center font-mono text-xs text-foreground outline-hidden focus:border-primary/50"
                  />
                  <input
                    value={momentText}
                    onChange={(e) => setMomentText(e.target.value)}
                    placeholder="Ex. Combat final incroyable…"
                    className="h-10 flex-1 rounded-full border border-white/[0.1] bg-background/60 px-4 text-xs text-foreground outline-hidden placeholder:text-muted-foreground/70 focus:border-primary/50"
                  />
                  <button
                    type="submit"
                    disabled={!momentText.trim()}
                    className="nx-gradient-btn h-10 rounded-full px-4 text-xs font-semibold disabled:opacity-40"
                  >
                    Ajouter
                  </button>
                </form>

                {animeMoments.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {animeMoments.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-background/55 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="mr-2 rounded-full bg-primary/18 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                            Ép. {m.episode}
                          </span>
                          <span className="text-foreground/90">{m.label}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeEpisodeMoment(media.id, m.id)}
                          aria-label="Supprimer ce moment"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
            <div className="lg:col-span-2">
              <CommunityReviewsPanel
                animeId={media.id}
                animeTitle={title}
                animeCover={posterImage || null}
                totalEpisodes={total}
              />
            </div>
          </div>
        ) : null}

        {tab === "Musiques & Infos" && preferences.showAnimeIntel ? (
          <div className="pt-7">
            <AnimeIntelPanel media={media} />
          </div>
        ) : null}

        <div className={cn("pt-7", tab === "Analyse" ? "block" : "hidden")}>
          <AnimeAiPanel media={media} active={tab === "Analyse"} />
        </div>
      </div>
    </div>
  );
}
