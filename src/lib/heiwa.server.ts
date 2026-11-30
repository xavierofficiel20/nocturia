import { z } from "zod";

/* ============================================================================
  HeiwaStream API client — serveur uniquement (TanStack Start / Nitropack)
============================================================================ */

const RAW_BASE =
  process.env["HEIWA_API_URL"] ??
  process.env["VITE_HEIWA_API_URL"] ??
  "https://heiwastream.fr/api/v1";

/* Supprime tout slash final pour éviter les doubles slashs à la concaténation. */
export const HEIWA_BASE_URL = RAW_BASE.replace(/\/+$/, "");

export const HEIWA_API_KEY =
  process.env["HEIWA_API_KEY"] ?? process.env["VITE_HEIWA_API_KEY"] ?? "";

/* En-têtes conformes à la documentation officielle de l'API HeiwaStream. */
const heiwaHeaders: HeadersInit = {
  Authorization: `Bearer ${HEIWA_API_KEY}`,
  "User-Agent": "Nocturia",
  Accept: "application/json",
};

/* ------------------------------------------------------------------ */
/*  Types de réponse HeiwaStream                                      */
/* ------------------------------------------------------------------ */

export interface HeiwaAnime {
  id: string | number;
  slug?: string;
  title: string;
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
  synonyms?: string[] | null;
  description?: string | null;
  coverImage?: string | null;
  bannerImage?: string | null;
  status?: string | null;
  format?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  duration?: number | null;
  studios?: string[] | null;
  genres?: string[] | null;
  averageScore?: number | null;
  popularity?: number | null;
  trailer?: { id: string; site: string } | null;
  nextAiringEpisode?: { episode: number } | null;
}

export interface HeiwaSeason {
  id: string | number;
  animeId: string | number;
  number: number;
  title?: string | null;
  episodeCount?: number | null;
}

export interface HeiwaEpisode {
  id: string | number;
  animeId: string | number;
  seasonId?: string | number | null;
  seasonNumber?: number | null;
  number: number;
  title?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
}

export interface HeiwaSource {
  id: string | number;
  episodeId: string | number;
  language: "VOSTFR" | "VF";
  quality: string;
  url: string;
  isM3u8?: boolean;
  isIframe?: boolean;
}

/* ------------------------------------------------------------------ */
/*  heiwaFetch — fetch typé et tolérant aux erreurs                   */
/* ------------------------------------------------------------------ */

function isValidId(value: unknown): value is string | number {
  if (value === undefined || value === null) return false;
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 && trimmed !== "undefined";
  }
  return false;
}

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

  /* Si la réponse est du HTML (challenge Cloudflare, page d'erreur, etc.),
     on ne renvoie jamais le HTML brut au frontend. */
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
/*  Gardes d'identifiants                                             */
/* ------------------------------------------------------------------ */

function requireId(label: string, value: unknown): string | number {
  if (!isValidId(value)) {
    throw new Error(`[HeiwaStream] identifiant "${label}" invalide ou manquant`);
  }
  return value as string | number;
}

/* ------------------------------------------------------------------ */
/*  Endpoints HeiwaStream                                             */
/* ------------------------------------------------------------------ */

/** Recherche d'animé par titre. GET /find/:title */
export async function heiwaSearchAnime(title: string): Promise<HeiwaAnime[]> {
  if (!title || typeof title !== "string" || title.trim().length === 0) {
    throw new Error("[HeiwaStream] titre de recherche requis");
  }

  const path = `/find/${encodeURIComponent(title.trim())}`;
  const fullUrl = `${HEIWA_BASE_URL}${path}`;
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

  const rawJson = await res.json();
  console.log(`[HeiwaStream] réponse brute /find:`, JSON.stringify(rawJson).slice(0, 500));

  // Gestion des différents formats de réponse possibles
  let results: HeiwaAnime[] = [];
  if (Array.isArray(rawJson)) {
    results = rawJson;
  } else if (rawJson && typeof rawJson === "object") {
    if (Array.isArray(rawJson.results)) {
      results = rawJson.results;
    } else if (Array.isArray(rawJson.data)) {
      results = rawJson.data;
    } else if (Array.isArray(rawJson.anime)) {
      results = rawJson.anime;
    } else if (isValidId(rawJson.id)) {
      results = [rawJson];
    }
  }

  return results;
}

/** Détails d'un animé. GET /anime/:id */
export async function heiwaGetAnime(id: string | number): Promise<HeiwaAnime> {
  requireId("animeId", id);
  return heiwaFetch<HeiwaAnime>(`/anime/${encodeURIComponent(String(id))}`);
}

/** Saisons d'un animé. GET /anime/:id/seasons */
export async function heiwaGetSeasons(
  animeId: string | number,
): Promise<HeiwaSeason[]> {
  requireId("animeId", animeId);
  return heiwaFetch<HeiwaSeason[]>(
    `/anime/${encodeURIComponent(String(animeId))}/seasons`,
  );
}

/** Épisodes d'une saison. GET /season/:seasonId/episodes */
export async function heiwaGetEpisodes(
  seasonId: string | number,
): Promise<HeiwaEpisode[]> {
  requireId("seasonId", seasonId);
  return heiwaFetch<HeiwaEpisode[]>(
    `/season/${encodeURIComponent(String(seasonId))}/episodes`,
  );
}

/** Source de lecture d'un épisode. GET /episode/:episodeId/source */
export async function heiwaGetEpisodeSource(
  episodeId: string | number,
): Promise<HeiwaSource[]> {
  requireId("episodeId", episodeId);
  return heiwaFetch<HeiwaSource[]>(
    `/episode/${encodeURIComponent(String(episodeId))}/source`,
  );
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

/**
 * Trouve un animé HeiwaStream à partir des données AniList (matching par titre).
 * Retourne null si aucune correspondance n'est trouvée.
 */
export async function findHeiwaAnimeForAniList(
  anime: {
    title: { romaji: string | null; english: string | null; native: string | null };
    synonyms?: string[] | null | undefined;
  },
): Promise<HeiwaAnime | null> {
  const variants = anilistTitleVariants(anime.title, anime.synonyms ?? null);
  console.log(
    `[HeiwaStream] titres testés pour le matching: ${variants.join(", ")}`,
  );

  for (const variant of variants) {
    try {
      const results = await heiwaSearchAnime(variant);
      const candidates = results.filter((c) => isValidId(c.id));

      for (const candidate of candidates) {
        const candTitle = normalize(candidate.title);
        const variantNorm = normalize(variant);
        if (candTitle === variantNorm || candTitle.includes(variantNorm) || variantNorm.includes(candTitle)) {
          return candidate;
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

export const HeiwaSearchSchema = z.object({
  title: z.string().min(1, "Le titre de recherche est requis"),
});

export const HeiwaAnimeIdSchema = z.object({
  id: z
    .string()
    .min(1, "L'identifiant d'animé est requis")
    .refine((v) => v !== "undefined", "Identifiant invalide"),
});

export const HeiwaSeasonIdSchema = z.object({
  seasonId: z
    .string()
    .min(1, "L'identifiant de saison est requis")
    .refine((v) => v !== "undefined", "Identifiant invalide"),
});

export const HeiwaEpisodeIdSchema = z.object({
  episodeId: z
    .string()
    .min(1, "L'identifiant d'épisode est requis")
    .refine((v) => v !== "undefined", "Identifiant invalide"),
});

export const HeiwaAniListMatchSchema = z.object({
  title: z.object({
    romaji: z.string().nullable(),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }),
  synonyms: z.array(z.string()).optional().nullable(),
});