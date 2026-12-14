import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Play, Plus, Star, X } from "lucide-react";
import { episodeCount, genreLabel, scoreOf, titleOf, type Media } from "@/lib/anilist";
import { CinemaAmbientBlur, CINEMA_EASE, CinemaReveal } from "./CinemaMotion";
import { AnimeCard, CardSkeleton } from "./AnimeCard";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { buildAnimeSlugParam } from "@/lib/seo";
import { cn } from "@/lib/utils";
import type { HistoryItem } from "@/lib/profiles";

type MobileFeedKey = "trending" | "season" | "top" | "popular";

const FEED_TABS: { key: MobileFeedKey; label: string }[] = [
  { key: "trending", label: "Tendances" },
  { key: "season", label: "Saison" },
  { key: "top", label: "Mieux notés" },
  { key: "popular", label: "Populaires" },
];

interface MobileHomeProps {
  trending: Media[];
  season: Media[];
  popular: Media[];
  top: Media[];
  history: HistoryItem[];
  isLoading: boolean;
  isCloudReady: boolean;
  isAuthenticated: boolean;
  onRemoveHistory: (animeId: number) => void;
}

/**
 * Interface Mobile dédiée (totalement différente de la version PC) :
 * - Deck vertical cinéma plein écran à la une avec halo optique flouté dynamique
 * - Sélecteur tactile de flux sous le pouce
 * - Cartes « Reprendre » panoramiques 16:9
 * - Classement vertical numéroté tactile (touch rows ≥ 72px)
 * - Mur d'affiches éditorial 2 colonnes
 */
