import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/* ============================================================================
  HeiwaStream â€” proxy serveur (anti-CORS, aucune clÃ© exposÃ©e cÃ´tÃ© client)
============================================================================ */

const HEIWA_API_URL =
  (process.env as { VITE_HEIWA_API_URL?: string; HEIWA_API_URL?: string }).VITE_HEIWA_API_URL ??
  (process.env as { VITE_HEIWA_API_URL?: string; HEIWA_API_URL?: string }).HEIWA_API_URL ??
  "https://heiwastream.fr/api/v1";
const HEIWA_API_KEY =
  (process.env as { VITE_HEIWA_API_KEY?: string; HEIWA_API_KEY?: string }).VITE_HEIWA_API_KEY ??
  (process.env as { VITE_HEIWA_API_KEY?: string; HEIWA_API_KEY?: string }).HEIWA_API_KEY;

/* --------------------------- Types partagÃ©s --------------------------- */

export interface HeiwaSearchResult {
  id: string;
  title: string;
  synonyms: string[];
  poster: string | null;
  score: number;
}

export interface HeiwaSource {
  server: string;
  label: string;
  language: "VOSTFR" | "VF";
  url: string;
}

export interface HeiwaEpisode {
  episode: number;
  title: string | null;
  sources: HeiwaSource[];
}

export interface HeiwaSeason {
  season: number;
  label: string;
  episodes: HeiwaEpisode[];
}

export interface HeiwaAnimeDetails {
  id: string;
  title: string;
  synonyms: string[];
  poster: string | null;
  banner: string | null;
  year: number | null;
  type: string | null;
  status: string | null;
  seasons: HeiwaSeason[];
}

export interface HeiwaError {
  available: false;
  reason: string;
}

export interface HeiwaSuccess<T> {
  available: true;
  data: T;
}

export type HeiwaResult<T> = HeiwaSuccess<T> | HeiwaError;

/* --------------------------- Utilitaires --------------------------- */

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b(saison|season|episode|Ã©p|vf|vostfr|hd|french|japanese)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripSubtitle(title: string): string {
  return title
    .split(/[:\-â€“â€”]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .shift() ?? ''
    .trim();
}

function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeTitleForMatch(title: string): string {
  return stripAccents(
    normalizeTitle(stripSubtitle(title))
  ).toLowerCase();
}

function scoreMatch(queryNorm: string, candidateNorm: string): number {
  if (queryNorm === candidateNorm) return 100;
  if (candidateNorm.includes(queryNorm)) return 80;
  if (queryNorm.includes(candidateNorm)) return 60;
  const qWords = queryNorm.split(" ").filter(Boolean);
  const cWords = candidateNorm.split(" ").filter(Boolean);
  const common = qWords.filter((w) => cWords.includes(w)).length;
  return qWords.length ? Math.round((common / qWords.length) * 50) : 0;
}

/* --------------------------- Fetch interne (serveur uniquement) --------------------------- */

async function heiwaFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!HEIWA_API_URL) {
    throw new Error(
      "HEIWA_API_URL n'est pas dÃ©finie. Ajoutez VITE_HEIWA_API_URL ou HEIWA_API_URL aux variables d'environnement.",
    );
  }

  const fullUrl = `${HEIWA_API_URL}${path}`;
  console.log(`[HeiwaStream] Fetch: ${fullUrl}`);

  const headers: HeadersInit = {
    Accept: "application/json",
    "User-Agent": "Nocturia",
    "Origin": "https://heiwastream.fr/",
  };
  if (HEIWA_API_KEY) {
    (headers as Record<string, string>)["Authorization"] = `Bearer ${HEIWA_API_KEY}`;
  }

  const res = await fetch(fullUrl, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string>) },
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");

    // DÃ©tection du challenge Cloudflare (Just a moment / __cf_chl_opt / text/html)
    const contentType = res.headers.get("content-type") || "";
    const isCloudflareChallenge =
      bodyText.includes("Just a moment") ||
      bodyText.includes("__cf_chl_opt") ||
      bodyText.includes("cf-chl-widget") ||
      contentType.includes("text/html");

    if (isCloudflareChallenge) {
      throw new Error(
        `HeiwaStream ${res.status} Cloudflare challenge dÃ©tectÃ© (accÃ¨s bloquÃ© par Cloudflare). VÃ©rifiez les en-tÃªtes User-Agent/Referer ou utilisez une clÃ© API valide.`,
      );
    }

    throw new Error(
      `HeiwaStream ${res.status} ${res.statusText}${bodyText ? ` | ${bodyText}` : ""}`,
    );
  }
  return res;
}

