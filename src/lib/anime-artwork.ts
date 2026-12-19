/**
 * Pure artwork selection & validation helpers for official transparent title logos (Clearlogo)
 * and full-HD textless backdrops on anime detail pages.
 */

export interface AnimeArtworkResult {
  logoUrl: string | null;
  backdropUrl: string | null;
  episodeStillUrl?: string | null | undefined;
  tmdbId: number | null;
  imdbId: string | null;
  synopsisFr?: string | null | undefined;
}

export interface AniZipImageCandidate {
  coverType?: string | null | undefined;
  url?: string | null | undefined;
}

export interface TmdbImageCandidate {
  file_path?: string | null | undefined;
  iso_639_1?: string | null | undefined;
  aspect_ratio?: number | null | undefined;
  vote_average?: number | null | undefined;
  vote_count?: number | null | undefined;
  width?: number | null | undefined;
}

const TRANSPARENT_IMAGE_EXT = /\.(?:png|webp|svg)(?:\?.*)?$/i;
const TMDB_LOGO_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";

function safeHttps(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  return trimmed.startsWith("https://") ? trimmed : null;
}

/**
 * Extracts a genuine transparent horizontal Clearlogo from AniZip/TVDB `images[]`.
 * Intentionally rejects square `/icons/*.jpg` entries (which look like opaque stickers over hero art).
 */
export function extractAniZipClearlogo(
  images: readonly AniZipImageCandidate[] | undefined,
): string | null {
  if (!images || images.length === 0) return null;
  for (const img of images) {
    if (img.coverType !== "Clearlogo") continue;
    const url = safeHttps(img.url);
    if (!url) continue;
    if (!TRANSPARENT_IMAGE_EXT.test(url)) continue;
    if (/\/clearlogo\//i.test(url)) {
      return url;
    }
  }
  return null;
}

/**
 * Extracts a full-HD landscape Fanart backdrop from AniZip/TVDB `images[]`.
 */
export function extractAniZipFanart(
  images: readonly AniZipImageCandidate[] | undefined,
): string | null {
  if (!images || images.length === 0) return null;
  for (const img of images) {
    if (img.coverType !== "Fanart") continue;
    const url = safeHttps(img.url);
    if (url) return url;
  }
  return null;
}

/**
 * Picks the highest-quality horizontal transparent PNG logo from TMDB `/images`,
 * preferring French (`fr`) first, then English (`en`), then language-neutral (`null`).
 */
export function selectBestTmdbLogo(
  logos: readonly TmdbImageCandidate[] | undefined,
): { url: string; lang: string | null } | null {
  if (!logos || logos.length === 0) return null;

  const valid = logos.filter((item) => {
    const path = item.file_path;
    if (typeof path !== "string" || !path.startsWith("/")) return false;
    if (!TRANSPARENT_IMAGE_EXT.test(path)) return false;
    const ratio = Number(item.aspect_ratio) || 0;
    // Prefer horizontal title logos rather than square emblems
    return ratio === 0 || ratio >= 1.2;
  });
  if (valid.length === 0) return null;

  const langRank = (iso: string | null | undefined): number => {
    if (iso === "fr") return 0;
    if (iso === "en") return 1;
    if (iso == null || iso === "") return 2;
    return 3;
  };

  const sorted = [...valid].sort((a, b) => {
    const rankDiff = langRank(a.iso_639_1) - langRank(b.iso_639_1);
    if (rankDiff !== 0) return rankDiff;
    const scoreA = (Number(a.vote_average) || 0) * Math.log1p(Number(a.vote_count) || 0);
    const scoreB = (Number(b.vote_average) || 0) * Math.log1p(Number(b.vote_count) || 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (Number(b.width) || 0) - (Number(a.width) || 0);
  });

  const best = sorted[0];
  if (!best?.file_path) return null;
  return {
    url: `${TMDB_LOGO_BASE}${best.file_path}`,
    lang: best.iso_639_1 ?? null,
  };
}

/**
 * Picks the cleanest widescreen textless backdrop from TMDB `/images`.
 */
export function selectBestTmdbBackdrop(
  backdrops: readonly TmdbImageCandidate[] | undefined,
): string | null {
  if (!backdrops || backdrops.length === 0) return null;
  const valid = backdrops.filter((item) => {
    const path = item.file_path;
    if (typeof path !== "string" || !path.startsWith("/")) return false;
    const ratio = Number(item.aspect_ratio) || 0;
    return ratio === 0 || ratio >= 1.5;
  });
  if (valid.length === 0) return null;

  const sorted = [...valid].sort((a, b) => {
    const textlessA = a.iso_639_1 == null ? 0 : 1;
    const textlessB = b.iso_639_1 == null ? 0 : 1;
    if (textlessA !== textlessB) return textlessA - textlessB;
    const scoreA = (Number(a.vote_average) || 0) * Math.log1p(Number(a.vote_count) || 0);
    const scoreB = (Number(b.vote_average) || 0) * Math.log1p(Number(b.vote_count) || 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (Number(b.width) || 0) - (Number(a.width) || 0);
  });

  const best = sorted[0];
  return best?.file_path ? `${TMDB_BACKDROP_BASE}${best.file_path}` : null;
}

/**
 * Picks the cleanest HTTPS 16:9 episode still URL from a prioritized list of candidates.
 */
export function pickBestEpisodeStill(
  candidates: readonly (string | null | undefined)[],
): string | null {
  for (const candidate of candidates) {
    const url = safeHttps(candidate);
    if (url) return url;
  }
  return null;
}

/**
 * Combines TMDB, Metahub, and AniZip/TVDB candidates into a single resilient artwork bundle.
 * Priority for title logo:
 *   1. TMDB French transparent PNG logo (`fr`)
 *   2. TMDB English / neutral transparent PNG logo
 *   3. Verified Metahub transparent PNG logo (curated Latin/EN clearlogo via IMDb ID, zero API key)
 *   4. AniZip TVDB genuine `/clearlogo/*.png`
 */
export function resolveBestAnimeArtwork(params: {
  tmdbLogo?: { url: string; lang: string | null } | null | undefined;
  tmdbBackdrop?: string | null | undefined;
  anizipClearlogo?: string | null | undefined;
  anizipFanart?: string | null | undefined;
  anizipEpisodeStill?: string | null | undefined;
  metahubLogo?: string | null | undefined;
  tmdbId?: number | null | undefined;
  imdbId?: string | null | undefined;
}): AnimeArtworkResult {
  const tmdbFrLogo = params.tmdbLogo?.lang === "fr" ? params.tmdbLogo.url : null;
  const logoUrl =
    tmdbFrLogo ?? params.tmdbLogo?.url ?? params.metahubLogo ?? params.anizipClearlogo ?? null;

  const backdropUrl = params.tmdbBackdrop ?? params.anizipFanart ?? null;
  const episodeStillUrl = pickBestEpisodeStill([params.anizipEpisodeStill]);

  return {
    logoUrl,
    backdropUrl,
    episodeStillUrl,
    tmdbId: params.tmdbId ?? null,
    imdbId: params.imdbId ?? null,
  };
}

export function formatResumeBadge(season: number, episode: number): string {
  const s = String(Math.max(1, Math.floor(season))).padStart(2, "0");
  const e = String(Math.max(1, Math.floor(episode))).padStart(2, "0");
  return `S${s}E${e}`;
}
