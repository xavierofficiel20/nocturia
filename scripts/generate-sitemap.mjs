import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

const SITE_URL = (process.env.SITE_URL || "https://nocturia-ten.vercel.app").replace(/\/+$/, "");
const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const TODAY = new Date().toISOString().slice(0, 10);

const PUBLIC_STATIC_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/catalogue", changefreq: "daily", priority: "0.95" },
  { path: "/saison", changefreq: "daily", priority: "0.95" },
  { path: "/populaires", changefreq: "daily", priority: "0.9" },
  { path: "/jeux", changefreq: "weekly", priority: "0.8" },
  { path: "/outils", changefreq: "weekly", priority: "0.8" },
  { path: "/communaute", changefreq: "daily", priority: "0.8" },
  { path: "/ia", changefreq: "weekly", priority: "0.75" },
  { path: "/mentions-legales", changefreq: "yearly", priority: "0.3" },
  { path: "/cgu", changefreq: "yearly", priority: "0.3" },
];

function escapeXml(value) {
  let clean = "";
  const str = String(value);
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || code === 0x0d || code >= 0x20) {
      clean += str[i];
    }
  }
  return clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function slugifyAnimeTitle(title) {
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

function formatDate(updatedAt) {
  if (typeof updatedAt === "number" && Number.isFinite(updatedAt) && updatedAt > 0) {
    const ms = updatedAt < 1e12 ? updatedAt * 1000 : updatedAt;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return TODAY;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function queryAniListBatch(startPage, pageCount, sort) {
  const blocks = [];
  for (let i = 0; i < pageCount; i += 1) {
    const page = startPage + i;
    blocks.push(
      `p${i + 1}: Page(page: ${page}, perPage: 50) { media(type: ANIME, isAdult: false, sort: ${sort}) { id title { english romaji native } coverImage { large } updatedAt status } }`,
    );
  }
  const query = `query { ${blocks.join(" ")} }`;

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ query }),
    });

    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get("retry-after") || "15");
      const waitMs = Math.max(5000, (retryAfterSec + 1) * 1000);
      console.log(`  Rate limited (429) at ${sort} p.${startPage}, waiting ${waitMs}ms...`);
      await sleep(waitMs);
      continue;
    }

    if (!res.ok) {
      throw new Error(`AniList HTTP ${res.status} on ${sort} p.${startPage}`);
    }

    const json = await res.json();
    const out = [];
    for (let i = 1; i <= pageCount; i += 1) {
      const list = json?.data?.[`p${i}`]?.media;
      if (Array.isArray(list)) out.push(...list);
    }
    return out;
  }

  throw new Error(`Failed after retries on ${sort} p.${startPage}`);
}

async function main() {
  const byId = new Map();

  // 1. Top 250 trending animes (current season & hot releases)
  console.log("Fetching trending animes (5 pages)...");
  const trending = await queryAniListBatch(1, 5, "TRENDING_DESC");
  for (const item of trending) {
    if (item && typeof item.id === "number") byId.set(item.id, item);
  }
  await sleep(900);

  // 2. Top 4,000 most popular animes (16 batches x 5 pages x 50 = 4,000)
  for (let batch = 0; batch < 16; batch += 1) {
    const startPage = batch * 5 + 1;
    const list = await queryAniListBatch(startPage, 5, "POPULARITY_DESC");
    for (const item of list) {
      if (item && typeof item.id === "number" && !byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
    process.stdout.write(`\rFetched popular batch ${batch + 1}/16 (total unique: ${byId.size})`);
    await sleep(850);
  }
  console.log("");

  // Build /public/sitemap-pages.xml
  const staticUrlBlocks = PUBLIC_STATIC_ROUTES.map((route) => {
    const loc = route.path === "/" ? `${SITE_URL}/` : `${SITE_URL}${route.path}`;
    return `<url><loc>${escapeXml(loc)}</loc><lastmod>${TODAY}</lastmod><changefreq>${route.changefreq}</changefreq><priority>${route.priority}</priority></url>`;
  });

  const pagesXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...staticUrlBlocks,
    "</urlset>",
    "",
  ].join("\n");

  // Build /public/sitemap.xml (single direct urlset: all public pages + all fetched animes)
  const animeUrlBlocks = [];
  for (const item of byId.values()) {
    const title =
      item.title?.english || item.title?.romaji || item.title?.native || `Anime ${item.id}`;
    const slug = slugifyAnimeTitle(title);
    const loc = `${SITE_URL}/anime/${slug ? `${item.id}-${slug}` : item.id}`;
    const lastmod = formatDate(item.updatedAt);
    const changefreq =
      item.status === "RELEASING"
        ? "daily"
        : item.status === "NOT_YET_RELEASED"
          ? "weekly"
          : "monthly";
    const priority = item.status === "RELEASING" ? "0.85" : "0.75";

    const img = item.coverImage?.large
      ? `<image:image><image:loc>${escapeXml(item.coverImage.large)}</image:loc><image:title>${escapeXml(title)}</image:title></image:image>`
      : "";
    animeUrlBlocks.push(
      `<url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority>${img}</url>`,
    );
  }

  const fullSitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...staticUrlBlocks,
    ...animeUrlBlocks,
    "</urlset>",
    "",
  ].join("\n");

  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.writeFileSync(path.join(PUBLIC_DIR, "sitemap-pages.xml"), pagesXml, "utf8");
  fs.writeFileSync(path.join(PUBLIC_DIR, "sitemap.xml"), fullSitemapXml, "utf8");

  const sizeKb = Math.round(Buffer.byteLength(fullSitemapXml, "utf8") / 1024);
  console.log(
    `Generated public/sitemap-pages.xml (${staticUrlBlocks.length} URLs) and public/sitemap.xml (${staticUrlBlocks.length + animeUrlBlocks.length} URLs, ${sizeKb} KB).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