export function MobileHome({
  trending,
  season,
  popular,
  top,
  history,
  isLoading,
  isCloudReady,
  isAuthenticated,
  onRemoveHistory,
}: MobileHomeProps) {
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const deck = useMemo(() => trending.slice(0, 5), [trending]);
  const [deckIndex, setDeckIndex] = useState(0);
  const availableTabs = useMemo(
    () =>
      FEED_TABS.filter((tab) => {
        if (tab.key === "trending" && !siteConfig.catalogEnableTrending) return false;
        if (tab.key === "season" && !siteConfig.catalogEnableSeasonal) return false;
        return true;
      }),
    [siteConfig.catalogEnableSeasonal, siteConfig.catalogEnableTrending],
  );
  const [feed, setFeed] = useState<MobileFeedKey>("trending");
  const effectiveFeed = availableTabs.some((t) => t.key === feed)
    ? feed
    : (availableTabs[0]?.key ?? "top");
  const showFeatured = preferences.homeBlocks.find((b) => b.id === "featured")?.visible ?? true;
  const showResume = preferences.homeBlocks.find((b) => b.id === "resume")?.visible ?? true;

  const activeFeature = deck[deckIndex] ?? deck[0];
  const activeCover =
    activeFeature?.coverImage.extraLarge ?? activeFeature?.coverImage.large ?? null;

  const activeFeedItems = useMemo(() => {
    switch (effectiveFeed) {
      case "season":
        return season;
      case "top":
        return top;
      case "popular":
        return popular;
      default:
        return trending;
    }
  }, [effectiveFeed, trending, season, top, popular]);

  const rankedList = activeFeedItems.slice(0, 5);
  const wallItems = activeFeedItems.slice(5, 13);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-background pb-24 pt-16">
      {/* Halo optique flouté dynamique calé sur l'affiche active */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[76svh] overflow-hidden">
        <CinemaAmbientBlur src={activeCover} intensity="rich" />
        <div className="absolute inset-0 bg-gradient-to-b from-background/50 via-background/40 to-background" />
      </div>

      <div className="relative z-10 space-y-9 px-4">
        {/* 1. Deck Cinéma Vertical (exclusif Mobile) */}
        {showFeatured ? (
          <section aria-label="À la une sur mobile">
            {deck.length > 0 && activeFeature ? (
              <div className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-surface shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
                {/* Barres de progression façon bobine en haut */}
                <div className="absolute inset-x-4 top-3.5 z-30 flex gap-1.5">
                  {deck.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDeckIndex(idx)}
                      aria-label={`Afficher ${titleOf(item)}`}
                      className="h-1 flex-1 overflow-hidden rounded-full bg-white/25 transition-opacity"
                    >
                      <span
                        className={cn(
                          "block h-full rounded-full transition-all duration-300",
                          idx === deckIndex
                            ? "w-full bg-white"
                            : idx < deckIndex
                              ? "w-full bg-white/55"
                              : "w-0",
                        )}
                      />
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeFeature.id}
                    initial={{ opacity: 0.4, scale: 1.03, filter: "blur(6px)" }}
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0.4, filter: "blur(4px)" }}
                    transition={{ duration: 0.45, ease: CINEMA_EASE }}
                    className="relative aspect-[4/5] max-h-[66svh] w-full"
                  >
                    {activeCover ? (
                      <img
                        src={activeCover}
                        alt={titleOf(activeFeature)}
                        referrerPolicy="no-referrer"
                        fetchPriority="high"
                        className="h-full w-full object-cover"
                      />
                    ) : null}

                    {/* Zones tactiles gauche/droite pour feuilleter au pouce */}
                    <button
                      type="button"
                      aria-label="Animé précédent"
                      onClick={() => setDeckIndex((i) => (i - 1 + deck.length) % deck.length)}
                      className="absolute inset-y-0 left-0 z-20 w-1/3"
                    />
                    <button
                      type="button"
                      aria-label="Animé suivant"
                      onClick={() => setDeckIndex((i) => (i + 1) % deck.length)}
                      className="absolute inset-y-0 right-0 z-20 w-1/3"
                    />

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/45 to-black/30" />

                    <div className="absolute inset-x-0 bottom-0 z-30 p-5">
                      <p className="font-mono text-[10.5px] tracking-[0.14em] text-primary uppercase tabular-nums">
                        Sélection {String(deckIndex + 1).padStart(2, "0")} /{" "}
                        {String(deck.length).padStart(2, "0")}
                      </p>
                      <h1 className="mt-1.5 font-serif text-[26px] font-medium leading-[1.1] tracking-tight text-white text-balance">
                        {titleOf(activeFeature)}
                      </h1>
                      <p className="mt-2 font-mono text-[11px] text-white/75 tabular-nums">
                        {[
                          siteConfig.catalogShowAnilistScores && scoreOf(activeFeature)
                            ? `★ ${scoreOf(activeFeature)}`
                            : null,
                          activeFeature.seasonYear,
                          `${episodeCount(activeFeature)} ép.`,
                          genreLabel(activeFeature.genres[0]),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      <div className="mt-4 flex items-center gap-2.5">
                        <Link
                          to="/anime/$id"
                          params={{
                            id: buildAnimeSlugParam(
                              activeFeature.id,
                              activeFeature.title.english ||
                                activeFeature.title.romaji ||
                                activeFeature.title.native,
                            ),
                          }}
                          search={{ season: undefined, episode: undefined }}
                          className="nx-gradient-btn inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold whitespace-nowrap"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          Regarder
                        </Link>
                        <Link
                          to="/ma-liste"
                          aria-label="Ma Liste"
                          className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-xl active:scale-95"
                        >
                          <Plus className="h-5 w-5" />
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : (
              <div className="aspect-[4/5] max-h-[66svh] w-full animate-pulse rounded-3xl border border-white/[0.08] bg-surface" />
            )}
          </section>
        ) : null}

        {/* 2. Reprendre la lecture — Cartes panoramiques tactiles (uniquement si connecté avec historique) */}
        {showResume && isAuthenticated && isCloudReady && history.length > 0 ? (
          <CinemaReveal>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-medium text-foreground">Reprendre</h2>
              <Link to="/ma-liste" className="text-xs font-medium text-muted-foreground">
                Ma Liste
              </Link>
            </div>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
              {history.slice(0, 6).map((item) => {
                const total = item.totalEpisodes > 0 ? item.totalEpisodes : 12;
                const pct = Math.min(100, Math.max(5, Math.round((item.episode / total) * 100)));
                return (
                  <div
                    key={item.animeId}
                    className="relative w-[240px] shrink-0 snap-start overflow-hidden rounded-2xl border border-white/[0.1] bg-surface"
                  >
                    <Link
                      to="/anime/$id"
                      params={{ id: buildAnimeSlugParam(item.animeId, item.title) }}
                      search={{ season: item.season, episode: item.episode }}
                      className="flex items-center gap-3 p-2.5"
                    >
                      <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-surface">
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                        <span className="absolute inset-0 grid place-items-center bg-black/35">
                          <Play className="h-3.5 w-3.5 fill-white text-white" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 pr-5">
                        <p className="truncate text-[13px] font-semibold text-foreground">
                          {item.title}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                          S{item.season} · Ép. {item.episode}/{total}
                        </p>
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/12">
                          <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => onRemoveHistory(item.animeId)}
                      aria-label={`Retirer ${item.title}`}
                      className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/[0.06] text-muted-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </CinemaReveal>
        ) : null}

        {/* 3. Sélecteur de flux tactile (zone naturelle du pouce) */}
        <section>
          <div
            role="tablist"
            aria-label="Catégories mobiles"
            className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
          >
            {availableTabs.map((t) => {
              const active = effectiveFeed === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFeed(t.key)}
                  className={cn(
                    "min-h-[42px] shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 active:scale-95",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/[0.09] bg-white/[0.04] text-muted-foreground",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* 4. Top 5 en liste éditoriale tactile native (exclusif Mobile) */}
          <div className="mt-6">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-medium text-foreground">
                Top 5 · {availableTabs.find((t) => t.key === effectiveFeed)?.label}
              </h2>
              <Link to="/populaires" className="text-xs font-medium text-muted-foreground">
                Classement
              </Link>
            </div>

            {isLoading && rankedList.length === 0 ? (
              <div className="space-y-2.5">
                {Array.from({ length: 5 }, (_, idx) => (
                  <div
                    key={idx}
                    className="h-[74px] animate-pulse rounded-2xl border border-white/[0.06] bg-surface"
                  />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-surface/90">
                {rankedList.map((item, idx) => {
                  const s = scoreOf(item);
                  return (
                    <Link
                      key={item.id}
                      to="/anime/$id"
                      params={{
                        id: buildAnimeSlugParam(
                          item.id,
                          item.title.english || item.title.romaji || item.title.native,
                        ),
                      }}
                      search={{ season: undefined, episode: undefined }}
                      className="flex min-h-[76px] items-center gap-3.5 px-3.5 py-2.5 active:bg-white/[0.05]"
                    >
                      <span className="w-6 shrink-0 font-mono text-sm font-medium text-primary tabular-nums">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <img
                        src={item.coverImage.large ?? ""}
                        alt=""
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-14 w-10 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-foreground">
                          {titleOf(item)}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground tabular-nums">
                          {[
                            genreLabel(item.genres[0]),
                            item.seasonYear,
                            `${episodeCount(item)} ép.`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      {preferences.showCardScores && siteConfig.catalogShowAnilistScores && s ? (
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-foreground/85 tabular-nums">
                          <Star className="h-3 w-3 fill-primary text-primary" />
                          {s}
                        </span>
                      ) : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Mur d'affiches 2 colonnes */}
          <div className="mt-8">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-medium text-foreground">
                À découvrir ensuite
              </h2>
              <Link to="/catalogue" className="text-xs font-medium text-primary">
                Tout explorer →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-x-3.5 gap-y-6">
              {isLoading && wallItems.length === 0
                ? Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)
                : wallItems.map((m) => <AnimeCard key={m.id} media={m} />)}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
