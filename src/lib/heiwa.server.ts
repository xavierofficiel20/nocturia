import { z } from "zod";

/* ============================================================================
  HeiwaStream API client — serveur uniquement (TanStack Start / Nitropack)
  Basé sur la doc officielle : https://heiwastream.fr/docs/api
============================================================================ */

const RAW_BASE = process.env["HEIWA_API_URL"] ?? "https://heiwastream.fr/api/v1";
export const HEIWA_BASE_URL = RAW_BASE.replace(/\/+$/, "");

/** Clé API nettoyée (trim) + log si absente */
const rawApiKey = process.env["HEIWA_API_KEY"] ?? "";
export const HEIWA_API_KEY = rawApiKey.trim();
if (!HEIWA_API_KEY) {
  console.warn("[HeiwaStream] ⚠️ HEIWA_API_KEY est vide ou non définie — les requêtes échoueront (401/403).");
}

/* En-têtes conformes à la documentation officielle de l'API HeiwaStream. */
const heiwaHeaders: HeadersInit = {
  Authorization: `Bearer ${HEIWA_API_KEY}`,
  "User-Agent": "Nocturia/1.0",
  Accept: "application/json",
};

/**
 * Nettoie un titre pour l'URL de l'endpoint /find/:title
 * - Remplace les espaces par '+' (pas %20 qui cause 505)
 * - Supprime la ponctuation problématique (: ' " , . ? !)
 * - Conserve lettres, chiffres, + et -
 */