/* --------------------------- Server functions --------------------------- */

/** Recherche un animÃ© HeiwaStream par titre (AniList). */
export const searchHeiwaAnime = createServerFn()
  .validator(z.object({ query: z.string().min(1) }))
  .handler(async ({ data }) => {
    try {
      const res = await heiwaFetch(`/find/${encodeURIComponent(data.query)}`);
      const json = await res.json();
      const rawResults = json.results ?? json.data ?? json.items ?? [];
      const results: HeiwaSearchResult[] = rawResults
        .map((r: any): HeiwaSearchResult | null => {
          const id = r.id ?? r.slug ?? r._id;
          if (!id || id === "undefined" || String(id).trim().length === 0) return null;
          return {
            id: String(id),
            title: r.title ?? r.name ?? "",
            synonyms: Array.isArray(r.synonyms) ? r.synonyms : [],
            poster: r.poster ?? r.image ?? null,
            score: typeof r.score === "number" ? r.score : 0,
          };
        })
        .filter((r: HeiwaSearchResult | null): r is HeiwaSearchResult => r !== null);
      return { available: true, data: results } as HeiwaResult<HeiwaSearchResult[]>;
    } catch (err) {
      return { available: false, reason: err instanceof Error ? err.message : "Erreur HeiwaStream inconnue" };
    }
  });

/** RÃ©cupÃ¨re les dÃ©tails complets (saisons, Ã©pisodes, sources) d'un animÃ© HeiwaStream. */
export const getHeiwaAnime = createServerFn()
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    if (!data.id || data.id === "undefined" || data.id.trim().length === 0) {
      return { available: false, reason: "Identifiant HeiwaStream invalide." };
    }
    try {
      const res = await heiwaFetch(`/anime/${encodeURIComponent(data.id)}`);
      const json = await res.json();
      const details: HeiwaAnimeDetails = {
        id: String(json.id ?? json.slug ?? json._id ?? data.id),
        title: json.title ?? json.name ?? "",
        synonyms: Array.isArray(json.synonyms) ? json.synonyms : [],
        poster: json.poster ?? json.image ?? null,
        banner: json.banner ?? null,
        year: json.year ?? null,
        type: json.type ?? null,
        status: json.status ?? null,
        seasons: Array.isArray(json.seasons)
          ? json.seasons.map((s: any) => ({
              season: s.season ?? s.number ?? 1,
              label: s.label ?? `Saison ${s.season ?? s.number ?? 1}`,
              episodes: Array.isArray(s.episodes)
                ? s.episodes.map((e: any) => ({
                    episode: e.episode ?? e.number ?? 0,
                    title: e.title ?? null,
                    sources: Array.isArray(e.sources)
                      ? e.sources.map((src: any) => ({
                          server: src.server ?? src.name ?? "Lecteur",
                          label: src.label ?? src.server ?? src.name ?? "Lecteur",
                          language: src.language === "VF" ? "VF" : "VOSTFR",
                          url: src.url ?? src.embed ?? src.link ?? "",
                        }))
                      : [],
                  }))
                : [],
            }))
          : [],
      };
      return { available: true, data: details } as HeiwaResult<HeiwaAnimeDetails>;
    } catch (err) {
      return { available: false, reason: err instanceof Error ? err.message : "Erreur HeiwaStream inconnue" };
    }
  });

