import fs from "node:fs";
import path from "node:path";
import {
  ANIME_PAGES_PER_SHARD,
  ANIME_PER_PAGE,
  ANIME_SITEMAP_SHARD_COUNT,
  buildAnimeShardSitemapXml,
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildStaticPagesSitemapXml,
  formatIsoDate,
  resolveCanonicalOrigin,
  setServerSlugResolver,
  type AnimeSitemapEntry,
} from "./seo";
import { isBlockedAdultAnime } from "./content-safety";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const SHARD_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedShard {
  entries: AnimeSitemapEntry[];
  fetchedAt: number;
}

const shardCache = new Map<number, CachedShard>();
let cachedStaticSitemapXml: string | null | undefined;
let cachedStaticPagesXml: string | null | undefined;
let cachedStaticAnimeBlocks: string[] | null | undefined;
let cachedSitemapSlugToId: Map<string, number> | undefined;
let cachedSitemapIdToSlug: Map<number, string> | undefined;

function readPublicFile(filename: string): string | null {
  try {
    const candidates = [
      path.resolve(process.cwd(), "public", filename),
      path.resolve(process.cwd(), "dist", "client", filename),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath, "utf8");
      }
    }
  } catch {
    // Fallback to dynamic generation if filesystem is unavailable
  }
  return null;
}

function getStaticSitemapXml(): string | null {
  if (cachedStaticSitemapXml === undefined) {
    cachedStaticSitemapXml = readPublicFile("sitemap.xml");
  }
  return cachedStaticSitemapXml;
}

function ensureSitemapIndexes(): {
  slugToId: Map<string, number>;
  idToSlug: Map<number, string>;
} {
  if (cachedSitemapSlugToId === undefined || cachedSitemapIdToSlug === undefined) {
    const slugToId = new Map<string, number>();
    const idToSlug = new Map<number, string>();
    const full = getStaticSitemapXml();
    if (full) {
      for (const m of full.matchAll(
        /<url><loc>https?:\/\/[^/]+\/anime\/([^<]+)<\/loc>([\s\S]*?)<\/url>/g,
      )) {
        const entrySlug = m[1];
        const block = m[2] ?? "";
        if (!entrySlug) continue;
        const imgLoc = /<image:loc>([^<]+)<\/image:loc>/.exec(block)?.[1] ?? "";
        const idMatch = /\/(?:bx|nx|b|n)?(\d+)(?:[-.])/.exec(imgLoc) || /^(\d+)$/.exec(entrySlug);
        if (idMatch) {
          const id = Number(idMatch[1]);
          if (Number.isSafeInteger(id) && id > 0) {
            if (!slugToId.has(entrySlug)) slugToId.set(entrySlug, id);
            if (!idToSlug.has(id)) idToSlug.set(id, entrySlug);
          }
        }
      }
    }
    cachedSitemapSlugToId = slugToId;
    cachedSitemapIdToSlug = idToSlug;
  }
  return {
    slugToId: cachedSitemapSlugToId,
    idToSlug: cachedSitemapIdToSlug,
  };
}

export function lookupSitemapAnimeIdBySlug(slug: string): number | null {
  return ensureSitemapIndexes().slugToId.get(slug) ?? null;
}

export function lookupCanonicalSlugById(id: number): string | null {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return ensureSitemapIndexes().idToSlug.get(id) ?? null;
}

setServerSlugResolver(lookupSitemapAnimeIdBySlug);

function getStaticPagesSitemapXml(): string | null {
  if (cachedStaticPagesXml === undefined) {
    cachedStaticPagesXml = readPublicFile("sitemap-pages.xml");
  }
  return cachedStaticPagesXml;
}

function getStaticAnimeShardXml(shardIndex: number): string | null {
  if (cachedStaticAnimeBlocks === undefined) {
    const full = getStaticSitemapXml();
    if (!full) {
      cachedStaticAnimeBlocks = null;
    } else {
      const matches = full.match(/<url><loc>[^<]*\/anime\/[^<]*<\/loc>[\s\S]*?<\/url>/g);
      cachedStaticAnimeBlocks = matches && matches.length > 0 ? matches : null;
    }
  }
  if (!cachedStaticAnimeBlocks || cachedStaticAnimeBlocks.length === 0) return null;

  const chunkSize = Math.ceil(cachedStaticAnimeBlocks.length / ANIME_SITEMAP_SHARD_COUNT);
  const start = (shardIndex - 1) * chunkSize;
  const slice = cachedStaticAnimeBlocks.slice(start, start + chunkSize);
  if (slice.length === 0) return null;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...slice,
    "</urlset>",
    "",
  ].join("\n");
}

interface AniListSitemapMediaNode {
  id: number;
  isAdult?: boolean | null;
  genres?: string[] | null;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  } | null;
  coverImage?: {
    large?: string | null;
  } | null;
  updatedAt?: number | null;
  status?: string | null;
}

interface AniListShardResponse {
  data?: Record<string, { media?: AniListSitemapMediaNode[] | null } | null>;
}

function buildShardGraphqlQuery(shardIndex: number): string {
  const startPage = (shardIndex - 1) * ANIME_PAGES_PER_SHARD + 1;
  const blocks: string[] = [];
  for (let offset = 0; offset < ANIME_PAGES_PER_SHARD; offset += 1) {
    const page = startPage + offset;
    blocks.push(
      `p${offset + 1}: Page(page: ${page}, perPage: ${ANIME_PER_PAGE}) { media(type: ANIME, isAdult: false, genre_not_in: ["Hentai"], sort: POPULARITY_DESC) { id isAdult genres title { english romaji native } coverImage { large } updatedAt status } }`,
    );
  }
  return `query { ${blocks.join(" ")} }`;
}