function cleanTitleForPath(title: string): string {
  return title
    .trim()
    // Remplace apostrophes courbes par rien
    .replace(/[’']/g, "")
    // Supprime deux-points et ce qui suit (sous-titre)
    .replace(/:/g, "")
    // Supprime autre ponctuation problématique
    .replace(/[",.?!]/g, "")
    // Remplace espaces (et séquences d'espaces) par +
    .replace(/\s+/g, "+")
    // Supprime + en début/fin
    .replace(/^\+|\+$/g, "");
}

/* ------------------------------------------------------------------ */
/*  Types de réponse HeiwaStream (format réel de l'API)               */
/* ------------------------------------------------------------------ */

/** Résultat unique de l'endpoint /find/:title */
export interface HeiwaFindResult {
  type: "movie" | "tv";
  tmdb: number;
  title: string;
  year?: number;
  kind?: string;
  ids?: { tmdb?: number; imdb?: string };
  languages?: string[];
}

/** Réponse complète de GET /find/:title */
export interface HeiwaFindResponse {
  query: string;
  results: HeiwaFindResult[];
}

/** Détails d'une série TV ou film — GET /api/v1/media/{type}/{tmdb} */
export interface HeiwaMedia {
  type: "movie" | "tv";
  tmdb: number;
  title: string;
  year?: number;
  kind?: string;
  languages?: string[];
  seasons?: HeiwaSeason[];
}

/** Une saison — retournée par GET /api/v1/media/{type}/{tmdb} */
export interface HeiwaSeason {
  season: number;
  episodeCount: number;
}

/** Un épisode — retourné par GET /api/v1/media/{type}/{tmdb}/episodes */
export interface HeiwaEpisode {
  season: number;
  episode: number;
  title?: string;
  still?: string;
  runtime?: number;
  languages?: string[];
}

/** Détails complets d'un animé avec saisons et épisodes */
export interface HeiwaAnimeDetails {
  matched: HeiwaMatchedAnime;
  seasons: HeiwaSeason[];
  episodes: HeiwaEpisode[];
}

/* ------------------------------------------------------------------ */
/*  heiwaFetch — fetch typé et tolérant aux erreurs                   */
/* ------------------------------------------------------------------ */

function extractShortBody(text: string): string {
  return text.slice(0, 200).replace(/\s+/g, " ").trim();
}

export async function heiwaFetch<T>(path: string): Promise<T> {
  if (!path || typeof path !== "string") {
    throw new Error("[HeiwaStream] chemin d'API invalide");
  }

  const fullUrl = `${HEIWA_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  console.log(`[HeiwaStream] GET ${fullUrl}`);

  const res = await fetch(fullUrl, {
    method: "GET",
    headers: heiwaHeaders,
    redirect: "follow",
  });

  const contentType = res.headers.get("content-type") ?? "";

  if (contentType.includes("text/html")) {
    const body = await res.text().catch(() => "");
    const short = extractShortBody(body);
    throw new Error(
      `[HeiwaStream] réponse HTML inattendue (${res.status}) pour ${fullUrl}${short ? `: ${short}` : ""}`,
    );
  }

  if (!res.ok) {
    let bodyText = "";
    try {
      bodyText = await res.text();
    } catch {
      /* ignore */
    }
    const short = extractShortBody(bodyText);
    console.error(
      `[HeiwaStream] ${res.status} ${fullUrl}${short ? ` — ${short}` : ""}`,
    );
    throw new Error(
      `[HeiwaStream] erreur API (${res.status})${short ? `: ${short}` : ""}`,
    );
  }

  return (await res.json()) as T;
}

/* ------------------------------------------------------------------ */
/*  Endpoints HeiwaStream (SEULEMENT /find selon la doc)              */
/* ------------------------------------------------------------------ */

/** Recherche d'animé par titre. GET /find/:title
 *  Réponse: { query: string, results: Array<{ type, tmdb, title, year?, kind?, ids?, languages? }> }
 *  Note: les espaces doivent être encodés en '+' (pas %20) pour éviter l'erreur 505.
 */
export async function heiwaSearchAnime(title: string): Promise<HeiwaFindResult[]> {
  if (!title || typeof title !== "string" || title.trim().length === 0) {
    throw new Error("[HeiwaStream] titre de recherche requis");
  }

  // Nettoie le titre pour l'URL : espaces -> +, suppression ponctuation problématique
  const cleanTitle = cleanTitleForPath(title);
  if (!cleanTitle) {
    throw new Error("[HeiwaStream] titre invalide après nettoyage");
  }

  const path = `/find/${cleanTitle}`;
  const fullUrl = `${HEIWA_BASE_URL}${path}`;
  console.log(`[HeiwaStream] GET ${fullUrl} (titre original: "${title}")`);

  const res = await fetch(fullUrl, {
    method: "GET",
    headers: heiwaHeaders,
    redirect: "follow",
  });

  const contentType = res.headers.get("content-type") ?? "";

  if (contentType.includes("text/html")) {
    const body = await res.text().catch(() => "");
    const short = extractShortBody(body);
    throw new Error(
      `[HeiwaStream] réponse HTML inattendue (${res.status}) pour ${fullUrl}${short ? `: ${short}` : ""}`,
    );
  }

  if (!res.ok) {
    let bodyText = "";
    try {
      bodyText = await res.text();
    } catch {
      /* ignore */
    }
    const short = extractShortBody(bodyText);
    console.error(
      `[HeiwaStream] ${res.status} ${fullUrl}${short ? ` — ${short}` : ""}`,
    );
    throw new Error(
      `[HeiwaStream] erreur API (${res.status})${short ? `: ${short}` : ""}`,
    );
  }

  const rawJson = await res.json();
  console.log(`[HeiwaStream] réponse brute /find:`, JSON.stringify(rawJson).slice(0, 500));

  // Format réel de l'API : { query: string, results: HeiwaFindResult[] }
  if (rawJson && typeof rawJson === "object" && Array.isArray(rawJson.results)) {
    return rawJson.results as HeiwaFindResult[];
  }

  // Fallback si l'API change de format
  if (Array.isArray(rawJson)) {
    return rawJson as HeiwaFindResult[];
  }

  return [];
}

/* ------------------------------------------------------------------ */
/*  Détails média et épisodes — GET /api/v1/media/{type}/{tmdb}       */
/* ------------------------------------------------------------------ */

/** Détails d'une série TV ou film (inclut la liste des saisons). */
export async function heiwaGetMedia(
  type: "tv" | "movie",
  tmdb: number,
): Promise<HeiwaMedia | null> {
  const path = `/media/${type}/${tmdb}`;
  const fullUrl = `${HEIWA_BASE_URL}${path}`;
  console.log(`[HeiwaStream] GET ${fullUrl}`);

  try {
    const res = await fetch(fullUrl, {
      method: "GET",
      headers: heiwaHeaders,
      redirect: "follow",
    });

    const contentType = res.headers.get("content-type") ?? "";

    if (contentType.includes("text/html")) {
      const body = await res.text().catch(() => "");
      const short = extractShortBody(body);
      throw new Error(
        `[HeiwaStream] réponse HTML inattendue (${res.status}) pour ${fullUrl}${short ? `: ${short}` : ""}`,
      );
    }

    if (!res.ok) {
      let bodyText = "";
      try {
        bodyText = await res.text();
      } catch {
        /* ignore */
      }
      const short = extractShortBody(bodyText);
      console.error(
        `[HeiwaStream] ${res.status} ${fullUrl}${short ? ` — ${short}` : ""}`,
      );
      return null;
    }

    const data = (await res.json()) as HeiwaMedia;
    console.log(
      `[HeiwaStream] média chargé: tmdb=${tmdb}, type=${type}, saisons=${data.seasons?.length ?? 0}`,
    );
    return data;
  } catch (err) {
    console.error(`[HeiwaStream] échec chargement média ${tmdb}:`, err);
    return null;
  }
}

/** Liste des épisodes d'une série TV. GET /api/v1/media/{type}/{tmdb}/episodes */
export async function heiwaGetEpisodes(
  type: "tv",
  tmdb: number,
): Promise<HeiwaEpisode[]> {
  const path = `/media/${type}/${tmdb}/episodes`;
  const fullUrl = `${HEIWA_BASE_URL}${path}`;
  console.log(`[HeiwaStream] GET ${fullUrl}`);

  try {
    const res = await fetch(fullUrl, {
      method: "GET",
      headers: heiwaHeaders,
      redirect: "follow",
    });

    const contentType = res.headers.get("content-type") ?? "";

    if (contentType.includes("text/html")) {
      const body = await res.text().catch(() => "");
      const short = extractShortBody(body);
      throw new Error(
        `[HeiwaStream] réponse HTML inattendue (${res.status}) pour ${fullUrl}${short ? `: ${short}` : ""}`,
      );
    }

    if (!res.ok) {
      let bodyText = "";
      try {
        bodyText = await res.text();
      } catch {
        /* ignore */
      }
      const short = extractShortBody(bodyText);
      console.error(
        `[HeiwaStream] ${res.status} ${fullUrl}${short ? ` — ${short}` : ""}`,
      );
      return [];
    }

    const raw = (await res.json()) as HeiwaEpisode[] | { episodes: HeiwaEpisode[] };
    const episodes: HeiwaEpisode[] = Array.isArray(raw) ? raw : raw.episodes ?? [];

    // Trier par saison puis épisode croissant
    episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);

    console.log(
      `[HeiwaStream] épisodes chargés: tmdb=${tmdb}, count=${episodes.length}`,
    );
    return episodes;
  } catch (err) {
    console.error(`[HeiwaStream] échec chargement épisodes ${tmdb}:`, err);
    return [];
  }
}

/** Récupère les détails complets (média + épisodes) pour un animé HeiwaStream.
 * Filtre strictement season > 0 (exclut la saison 0 / Spéciaux). */
export async function heiwaGetAnimeDetails(
  type: "tv" | "movie",
  tmdb: number,
): Promise<HeiwaAnimeDetails | null> {
  const media = await heiwaGetMedia(type, tmdb);
  if (!media) return null;

  // Filtrer les saisons : exclure season === 0 (Spéciaux)
  const seasons = (media.seasons ?? [])
    .filter((s) => s.season > 0)
    .sort((a, b) => a.season - b.season);

  let episodes: HeiwaEpisode[] = [];
  if (type === "tv") {
    episodes = await heiwaGetEpisodes(type, tmdb);
    // Filtrer les épisodes de la saison 0
    episodes = episodes.filter((e) => e.season > 0);
  }

  const details: HeiwaAnimeDetails = {
    matched: {
      tmdb: media.tmdb,
      type: media.type,
      title: media.title,
      languages: media.languages,
    },
    seasons,
    episodes,
  };

  console.log(
    `[HeiwaStream] détails complets: tmdb=${tmdb}, saisons=${seasons.length}, épisodes=${episodes.length}`,
  );
  return details;
}

/* ------------------------------------------------------------------ */
/*  Matching AniList → HeiwaStream                                    */
/* ------------------------------------------------------------------ */

/** Normalise une chaîne pour comparaison (minuscules, sans accents/ponctuation). */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // supprime les accents
    .replace(/[^\w\s]/g, " ") // remplace la ponctuation par des espaces
    .replace(/\s+/g, " ")
    .trim();
}

/** Extrait les variantes de titre d'un animé AniList, dans l'ordre de priorité. */
export function anilistTitleVariants(
  title: { romaji: string | null; english: string | null; native: string | null },
  synonyms: string[] | null | undefined,
): string[] {
  const variants: string[] = [];
  const seen = new Set<string>();

  const add = (raw: string | null | undefined) => {
    if (!raw || typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    variants.push(trimmed);
  };

  add(title.romaji);
  add(title.english);
  add(title.native);
  if (synonyms) {
    for (const s of synonyms!) add(s);
  }

  /* Version nettoyée : supprime le sous-titre après ":", remplace ’ par ', supprime espaces superflus. */
  for (const v of [...variants]) {
    const cleaned = v
      .split(":")[0]!
      .replace(/’/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      variants.push(cleaned);
    }
  }

  return variants;
}

/** Résultat du matching AniList → HeiwaStream */
export interface HeiwaMatchedAnime {
  tmdb: number;
  type: "tv" | "movie";
  title: string;
  languages?: string[] | undefined;
}

/**
 * Trouve un animé HeiwaStream à partir des données AniList (matching par titre).
 * Retourne { tmdb, type, title, languages } ou null si aucune correspondance.
 */
export async function findHeiwaAnimeForAniList(
  anime: {
    title: { romaji: string | null; english: string | null; native: string | null };
    synonyms?: string[] | null | undefined;
  },
): Promise<HeiwaMatchedAnime | null> {
  const variants = anilistTitleVariants(anime.title, anime.synonyms ?? null);
  console.log(
    `[HeiwaStream] titres testés pour le matching: ${variants.join(", ")}`,
  );

  for (const variant of variants) {
    try {
      const results = await heiwaSearchAnime(variant);

      for (const candidate of results) {
        // L'API retourne tmdb directement, ou dans ids.tmdb
        const tmdb = candidate.tmdb ?? candidate.ids?.tmdb;
        if (!tmdb || typeof tmdb !== "number") continue;

        const candTitle = normalize(candidate.title);
        const variantNorm = normalize(variant);
        if (
          candTitle === variantNorm ||
          candTitle.includes(variantNorm) ||
          variantNorm.includes(candTitle)
        ) {
          const matched: HeiwaMatchedAnime = {
            tmdb,
            type: candidate.type,
            title: candidate.title,
            languages: candidate.languages,
          };
          console.log(`[HeiwaStream] correspondance trouvée:`, matched);
          return matched;
        }
      }
    } catch (err) {
      console.error(`[HeiwaStream] échec recherche "${variant}":`, err);
      continue;
    }
  }

  console.log(`[HeiwaStream] aucune correspondance HeiwaStream trouvée`);
  return null;
}

/* ------------------------------------------------------------------ */
/*  Schémas Zod pour validation des entrées server functions          */
/* ------------------------------------------------------------------ */

export const HeiwaAniListMatchSchema = z.object({
  title: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }),
  synonyms: z.array(z.string()).optional().nullable(),
});

export type HeiwaAniListMatchInput = z.infer<typeof HeiwaAniListMatchSchema>;