/** RÃ©cupÃ¨re les sources/embeds d'un Ã©pisode prÃ©cis. */
export const getHeiwaEpisodeSources = createServerFn()
  .validator(
    z.object({
      animeId: z.string(),
      season: z.number().min(1),
      episode: z.number().min(1),
      language: z.enum(["VOSTFR", "VF"]),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const res = await heiwaFetch(
        `/anime/${encodeURIComponent(data.animeId)}/season/${data.season}/episode/${data.episode}?lang=${data.language}`,
      );
      const json = await res.json();
      const sources: HeiwaSource[] = Array.isArray(json.sources)
        ? json.sources.map((src: any) => ({
            server: src.server ?? src.name ?? "Lecteur",
            label: src.label ?? src.server ?? src.name ?? "Lecteur",
            language: src.language === "VF" ? "VF" : "VOSTFR",
            url: src.url ?? src.embed ?? src.link ?? "",
          }))
        : [];
      return { available: true, data: sources } as HeiwaResult<HeiwaSource[]>;
    } catch (err) {
      return { available: false, reason: err instanceof Error ? err.message : "Erreur HeiwaStream inconnue" };
    }
  });

/* --------------------------- Correspondance AniList â†’ HeiwaStream --------------------------- */

/**
 * Trouve le meilleur rÃ©sultat HeiwaStream parmi une liste de candidats
 * en comparant les titres AniList (romaji, english, native, synonyms).
 * Teste plusieurs variantes de titre si la premiÃ¨re ne renvoie rien.
 */
export function matchHeiwaAnime(
  anilistTitles: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
    synonyms?: string[];
  },
  candidates: HeiwaSearchResult[],
): HeiwaSearchResult | null {
  if (candidates.length === 0) return null;

  // Construire la liste des titres Ã  tester, par ordre de prioritÃ©
  const queryTitles: string[] = [];
  if (anilistTitles.english) queryTitles.push(anilistTitles.english);
  if (anilistTitles.romaji) queryTitles.push(anilistTitles.romaji);
  if (anilistTitles.native) queryTitles.push(anilistTitles.native);
  queryTitles.push(...(anilistTitles.synonyms ?? []));

  // Normaliser les titres de candidats une seule fois
  const candidatesNorm = candidates.map((c) => ({
    cand: c,
    norm: normalizeTitleForMatch(c.title),
    synNorms: c.synonyms.map(normalizeTitleForMatch),
  }));

  // Essayer chaque titre jusqu'Ã  trouver une correspondance
  for (const q of queryTitles) {
    const qNorm = normalizeTitleForMatch(q);

    for (const { cand, norm: candNorm, synNorms: candSynNorms } of candidatesNorm) {
      let s = scoreMatch(qNorm, candNorm);
      if (s > 0) {
        console.log(
          `[HeiwaStream] Match trouvÃ©: "${q}" (norm: "${qNorm}") â†” "${cand.title}" (norm: "${candNorm}") score=${s}`,
        );
        return cand;
      }
      for (const syn of candSynNorms) {
        const ss = scoreMatch(qNorm, syn);
        if (ss > 0) {
          console.log(
            `[HeiwaStream] Match trouvÃ©: "${q}" (norm: "${qNorm}") â†” synonyme "${syn}" (norm: "${candSynNorms[candSynNorms.indexOf(syn)]}") score=${ss}`,
          );
          return cand;
        }
      }
    }
  }

  // Aucun match trouvÃ© : logger pour diagnostic
  console.warn(
    `[HeiwaStream] Aucun match trouvÃ©. Titres testÃ©s: ${JSON.stringify(queryTitles)}. ` +
      `Candidats reÃ§us: ${JSON.stringify(candidates.map((c) => ({ id: c.id, title: c.title, synonyms: c.synonyms })))}`,
  );

  return null;
}

