import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Clock, FolderOpen, Play, Star } from "lucide-react";
import {
  cleanDescription,
  episodeCount,
  genreLabel,
  scoreOf,
  titleOf,
  type Media,
} from "@/lib/anilist";
import { computeTiltTransform, wrapIndex } from "@/lib/home-showcase";
import { useThemePreferences } from "@/lib/theme";
import { useSiteConfig } from "@/lib/site-config";
import { buildAnimeSlugParam } from "@/lib/seo";
import { CINEMA_EASE } from "../CinemaMotion";
import { cn } from "@/lib/utils";

interface HomeSeasonBentoProps {
  deckItems: Media[];
  holoFeature: Media | null;
  trending: Media[];
  season: Media[];
  top: Media[];
}

function formatAiringEta(seconds: number | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  if (days > 0) return `dans ${days}j ${hours}h`;
  const mins = Math.max(1, Math.floor((seconds % 3600) / 60));
  return hours > 0 ? `dans ${hours}h ${mins}m` : `dans ${mins} min`;
}

/**
 * Pile de cartes interactive en éventail (Référence 3 : « Jabal Akhdar · 1 of 5 »)
 */
function SeasonStackedDeck({ items }: { items: Media[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();

  if (items.length === 0) return null;

  const safeIdx = wrapIndex(activeIndex, items.length);
  const current = items[safeIdx]!;
  const currentTitle = titleOf(current, preferences.titleFormat);
  const currentScore = scoreOf(current);
  const currentArt =
    current.bannerImage ?? current.coverImage.extraLarge ?? current.coverImage.large ?? "";

  const go = (delta: number) => setActiveIndex((prev) => wrapIndex(prev + delta, items.length));

  // Build up to 4 layered background cards fanned symmetrically left/right behind the active card
  const backSlots = [
    { offset: -2, rotate: -7.5, x: -24, y: 8, scale: 0.91, opacity: 0.52 },
    { offset: 2, rotate: 7.5, x: 24, y: 8, scale: 0.91, opacity: 0.52 },
    { offset: -1, rotate: -4, x: -13, y: 4, scale: 0.955, opacity: 0.78 },
    { offset: 1, rotate: 4, x: 13, y: 4, scale: 0.955, opacity: 0.78 },
  ];

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-white/[0.09] bg-surface/78 p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10.5px] tracking-[0.14em] text-primary uppercase">
            Cahier de la saison
          </p>
          <h3 className="mt-0.5 font-serif text-lg font-medium text-foreground">
            À ne pas manquer
          </h3>
        </div>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {String(safeIdx + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
        </span>
      </div>

      {/* Zone de pile en éventail */}
      <div className="relative mx-auto my-3 flex h-[318px] w-full max-w-[330px] items-center justify-center">
        {items.length > 1
          ? backSlots.map((slot) => {
              const media = items[wrapIndex(safeIdx + slot.offset, items.length)];
              if (!media) return null;
              const thumb = media.coverImage.extraLarge ?? media.coverImage.large ?? "";
              return (
                <button
                  key={`${slot.offset}-${media.id}`}
                  type="button"
                  onClick={() => go(slot.offset > 0 ? 1 : -1)}
                  aria-label={`Afficher ${titleOf(media, preferences.titleFormat)}`}
                  style={{
                    transform: `translate3d(${slot.x}px, ${slot.y}px, 0) rotate(${slot.rotate}deg) scale(${slot.scale})`,
                    opacity: slot.opacity,
                  }}
                  className="absolute inset-x-4 top-2 bottom-2 overflow-hidden rounded-2xl border border-white/[0.12] bg-surface shadow-xl transition-transform duration-300 ease-out hover:opacity-95"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-black/45" />
                </button>
              );
            })
          : null}

        {/* Carte active au premier plan */}
        <motion.div
          key={current.id}
          initial={preferences.reducedMotion ? false : { opacity: 0.78, y: 8, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.24, ease: CINEMA_EASE }}
          className="relative z-20 flex h-full w-full max-w-[296px] flex-col overflow-hidden rounded-2xl border border-white/[0.16] bg-surface shadow-[0_24px_54px_-18px_rgba(0,0,0,0.9)]"
        >
          <Link
            to="/anime/$id"
            params={{
              id: buildAnimeSlugParam(
                current.id,
                current.title.english || current.title.romaji || current.title.native,
              ),
            }}
            search={{ season: undefined, episode: undefined }}
            className="group flex h-full flex-col"
          >
            <div className="relative h-[168px] w-full shrink-0 overflow-hidden bg-surface">
              {currentArt ? (
                <img
                  src={currentArt}
                  alt={currentTitle}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
              ) : null}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-transparent to-black/20" />
            </div>

            <div className="flex flex-1 flex-col justify-between p-4">
              <div>
                <p className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] tracking-[0.06em] text-primary uppercase tabular-nums">
                  <span>{genreLabel(current.genres[0]) || "Saison"}</span>
                  <span aria-hidden="true">·</span>
                  <span>{episodeCount(current)} ép.</span>
                  {siteConfig.catalogShowAnilistScores && currentScore ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-foreground">
                        <Star className="h-2.5 w-2.5 fill-primary text-primary" />
                        {currentScore}
                      </span>
                    </>
                  ) : null}
                </p>
                <h4 className="mt-1.5 line-clamp-1 font-serif text-[17px] font-medium text-foreground transition-colors group-hover:text-primary">
                  {currentTitle}
                </h4>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {cleanDescription(current.description) ||
                    "Découvrir la fiche complète et les épisodes."}
                </p>
              </div>

              <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
                <Play className="h-3 w-3 fill-current" />
                Ouvrir la fiche
              </span>
            </div>
          </Link>
        </motion.div>
      </div>

      {/* Contrôles bas : ← Titre · 1 / 5 → */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Animé précédent de la pile"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-foreground transition-colors hover:border-white/30 hover:bg-white/[0.1] active:scale-95"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <p className="min-w-0 truncate text-center text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{currentTitle}</span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums">
            {safeIdx + 1} sur {items.length}
          </span>
        </p>
        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Animé suivant de la pile"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-foreground transition-colors hover:border-white/30 hover:bg-white/[0.1] active:scale-95"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

/**
 * Carte Holo Foil 3D Tilt (Référence 5 : « MOTIQ / Holo Card / 0001 / 2026 »)
 */
function HoloCollectorCard({ media }: { media: Media | null }) {
  const { preferences } = useThemePreferences();
  const { siteConfig } = useSiteConfig();
  const [tilt, setTilt] = useState({
    rotateX: 0,
    rotateY: 0,
    pointerX: 50,
    pointerY: 35,
    angleDeg: 35,
    active: false,
  });

  if (!media) return null;
  const title = titleOf(media, preferences.titleFormat);
  const score = scoreOf(media);
  const studio = media.studios?.nodes?.[0]?.name ?? genreLabel(media.genres[0]) ?? "Nocturia";
  const cover = media.coverImage.extraLarge ?? media.coverImage.large ?? null;

  const handleMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (preferences.reducedMotion || e.pointerType === "touch") return;
    const next = computeTiltTransform(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
      8,
    );
    setTilt({ ...next, active: true });
  };

  const resetTilt = () =>
    setTilt({ rotateX: 0, rotateY: 0, pointerX: 50, pointerY: 35, angleDeg: 35, active: false });

  return (
    <div style={{ perspective: "900px" }} className="h-full">
      <Link
        to="/anime/$id"
        params={{
          id: buildAnimeSlugParam(
            media.id,
            media.title.english || media.title.romaji || media.title.native,
          ),
        }}
        search={{ season: undefined, episode: undefined }}
        onPointerMove={handleMove}
        onPointerLeave={resetTilt}
        style={{
          transform: preferences.reducedMotion
            ? undefined
            : `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
          transformStyle: "preserve-3d",
        }}
        className="group relative flex h-full min-h-[214px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0b1024] p-4.5 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.85)] transition-transform duration-200 ease-out"
      >
        {/* Artwork teinté en arrière-plan sans filtre blur coûteux */}
        {cover ? (
          <img
            src={cover}
            alt=""
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-20 transition-opacity duration-300 group-hover:opacity-30"
          />
        ) : null}

        {/* Dégradé de base profond + reflet conique Holo Foil réactif au pointeur */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(135deg, color-mix(in srgb, var(--primary) 34%, #090c1a) 0%, rgba(12, 20, 48, 0.88) 54%, rgba(11, 34, 48, 0.88) 100%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 0.65 : 0.32,
            background: `conic-gradient(from ${tilt.angleDeg}deg at ${tilt.pointerX}% ${tilt.pointerY}%, transparent 0deg, rgba(45, 212, 191, 0.42) 48deg, color-mix(in srgb, var(--primary) 55%, transparent) 118deg, rgba(244, 114, 182, 0.25) 185deg, transparent 255deg)`,
            mixBlendMode: "screen",
          }}
        />

        {/* En-tête Collector */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.18em] text-white/75 uppercase">
            NOCTURIA · COFFRET
          </span>
          <span className="font-mono text-[10.5px] text-white/80 tabular-nums">
            {siteConfig.catalogShowAnilistScores && score ? `★ ${score}` : "Sélection"}
          </span>
        </div>

        {/* Contenu central : miniature + titre */}
        <div className="relative z-10 my-3 flex items-center gap-3.5">
          {cover ? (
            <div className="h-[74px] w-[52px] shrink-0 overflow-hidden rounded-lg border border-white/20 bg-surface shadow-lg">
              <img
                src={cover}
                alt={title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}
          <div className="min-w-0">
            <h4 className="line-clamp-2 font-serif text-lg font-medium leading-tight text-white">
              {title}
            </h4>
            <p className="mt-1 truncate text-xs text-white/70">{studio}</p>
          </div>
        </div>

        {/* Pied de carte monospace façon Holo Card */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/[0.12] pt-2.5 font-mono text-[10.5px] text-white/70 tabular-nums">
          <span>№ 001 / {media.seasonYear ?? 2026}</span>
          <span className="inline-flex items-center gap-1 text-white/90 transition-colors group-hover:text-primary">
            Regarder <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      </Link>
    </div>
  );
}

/**
 * Carte Spotlight réactive au pointeur + bordure lumineuse Shine Border (Références 4 & 8)
 */
function SeasonSpotlightCard({ season }: { season: Media[] }) {
  const { preferences } = useThemePreferences();
  const [spot, setSpot] = useState({ x: 76, y: 46, active: false });

  const nextAiring =
    season
      .filter((m) => Boolean(m.nextAiringEpisode?.timeUntilAiring))
      .sort(
        (a, b) =>
          (a.nextAiringEpisode?.timeUntilAiring ?? Infinity) -
          (b.nextAiringEpisode?.timeUntilAiring ?? Infinity),
      )[0] ?? season[0];

  const eta = formatAiringEta(nextAiring?.nextAiringEpisode?.timeUntilAiring ?? undefined);

  const handleMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (preferences.reducedMotion || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / (rect.width || 1)) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / (rect.height || 1)) * 100));
    setSpot({ x, y, active: true });
  };

  return (
    <Link
      to="/saison"
      onPointerMove={handleMove}
      onPointerLeave={() => setSpot((prev) => ({ ...prev, active: false }))}
      className="nx-shine-border group relative flex h-full min-h-[214px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.1] bg-surface/82 p-4.5 transition-colors hover:bg-surface/92"
    >
      {/* Halo Spotlight doux qui suit le curseur */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0.65,
          background: `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, color-mix(in srgb, var(--primary) 28%, transparent) 0%, rgba(56, 189, 248, 0.1) 42%, transparent 72%)`,
        }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.16em] text-primary uppercase">
          SPOTLIGHT · DIFFUSION
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {season.length} séries actives
        </span>
      </div>

      <div className="relative z-10 my-3">
        <h4 className="font-serif text-lg font-medium leading-snug text-foreground">
          Calendrier de la saison en direct
        </h4>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {nextAiring && eta && nextAiring.nextAiringEpisode
            ? `Prochaine sortie : ${titleOf(nextAiring, preferences.titleFormat)} (Ép. ${nextAiring.nextAiringEpisode.episode}) ${eta}.`
            : "Retrouve les sorties simulcast jour par jour, les comptes à rebours et les nouveautés."}
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-white/[0.08] pt-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
          <Clock className="h-3.5 w-3.5 text-primary" />
          {eta ?? "Planning complet"}
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-foreground transition-colors group-hover:text-primary">
          Calendrier{" "}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

/**
 * Dossier Verre Tactile (Référence 6 : « My Files / Archives — Hover to lean · Click to open »)
 */
function GlassCollectionFolder({
  title,
  countLabel,
  to,
  items,
  accent,
}: {
  title: string;
  countLabel: string;
  to: "/catalogue" | "/saison" | "/populaires";
  items: Media[];
  accent: string;
}) {
  const thumbs = items.slice(0, 3);

  return (
    <Link
      to={to}
      aria-label={`Ouvrir la collection ${title} (${countLabel})`}
      className="group relative flex h-[174px] flex-col justify-end overflow-visible rounded-2xl pt-7 outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
    >
      {/* Dos du dossier avec onglet supérieur */}
      <div className="relative h-full w-full">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 bottom-0 rounded-2xl border border-white/[0.1] bg-surface/80"
        />
        <div
          aria-hidden="true"
          className="absolute -top-3 left-3 h-4 w-20 rounded-t-xl border-x border-t border-white/[0.1] bg-surface/85"
        />

        {/* 3 pochettes d'animés qui s'éventent vers le haut au survol */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-1 flex items-start justify-center"
        >
          {thumbs.map((item, idx) => {
            const cover = item.coverImage.large ?? item.coverImage.extraLarge ?? "";
            const baseTransform =
              idx === 0
                ? "-translate-x-5 -rotate-8 group-hover:-translate-x-7 group-hover:-translate-y-4 group-hover:-rotate-12"
                : idx === 1
                  ? "z-10 -translate-y-1.5 group-hover:-translate-y-6 group-hover:scale-105"
                  : "translate-x-5 rotate-8 group-hover:translate-x-7 group-hover:-translate-y-4 group-hover:rotate-12";
            return (
              <div
                key={item.id}
                className={cn(
                  "absolute h-[76px] w-[54px] overflow-hidden rounded-lg border border-white/20 bg-background shadow-lg transition-transform duration-300 ease-out",
                  baseTransform,
                )}
              >
                {cover ? (
                  <img
                    src={cover}
                    alt=""
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Rabat avant en verre dépoli qui s'incline au survol */}
        <div
          style={{ transformOrigin: "bottom center" }}
          className="relative z-20 mt-9 flex h-[106px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.14] bg-surface/92 p-3.5 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.85)] transition-transform duration-300 ease-out group-hover:-skew-x-1 group-hover:translate-y-0.5 group-hover:border-white/25"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30 transition-opacity duration-300 group-hover:opacity-55"
            style={{
              background: `radial-gradient(120px circle at 92% 10%, ${accent}, transparent 70%)`,
            }}
          />
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-white">
                {title}
              </p>
              <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                {countLabel}
              </p>
            </div>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl border border-white/[0.14] bg-white/[0.06] text-foreground transition-colors group-hover:border-primary/60 group-hover:bg-primary group-hover:text-primary-foreground">
              <FolderOpen className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className="relative z-10 inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase transition-colors group-hover:text-foreground">
            Ouvrir <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/**
 * Section Bento compacte combinant Pile en éventail + Holo Card 3D + Spotlight + Dossiers Verre.
 */
export function HomeSeasonBento({
  deckItems,
  holoFeature,
  trending,
  season,
  top,
}: HomeSeasonBentoProps) {
  if (deckItems.length === 0 && !holoFeature) return null;

  return (
    <section
      aria-label="Sélection éditoriale et collections"
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-10"
    >
      <div className="grid grid-cols-12 items-stretch gap-4">
        {/* Colonne gauche (5 cols) : Pile de cartes en éventail */}
        <div className="col-span-12 lg:col-span-5">
          <SeasonStackedDeck items={deckItems} />
        </div>

        {/* Colonne droite (7 cols) : Holo Card + Spotlight en haut, 3 Dossiers Verre en bas */}
        <div className="col-span-12 flex flex-col justify-between gap-4 lg:col-span-7">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
            <HoloCollectorCard media={holoFeature} />
            <SeasonSpotlightCard season={season} />
          </div>

          <div className="grid grid-cols-3 gap-3.5">
            <GlassCollectionFolder
              title="Tendances"
              countLabel={`${trending.length || 14} titres chauds`}
              to="/catalogue"
              items={trending}
              accent="var(--primary)"
            />
            <GlassCollectionFolder
              title="Saison en cours"
              countLabel={`${season.length || 14} simulcasts`}
              to="/saison"
              items={season}
              accent="#22d3ee"
            />
            <GlassCollectionFolder
              title="Incontournables"
              countLabel={`${top.length || 14} chefs-d'œuvre`}
              to="/populaires"
              items={top}
              accent="#f472b6"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
