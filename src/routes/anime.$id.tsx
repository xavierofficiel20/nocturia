import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, Heart, Play, Plus, Sparkles, Star, Volume2, VolumeX } from "lucide-react";
import {
  animeQuery,
  cleanDescription,
  episodeCount,
  FORMAT_LABELS,
  SEASON_LABELS,
  STATUS_LABELS,
  titleOf,
  type MediaDetail,
} from "@/lib/anilist";
import AnimePlayer from "@/components/nocturia/AnimePlayer";
import { AnimeAiPanel } from "@/components/nocturia/AnimeAiPanel";
import { AnimeCard } from "@/components/nocturia/AnimeCard";
import { ErrorNote } from "@/components/nocturia/PageHeader";
import { setTrailerMuted, trailerEmbedUrl, trailerProvider } from "@/lib/trailers";
import { useThemePreferences } from "@/lib/theme";
import { useProfile } from "@/lib/profiles";
import { cn } from "@/lib/utils";
export const Route = createFileRoute("/anime/$id")({
  loader: ({ params }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) throw notFound();
    return { id };
  },
  head: () => ({
    meta: [
      { title: "Fiche animé — Nocturia" },
      {
        name: "description",
        content: "Synopsis, épisodes, personnages et recommandations sur Nocturia.",
      },
      { property: "og:title", content: "Fiche animé — Nocturia" },
      {
        property: "og:description",
        content: "Regarde, découvre les personnages et les recommandations.",
      },
      { property: "og:type", content: "video.tv_show" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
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
      <h1 className="text-3xl font-bold">Animé introuvable</h1>
      <p className="mt-2 text-muted-foreground">Cet animé n'existe pas ou n'est plus disponible.</p>
      <Link
        to="/catalogue"
        className="mt-6 inline-block rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground"
      >
        Parcourir le catalogue
      </Link>
    </div>
  );
}
const TABS = ["Épisodes", "Personnages", "Recommandations", "Analyse IA"] as const;
type Tab = (typeof TABS)[number];
function AnimePage() {
  const { id } = Route.useLoaderData();
  const { data, isLoading, isError, error } = useQuery(animeQuery(id));
  if (isLoading) return <div className="h-[70vh] animate-pulse bg-surface" />;
  if (isError)
    return (
      <div className="mx-auto max-w-3xl px-5 pt-32">
        <ErrorNote message={error.message} />
      </div>
    );
  if (!data) return <NotFoundAnime />;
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
  const trailerFrame = useRef<HTMLIFrameElement>(null);
  const playerSectionRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);

  const handleAnalyzeClick = () => {
    setTab("Analyse IA");
    window.requestAnimationFrame(() => {
      tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };
  const scrollToPlayerRef = useRef(false);
  const provider = trailerProvider(media.trailer?.site);
  const trailerUrl = trailerEmbedUrl(media.trailer, preferences.mutedByDefault);
  const fallbackImage = media.bannerImage ?? media.coverImage.extraLarge ?? media.coverImage.large;
  const total = episodeCount(media);
  const title = titleOf(media);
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
      const timer = window.setTimeout(() => setShowTrailer(true), 800);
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
  const badges = [
    media.popularity ? `${Math.round(media.popularity / 1000)} k membres` : null,
    studio ? `Studio ${studio}` : null,
    media.season && media.seasonYear
      ? `${SEASON_LABELS[media.season]} ${media.seasonYear}`
      : media.seasonYear
        ? String(media.seasonYear)
        : null,
    `${total} épisodes`,
    media.format ? (FORMAT_LABELS[media.format] ?? media.format) : null,
  ].filter(Boolean) as string[];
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
    <div>
      <section className="relative isolate min-h-[34rem] overflow-hidden pt-28">
        <div className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden">
          {fallbackImage ? (
            <img
              src={fallbackImage}
              alt=""
              fetchPriority="high"
              className="absolute inset-0 z-0 h-full w-full scale-110 object-cover opacity-50 blur-xl"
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
                className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 scale-110 opacity-60 blur-[1px]"
              />
            </div>
          ) : null}
          <div className="absolute inset-0 z-10 bg-linear-to-b from-background/30 via-background/75 to-background" />
          <div className="absolute inset-0 z-10 bg-linear-to-r from-background/80 via-background/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 z-10 h-32 bg-linear-to-t from-[var(--background)] via-[var(--background)]/75 to-transparent" />
        </div>
        <div className="relative z-20 mx-auto grid max-w-[1400px] gap-8 px-5 pb-12 sm:px-10 md:grid-cols-[250px_minmax(0,1fr)] md:items-center">
          <img
            src={media.coverImage.extraLarge ?? media.coverImage.large ?? ""}
            alt={title}
            className="w-44 rounded-2xl object-cover shadow-2xl ring-1 ring-line md:w-full"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              {media.averageScore ? (
                <span className="glass inline-flex items-center gap-1 rounded-full px-3 py-1.5">
                  <Star className="h-3 w-3 fill-primary text-primary" />
                  {(media.averageScore / 10).toFixed(1)}
                </span>
              ) : null}
              {badges.map((b) => (
                <span key={b} className="glass rounded-full px-3 py-1.5">
                  {b}
                </span>
              ))}
              {media.status ? (
                <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  {STATUS_LABELS[media.status] ?? media.status}
                </span>
              ) : null}
            </div>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-balance sm:text-6xl">
              {title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {[media.title.native, media.title.romaji].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-4 line-clamp-4 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {cleanDescription(media.description)}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleWatchClick}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
              >
                <Play className="h-4 w-4 fill-current" /> Regarder
              </button>
              <button
                onClick={() => void handleListToggle()}
                className="glass inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold transition hover:border-ring"
              >
                {inList ? <Check className="h-4 w-4 text-primary" /> : <Plus className="h-4 w-4" />}{" "}
                {inList ? "Dans ma liste" : "Ajouter à ma liste"}
              </button>
              <button
                onClick={() => void handleFavoriteToggle()}
                aria-label="Favori"
                aria-pressed={fav}
                className="glass grid h-12 w-12 place-items-center rounded-full transition hover:border-ring"
              >
                <Heart className={cn("h-4 w-4", fav && "fill-primary text-primary")} />
              </button>
              <button
                type="button"
                onClick={handleAnalyzeClick}
                className="glass inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition hover:border-ring"
              >
                <Sparkles className="h-4 w-4 text-primary" /> Analyse IA
              </button>
            </div>
          </div>
        </div>
        {showTrailer && trailerUrl ? (
          <button
            onClick={toggleTrailerSound}
            aria-label={
              muted ? "Activer le son de la bande-annonce" : "Couper le son de la bande-annonce"
            }
            className="glass absolute bottom-6 right-5 z-20 grid h-11 w-11 place-items-center rounded-full transition hover:border-ring sm:right-10"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        ) : null}
      </section>
      <div className="mx-auto max-w-[1400px] px-5 sm:px-10">
        <div
          role="tablist"
          ref={tabsRef}
          className="no-scrollbar flex scroll-mt-24 gap-2 overflow-x-auto border-b border-line"
        >
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "relative whitespace-nowrap px-4 py-3.5 text-sm font-semibold transition",
                tab === t ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
              {tab === t ? (
                <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary" />
              ) : null}
            </button>
          ))}
        </div>
        {tab === "Épisodes" ? (
          <div id="lecteur" ref={playerSectionRef} className="scroll-mt-24 pt-8">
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
          <div className="grid gap-3 pt-8 sm:grid-cols-2 lg:grid-cols-3">
            {media.characters.edges.length === 0 ? (
              <p className="text-muted-foreground">Aucun personnage renseigné.</p>
            ) : null}
            {media.characters.edges.map((c) => {
              const va = c.voiceActors[0];
              return (
                <div
                  key={c.node.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-line bg-surface p-2.5"
                >
                  <img
                    src={c.node.image.large ?? ""}
                    alt={c.node.name.full}
                    loading="lazy"
                    className="h-16 w-12 rounded-lg object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{c.node.name.full}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.role === "MAIN" ? "Principal" : "Secondaire"}
                    </p>
                    {va ? (
                      <p className="truncate text-xs text-muted-foreground">VO : {va.name.full}</p>
                    ) : null}
                  </div>
                  {va?.image.large ? (
                    <img
                      src={va.image.large}
                      alt={va.name.full}
                      loading="lazy"
                      className="h-12 w-12 rounded-full object-cover ring-1 ring-line"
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
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 pt-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {media.recommendations.nodes.filter((n) => n.mediaRecommendation).length === 0 ? (
              <p className="col-span-full text-muted-foreground">Pas encore de recommandations.</p>
            ) : null}
            {media.recommendations.nodes.map((n) =>
              n.mediaRecommendation ? (
                <AnimeCard key={n.mediaRecommendation.id} media={n.mediaRecommendation} />
              ) : null,
            )}
          </div>
        ) : null}
        <div className={cn("pt-8", tab === "Analyse IA" ? "block" : "hidden")}>
          <AnimeAiPanel media={media} active={tab === "Analyse IA"} />
        </div>
      </div>
    </div>
  );
}
