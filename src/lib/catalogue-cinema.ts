import { FORMAT_LABELS, genreLabel, SEASON_LABELS, type Media, type Season } from "./anilist";

export interface CatalogueHeroContext {
  q?: string | undefined;
  genre?: string | undefined;
  format?: string | undefined;
  year?: number | undefined;
  season?: Season | undefined;
  sort?: string | undefined;
}

export interface CatalogueHeroCopy {
  title: string;
  subtitle: string;
}

/**
 * Picks the strongest visual candidate from the current catalogue page to power
 * the full-bleed cinema hero backdrop and atmospheric color palette.
 * Prefers entries that provide a wide landscape banner image.
 */
export function pickCatalogueSpotlight(items: readonly Media[]): Media | null {
  if (items.length === 0) return null;

  const withBannerAndColor = items.find(
    (item) => Boolean(item.bannerImage) && Boolean(item.coverImage?.color),
  );
  if (withBannerAndColor) return withBannerAndColor;

  const withBanner = items.find((item) => Boolean(item.bannerImage));
  if (withBanner) return withBanner;

  const withCover = items.find((item) =>
    Boolean(item.coverImage?.extraLarge || item.coverImage?.large),
  );
  return withCover ?? items[0] ?? null;
}

/**
 * Builds concise, natural French hero heading copy that adapts cleanly to the
 * active catalogue query or filter selection.
 */
export function buildCatalogueHeroCopy(ctx: CatalogueHeroContext): CatalogueHeroCopy {
  const trimmedQ = ctx.q?.trim();
  if (trimmedQ) {
    return {
      title: `« ${trimmedQ} »`,
      subtitle: "Résultats dans le catalogue Nocturia en VOSTFR et VF.",
    };
  }

  if (ctx.format === "MOVIE") {
    return {
      title: "Films d'animation",
      subtitle: "Longs-métrages cultes et sorties récentes à découvrir sur grand écran.",
    };
  }

  if (ctx.genre) {
    const label = genreLabel(ctx.genre);
    return {
      title: label,
      subtitle: `Séries et films ${label.toLowerCase()} sélectionnés dans le catalogue.`,
    };
  }

  if (ctx.format && FORMAT_LABELS[ctx.format]) {
    const fmt = FORMAT_LABELS[ctx.format];
    return {
      title: `Format ${fmt}`,
      subtitle: "Explore les œuvres disponibles dans ce format en VOSTFR et VF.",
    };
  }

  if (ctx.season && ctx.year) {
    const seasonText = SEASON_LABELS[ctx.season] ?? ctx.season;
    return {
      title: `${seasonText} ${ctx.year}`,
      subtitle: `Toutes les sorties de la saison ${seasonText.toLowerCase()} ${ctx.year}.`,
    };
  }

  if (ctx.year) {
    return {
      title: `Sorties ${ctx.year}`,
      subtitle: `Séries et films d'animation sortis en ${ctx.year}.`,
    };
  }

  if (ctx.sort === "SCORE_DESC") {
    return {
      title: "Mieux notés",
      subtitle: "Les séries et films plébiscités par la communauté.",
    };
  }

  if (ctx.sort === "TRENDING_DESC") {
    return {
      title: "Tendances du moment",
      subtitle: "Les sorties et séries les plus regardées cette saison.",
    };
  }

  if (ctx.sort === "START_DATE_DESC") {
    return {
      title: "Nouveautés",
      subtitle: "Les arrivages les plus récents du catalogue Nocturia.",
    };
  }

  return {
    title: "Catalogue",
    subtitle: "Explore toutes les séries et films d'animation en VOSTFR et VF.",
  };
}

/**
 * Formats unboxed single-line catalogue metadata segments (joined with "·" in the UI).
 */
export function buildCatalogueMetaSegments(params: {
  shownCount: number;
  totalCount?: number | undefined;
  page: number;
  lastPage?: number | undefined;
  sortLabel?: string | undefined;
  loading?: boolean | undefined;
}): string[] {
  if (params.loading) return ["Chargement du catalogue…"];

  const segments: string[] = [];
  if (params.shownCount > 0) {
    segments.push(
      params.shownCount === 1 ? "1 titre affiché" : `${params.shownCount} titres affichés`,
    );
  }
  if (typeof params.totalCount === "number" && params.totalCount > 0) {
    segments.push(`${params.totalCount.toLocaleString("fr-FR")} au total`);
  }
  if (typeof params.lastPage === "number" && params.lastPage > 1) {
    segments.push(`Page ${params.page} / ${Math.min(params.lastPage, 500)}`);
  }
  if (params.sortLabel) {
    segments.push(params.sortLabel);
  }
  return segments;
}
