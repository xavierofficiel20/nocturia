export const DEFAULT_SITE_URL = "https://nocturia-ten.vercel.app";
export const SITE_NAME = "Nocturia";
export const GOOGLE_VERIFICATION_FILENAME = "google9320e6ab5f5bb3bc.html";
export const GOOGLE_VERIFICATION_BODY = `google-site-verification: ${GOOGLE_VERIFICATION_FILENAME}`;

export const ANIME_SITEMAP_SHARD_COUNT = 20;
export const ANIME_PAGES_PER_SHARD = 5;
export const ANIME_PER_PAGE = 50;

export interface StaticSitemapRoute {
  path: string;
  changefreq: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority: string;
}

export const PUBLIC_STATIC_ROUTES: readonly StaticSitemapRoute[] = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/catalogue", changefreq: "daily", priority: "0.95" },
  { path: "/mentions-legales", changefreq: "yearly", priority: "0.3" },
  { path: "/cgu", changefreq: "yearly", priority: "0.3" },
] as const;

export const DISALLOWED_CRAWL_PATHS: readonly string[] = [
  "/api/",
  "/admin",
  "/connexion",
  "/profil",
  "/profils",
  "/ma-liste",
  "/parametres",
] as const;

export interface AnimeSitemapEntry {
  id: number;
  title: string;
  imageUrl?: string | null;
  updatedAt?: number | null;
  status?: string | null;
}

export interface AnimeSeoSummary {
  id: number;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
  };
  description: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  seasonYear: number | null;
  startYear: number | null;
  averageScore: number | null;
  popularity: number | null;
  genres: string[];
  studio: string | null;
  coverImage: string | null;
  bannerImage: string | null;
  isBlocked?: boolean;
}

const SLUG_CACHE_STORAGE_KEY = "nocturia.slug_cache.v1";
const SLUG_CACHE_MEMORY_MAX = 1500;
const SLUG_CACHE_STORAGE_MAX = 300;
const slugToIdMemoryCache = new Map<string, number>();

export interface AnimeSlugCandidate {
  id: number;
  isAdult?: boolean | null;
  popularity?: number | null;
  format?: string | null;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
    userPreferred?: string | null;
  } | null;
  synonyms?: readonly (string | null | undefined)[] | null;
}

export function slugifyAnimeTitle(title: string | null | undefined): string {
  if (!title) return "";
  const normalized = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (normalized.length <= 72) return normalized;
  const sliced = normalized.slice(0, 72);
  const lastDash = sliced.lastIndexOf("-");
  return (lastDash > 24 ? sliced.slice(0, lastDash) : sliced).replace(/-+$/g, "");
}

function setMemorySlugMapping(slug: string, id: number): void {
  if (!slug || !Number.isSafeInteger(id) || id <= 0) return;
  if (slugToIdMemoryCache.has(slug)) {
    slugToIdMemoryCache.delete(slug);
  } else if (slugToIdMemoryCache.size >= SLUG_CACHE_MEMORY_MAX) {
    const oldest = slugToIdMemoryCache.keys().next().value;
    if (oldest !== undefined) slugToIdMemoryCache.delete(oldest);
  }
  slugToIdMemoryCache.set(slug, id);
}