async function fetchAnimeShardEntries(
  shardIndex: number,
): Promise<{ entries: AnimeSitemapEntry[]; fresh: boolean }> {
  const cached = shardCache.get(shardIndex);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < SHARD_CACHE_TTL_MS) {
    return { entries: cached.entries, fresh: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "NocturiaSEO/1.0 (+https://nocturia-ten.vercel.app)",
      },
      body: JSON.stringify({ query: buildShardGraphqlQuery(shardIndex) }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`AniList sitemap HTTP ${res.status}`);
    }

    const json = (await res.json()) as AniListShardResponse;
    const entries: AnimeSitemapEntry[] = [];

    if (json.data) {
      for (let offset = 1; offset <= ANIME_PAGES_PER_SHARD; offset += 1) {
        const list = json.data[`p${offset}`]?.media;
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          if (!item || typeof item.id !== "number") continue;
          if (isBlockedAdultAnime(item)) continue;
          const title =
            item.title?.english || item.title?.romaji || item.title?.native || `Anime ${item.id}`;
          entries.push({
            id: item.id,
            title,
            imageUrl: item.coverImage?.large ?? null,
            updatedAt: item.updatedAt ?? null,
            status: item.status ?? null,
          });
        }
      }
    }

    if (entries.length > 0) {
      shardCache.set(shardIndex, { entries, fetchedAt: now });
      return { entries, fresh: true };
    }
  } catch (err) {
    console.warn(`[seo] anime sitemap shard ${shardIndex} fetch warning:`, err);
  } finally {
    clearTimeout(timeout);
  }

  if (cached) {
    return { entries: cached.entries, fresh: false };
  }
  return { entries: [], fresh: false };
}

function makeXmlResponse(body: string, cacheControl: string, isHead: boolean): Response {
  return new Response(isHead ? null : body, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": cacheControl,
    },
  });
}

export async function handleSeoRoutes(request: Request): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;

  const url = new URL(request.url);
  const { pathname } = url;
  const isHead = request.method === "HEAD";
  const origin = resolveCanonicalOrigin(request.url, process.env["SITE_URL"] || null);

  if (pathname === "/robots.txt") {
    return new Response(isHead ? null : buildRobotsTxt(origin), {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=3600, s-maxage=86400",
      },
    });
  }

  if (pathname === "/sitemap.xml") {
    const staticXml = getStaticSitemapXml();
    if (staticXml) {
      return makeXmlResponse(
        staticXml,
        "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        isHead,
      );
    }
    const fallbackXml = buildStaticPagesSitemapXml(origin);
    return makeXmlResponse(fallbackXml, "public, max-age=3600, s-maxage=3600", isHead);
  }

  if (pathname === "/sitemap_index.xml") {
    const staticXml = getStaticSitemapXml();
    const lastmodMatch = staticXml?.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/);
    const lastmod = lastmodMatch?.[1] ?? formatIsoDate();
    const indexXml = buildSitemapIndexXml(origin, ANIME_SITEMAP_SHARD_COUNT, lastmod);
    return makeXmlResponse(
      indexXml,
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      isHead,
    );
  }

  if (pathname === "/sitemap-pages.xml") {
    const xml = getStaticPagesSitemapXml() ?? buildStaticPagesSitemapXml(origin);
    return makeXmlResponse(
      xml,
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      isHead,
    );
  }

  const shardMatch = /^\/sitemap-animes-(\d+)\.xml$/.exec(pathname);
  if (shardMatch) {
    const shardIndex = Number(shardMatch[1]);
    if (!Number.isInteger(shardIndex) || shardIndex < 1 || shardIndex > ANIME_SITEMAP_SHARD_COUNT) {
      return new Response("Sitemap shard not found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    const staticShard = getStaticAnimeShardXml(shardIndex);
    if (staticShard) {
      return makeXmlResponse(
        staticShard,
        "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        isHead,
      );
    }

    const { entries, fresh } = await fetchAnimeShardEntries(shardIndex);
    const xml = buildAnimeShardSitemapXml(origin, entries);
    const cacheControl =
      fresh && entries.length > 0
        ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
        : "no-store";

    return makeXmlResponse(xml, cacheControl, isHead);
  }

  const animeMatch = /^\/anime\/([^/]+)$/.exec(pathname);
  if (animeMatch) {
    let rawParam = "";
    try {
      rawParam = decodeURIComponent(animeMatch[1] ?? "").trim();
    } catch {
      return null;
    }
    if (!rawParam) return null;

    // Never redirect canonical slugs (including titles that naturally start with numbers like 86-eighty-six)
    if (lookupSitemapAnimeIdBySlug(rawParam) !== null) {
      return null;
    }

    const legacyMatch = /^(\d+)(?:-.+)?$/.exec(rawParam);
    if (legacyMatch) {
      const legacyId = Number(legacyMatch[1]);
      if (Number.isSafeInteger(legacyId) && legacyId > 0) {
        const canonicalSlug = lookupCanonicalSlugById(legacyId);
        if (canonicalSlug && canonicalSlug !== rawParam) {
          return new Response(null, {
            status: 301,
            headers: {
              location: `/anime/${encodeURIComponent(canonicalSlug)}${url.search}`,
              "cache-control": "public, max-age=86400, s-maxage=604800",
            },
          });
        }
      }
    }
  }

  return null;
}