function readStorageSlugMap(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SLUG_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isSafeInteger(v) && v > 0 && k.length > 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function rememberAnimeSlug(id: number, titleOrSlug: string | null | undefined): void {
  if (!Number.isSafeInteger(id) || id <= 0 || !titleOrSlug) return;
  const slug = slugifyAnimeTitle(titleOrSlug);
  if (!slug) return;
  setMemorySlugMapping(slug, id);

  if (typeof window !== "undefined") {
    try {
      const current = readStorageSlugMap();
      if (current[slug] === id) return;
      const nextEntries = Object.entries(current).filter(([k]) => k !== slug);
      nextEntries.push([slug, id]);
      const trimmed = nextEntries.slice(-SLUG_CACHE_STORAGE_MAX);
      window.localStorage.setItem(
        SLUG_CACHE_STORAGE_KEY,
        JSON.stringify(Object.fromEntries(trimmed)),
      );
    } catch {
      // Ignore storage quota or private mode restrictions
    }
  }
}

let serverSlugResolver: ((slug: string) => number | null) | null = null;

export function setServerSlugResolver(resolver: ((slug: string) => number | null) | null): void {
  serverSlugResolver = resolver;
}

export function resolveRegisteredServerSlugId(raw: string | undefined | null): number | null {
  if (!raw || !serverSlugResolver) return null;
  const normalized = slugifyAnimeTitle(raw);
  if (!normalized) return null;
  const resolved = serverSlugResolver(normalized);
  if (resolved && Number.isSafeInteger(resolved) && resolved > 0) {
    setMemorySlugMapping(normalized, resolved);
    return resolved;
  }
  return null;
}

export function lookupCachedAnimeIdBySlug(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const normalized = slugifyAnimeTitle(raw);
  if (!normalized) return null;
  const mem = slugToIdMemoryCache.get(normalized);
  if (mem && Number.isSafeInteger(mem) && mem > 0) return mem;

  if (typeof window !== "undefined") {
    const stored = readStorageSlugMap();
    const hit = stored[normalized];
    if (hit && Number.isSafeInteger(hit) && hit > 0) {
      setMemorySlugMapping(normalized, hit);
      return hit;
    }
  }
  return null;
}

export function buildAnimeSlugParam(id: number, title?: string | null): string {
  const slug = slugifyAnimeTitle(title);
  if (!slug) return String(id);
  rememberAnimeSlug(id, slug);
  return slug;
}

export function parseAnimeIdParam(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const match = /^(\d+)(?:-.*)?$/.exec(raw.trim());
  if (!match) return null;
  const id = Number(match[1]);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return id;
}

export function pickBestAnimeCandidateBySlug(
  targetSlug: string,
  candidates: readonly AnimeSlugCandidate[],
): number | null {
  const cleanTarget = slugifyAnimeTitle(targetSlug);
  if (!cleanTarget) return null;

  let bestId: number | null = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    if (!candidate || !Number.isSafeInteger(candidate.id) || candidate.id <= 0) continue;
    if (candidate.isAdult) continue;

    const titles = [
      candidate.title?.english,
      candidate.title?.romaji,
      candidate.title?.userPreferred,
      ...(candidate.synonyms ?? []),
    ].filter((t): t is string => Boolean(t && t.trim()));

    let matchQuality = 0;
    for (const t of titles) {
      const candidateSlug = slugifyAnimeTitle(t);
      if (!candidateSlug) continue;
      if (candidateSlug === cleanTarget) {
        matchQuality = Math.max(matchQuality, 1000);
        break;
      }
      if (candidateSlug.startsWith(cleanTarget) || cleanTarget.startsWith(candidateSlug)) {
        const lenDiff = Math.abs(candidateSlug.length - cleanTarget.length);
        matchQuality = Math.max(matchQuality, Math.max(300, 650 - lenDiff * 5));
      } else if (candidateSlug.includes(cleanTarget) || cleanTarget.includes(candidateSlug)) {
        matchQuality = Math.max(matchQuality, 220);
      }
    }

    if (matchQuality <= 0) {
      matchQuality = 50;
    }

    const tvBonus = candidate.format === "TV" ? 30 : candidate.format === "MOVIE" ? 10 : 0;
    const popBonus = Math.min(25, (candidate.popularity ?? 0) / 40_000);
    const totalScore = matchQuality + tvBonus + popBonus;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestId = candidate.id;
    }
  }

  return bestId;
}

export function buildAnimeCanonicalPath(id: number, title?: string | null): string {
  return `/anime/${buildAnimeSlugParam(id, title)}`;
}

export function getCanonicalSiteUrl(): string {
  if (typeof process !== "undefined" && process.env) {
    const candidate = process.env["SITE_URL"];
    if (candidate) {
      const normalized = normalizeOrigin(candidate);
      if (normalized && !isNonProductionOrigin(normalized)) return normalized;
    }
  }
  return DEFAULT_SITE_URL;
}

function normalizeOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isNonProductionOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname.endsWith(".local") ||
      (hostname.startsWith("ais-") && hostname.endsWith(".run.app"))
    );
  } catch {
    return true;
  }
}

export function resolveCanonicalOrigin(
  requestUrl?: string | null,
  envSiteUrl?: string | null,
): string {
  if (envSiteUrl) {
    const envOrigin = normalizeOrigin(envSiteUrl);
    if (envOrigin && !isNonProductionOrigin(envOrigin)) {
      return envOrigin;
    }
  }
  if (requestUrl) {
    const reqOrigin = normalizeOrigin(requestUrl);
    if (reqOrigin && !isNonProductionOrigin(reqOrigin)) {
      const parsed = new URL(reqOrigin);
      return `https://${parsed.host}`;
    }
  }
  return DEFAULT_SITE_URL;
}

export function buildCanonicalUrl(path: string, origin = getCanonicalSiteUrl()): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return cleanPath === "/" ? `${cleanOrigin}/` : `${cleanOrigin}${cleanPath}`;
}

function stripInvalidXmlChars(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || code === 0x0d || code >= 0x20) {
      out += value[i];
    }
  }
  return out;
}

export function escapeXml(value: string): string {
  return stripInvalidXmlChars(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function formatIsoDate(input?: Date | number | null): string {
  if (typeof input === "number" && Number.isFinite(input) && input > 0) {
    const ms = input < 1e12 ? input * 1000 : input;
    return new Date(ms).toISOString().slice(0, 10);
  }
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return input.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const disallowLines = DISALLOWED_CRAWL_PATHS.map((p) => `Disallow: ${p}`).join("\n");
  return [
    "User-agent: Googlebot",
    "Allow: /",
    disallowLines,
    "",
    "User-agent: Bingbot",
    "Allow: /",
    disallowLines,
    "",
    "User-agent: Twitterbot",
    "Allow: /",
    "",
    "User-agent: facebookexternalhit",
    "Allow: /",
    "",
    "User-agent: *",
    "Allow: /",
    disallowLines,
    "",
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    "",
  ].join("\n");
}

export function buildSitemapIndexXml(
  origin: string,
  shardCount = ANIME_SITEMAP_SHARD_COUNT,
  lastmod = formatIsoDate(),
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const sitemaps: string[] = [
    `  <sitemap>\n    <loc>${escapeXml(`${cleanOrigin}/sitemap-pages.xml`)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n  </sitemap>`,
  ];

  for (let i = 1; i <= shardCount; i += 1) {
    sitemaps.push(
      `  <sitemap>\n    <loc>${escapeXml(`${cleanOrigin}/sitemap-animes-${i}.xml`)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n  </sitemap>`,
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemaps,
    "</sitemapindex>",
    "",
  ].join("\n");
}

export function buildStaticPagesSitemapXml(origin: string, lastmod = formatIsoDate()): string {
  const urls = PUBLIC_STATIC_ROUTES.map((route) => {
    const loc = buildCanonicalUrl(route.path, origin);
    return [
      "  <url>",
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      "  </url>",
    ].join("\n");
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

export function buildAnimeShardSitemapXml(
  origin: string,
  entries: AnimeSitemapEntry[],
  fallbackLastmod = formatIsoDate(),
): string {
  const seenIds = new Set<number>();
  const seenLocs = new Set<string>();
  const urls: string[] = [];

  for (const entry of entries) {
    if (!Number.isSafeInteger(entry.id) || entry.id <= 0 || seenIds.has(entry.id)) continue;

    const path = buildAnimeCanonicalPath(entry.id, entry.title);
    const loc = buildCanonicalUrl(path, origin);
    if (seenLocs.has(loc)) continue;

    seenIds.add(entry.id);
    seenLocs.add(loc);
    const lastmod = entry.updatedAt ? formatIsoDate(entry.updatedAt) : fallbackLastmod;
    const changefreq =
      entry.status === "RELEASING"
        ? "daily"
        : entry.status === "NOT_YET_RELEASED"
          ? "weekly"
          : "monthly";
    const priority = entry.status === "RELEASING" ? "0.85" : "0.75";

    const lines = [
      "  <url>",
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
    ];

    if (entry.imageUrl) {
      lines.push("    <image:image>");
      lines.push(`      <image:loc>${escapeXml(entry.imageUrl)}</image:loc>`);
      if (entry.title) {
        lines.push(`      <image:title>${escapeXml(entry.title)}</image:title>`);
      }
      lines.push("    </image:image>");
    }

    lines.push("  </url>");
    urls.push(lines.join("\n"));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

export function stripHtmlAndTruncate(raw: string | null | undefined, maxLen = 158): string {
  if (!raw) return "";
  const cleaned = raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function buildJsonLdScript(data: Record<string, unknown> | Record<string, unknown>[]) {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

export function buildHomeWebSiteJsonLd(origin = getCanonicalSiteUrl()): Record<string, unknown> {
  const siteUrl = buildCanonicalUrl("/", origin);
  let hostname = "nocturia-ten.vercel.app";
  try {
    hostname = new URL(siteUrl).hostname;
  } catch {
    hostname = "nocturia-ten.vercel.app";
  }

  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl}#website`,
    url: siteUrl,
    name: SITE_NAME,
    alternateName: ["Nocturia Animés", hostname],
    description:
      "Plateforme communautaire d'animés VOSTFR et VF : catalogue complet, saison en cours, classements, mini-jeux et liste personnelle.",
    inLanguage: "fr-FR",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin.replace(/\/+$/, "")}/catalogue?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildRootJsonLd(origin = getCanonicalSiteUrl()) {
  const siteUrl = buildCanonicalUrl("/", origin);
  return buildJsonLdScript({
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl}#organization`,
    name: SITE_NAME,
    url: siteUrl,
    logo: buildCanonicalUrl("/pwa-512x512.png", origin),
  });
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
  origin = getCanonicalSiteUrl(),
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path, origin),
    })),
  };
}

export function buildPublicPageHead(opts: {
  title: string;
  description: string;
  path: string;
  type?: string;
  image?: string | null;
  breadcrumbs?: Array<{ name: string; path: string }>;
  jsonLd?: Record<string, unknown>[];
}) {
  const origin = getCanonicalSiteUrl();
  const canonical = buildCanonicalUrl(opts.path, origin);
  const meta: Array<Record<string, string>> = [
    { title: opts.title },
    { name: "description", content: opts.description },
    {
      name: "robots",
      content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    },
    { property: "og:title", content: opts.title },
    { property: "og:description", content: opts.description },
    { property: "og:type", content: opts.type ?? "website" },
    { property: "og:url", content: canonical },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:locale", content: "fr_FR" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: opts.title },
    { name: "twitter:description", content: opts.description },
  ];

  if (opts.image) {
    meta.push({ property: "og:image", content: opts.image });
    meta.push({ name: "twitter:image", content: opts.image });
  }

  const scripts: Array<{ type: string; children: string }> = [];
  if (opts.breadcrumbs && opts.breadcrumbs.length > 0) {
    scripts.push(buildJsonLdScript(buildBreadcrumbJsonLd(opts.breadcrumbs, origin)));
  }
  if (opts.jsonLd) {
    for (const schema of opts.jsonLd) {
      scripts.push(buildJsonLdScript(schema));
    }
  }

  return {
    meta,
    links: [{ rel: "canonical", href: canonical }],
    ...(scripts.length > 0 ? { scripts } : {}),
  };
}

export function buildNoIndexHead(opts: { title: string; description: string }) {
  return {
    meta: [
      { title: opts.title },
      { name: "description", content: opts.description },
      { name: "robots", content: "noindex, nofollow" },
    ],
  };
}

export function buildAnimeDetailHead(id: number, summary: AnimeSeoSummary | null) {
  if (summary?.isBlocked) {
    return buildNoIndexHead({
      title: `Contenu bloqué — ${SITE_NAME}`,
      description: "Ce contenu n'est pas autorisé sur Nocturia.",
    });
  }
  const origin = getCanonicalSiteUrl();
  const primaryTitle =
    summary?.title.english || summary?.title.romaji || summary?.title.native || null;

  if (!summary || !primaryTitle) {
    return buildPublicPageHead({
      title: `Animé #${id} en VOSTFR & VF — ${SITE_NAME}`,
      description:
        "Regarde cet animé en streaming VOSTFR et VF sur Nocturia : synopsis, épisodes, personnages et recommandations.",
      path: `/anime/${id}`,
      type: "video.tv_show",
      breadcrumbs: [
        { name: "Accueil", path: "/" },
        { name: "Catalogue", path: "/catalogue" },
        { name: `Animé #${id}`, path: `/anime/${id}` },
      ],
    });
  }

  const canonicalPath = buildAnimeCanonicalPath(id, primaryTitle);
  const canonicalUrl = buildCanonicalUrl(canonicalPath, origin);
  const year = summary.seasonYear ?? summary.startYear;
  const pageTitle = `${primaryTitle} en VOSTFR & VF — ${SITE_NAME}`;
  const rawDesc = stripHtmlAndTruncate(summary.description, 150);
  const metaDescription =
    rawDesc ||
    `Regarde ${primaryTitle}${year ? ` (${year})` : ""} en streaming VOSTFR et VF sur Nocturia : épisodes, personnages et recommandations.`;
  const image = summary.bannerImage ?? summary.coverImage;
  const isMovie = summary.format === "MOVIE";

  const alternateNames = Array.from(
    new Set(
      [summary.title.romaji, summary.title.english, summary.title.native].filter(
        (name): name is string => Boolean(name && name !== primaryTitle),
      ),
    ),
  );

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": isMovie ? "Movie" : "TVSeries",
    name: primaryTitle,
    url: canonicalUrl,
    description: metaDescription,
    inLanguage: "ja",
    ...(alternateNames.length > 0 ? { alternateName: alternateNames } : {}),
    ...(image ? { image } : {}),
    ...(summary.genres.length > 0 ? { genre: summary.genres } : {}),
    ...(year ? { datePublished: `${year}` } : {}),
    ...(!isMovie && summary.episodes && summary.episodes > 0
      ? { numberOfEpisodes: summary.episodes }
      : {}),
    ...(summary.studio
      ? { productionCompany: { "@type": "Organization", name: summary.studio } }
      : {}),
    ...(summary.averageScore && summary.averageScore > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number((summary.averageScore / 10).toFixed(1)),
            bestRating: 10,
            worstRating: 1,
            ratingCount: Math.max(10, summary.popularity ?? 100),
          },
        }
      : {}),
  };

  return buildPublicPageHead({
    title: pageTitle,
    description: metaDescription,
    path: canonicalPath,
    type: isMovie ? "video.movie" : "video.tv_show",
    image,
    breadcrumbs: [
      { name: "Accueil", path: "/" },
      { name: "Catalogue", path: "/catalogue" },
      { name: primaryTitle, path: canonicalPath },
    ],
    jsonLd: [schema],
  });
}
