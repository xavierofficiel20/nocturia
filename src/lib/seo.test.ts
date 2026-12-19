import { test } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { evaluateSeoFilesAudit } from "./admin-bots";
import { BLOCKED_ADULT_ANIME_IDS } from "./content-safety";
import {
  ANIME_SITEMAP_SHARD_COUNT,
  DEFAULT_SITE_URL,
  GOOGLE_VERIFICATION_FILENAME,
  PUBLIC_STATIC_ROUTES,
  buildAnimeCanonicalPath,
  buildAnimeDetailHead,
  buildAnimeShardSitemapXml,
  buildAnimeSlugParam,
  buildHomeWebSiteJsonLd,
  buildPublicPageHead,
  buildRobotsTxt,
  buildRootJsonLd,
  buildSitemapIndexXml,
  buildStaticPagesSitemapXml,
  escapeXml,
  lookupCachedAnimeIdBySlug,
  parseAnimeIdParam,
  pickBestAnimeCandidateBySlug,
  rememberAnimeSlug,
  resolveCanonicalOrigin,
  slugifyAnimeTitle,
  stripHtmlAndTruncate,
} from "./seo";

test("slugifyAnimeTitle normalizes accents, punctuation, and long titles", () => {
  assert.equal(slugifyAnimeTitle("Frieren: Beyond Journey's End"), "frieren-beyond-journeys-end");
  assert.equal(
    slugifyAnimeTitle("L'Attaque des Titans : Saison Finale"),
    "lattaque-des-titans-saison-finale",
  );
  assert.equal(slugifyAnimeTitle("進撃の巨人"), "");
  assert.equal(
    slugifyAnimeTitle(
      "That Time I Got Reincarnated as a Slime Season 3 Part 2 Special Extended Edition Subtitle Very Long Name",
    ).length <= 72,
    true,
  );
});

test("buildAnimeSlugParam omits numeric ID prefix while keeping parseAnimeIdParam backwards compatible", () => {
  assert.equal(buildAnimeSlugParam(16498, "Attack on Titan"), "attack-on-titan");
  assert.equal(buildAnimeSlugParam(16498, "進撃の巨人"), "16498");
  assert.equal(
    buildAnimeCanonicalPath(154587, "Frieren: Beyond Journey's End"),
    "/anime/frieren-beyond-journeys-end",
  );
  assert.equal(lookupCachedAnimeIdBySlug("frieren-beyond-journeys-end"), 154587);

  rememberAnimeSlug(9253, "Steins;Gate");
  assert.equal(lookupCachedAnimeIdBySlug("steins-gate"), 9253);

  assert.equal(parseAnimeIdParam("16498"), 16498);
  assert.equal(parseAnimeIdParam("16498-attack-on-titan"), 16498);
  assert.equal(parseAnimeIdParam("0"), null);
  assert.equal(parseAnimeIdParam("-12"), null);
  assert.equal(parseAnimeIdParam("attack-on-titan"), null);
  assert.equal(parseAnimeIdParam(""), null);
});

test("pickBestAnimeCandidateBySlug picks exact title match over unrelated popular results", () => {
  const picked = pickBestAnimeCandidateBySlug("frieren-beyond-journeys-end", [
    {
      id: 1,
      isAdult: false,
      format: "TV",
      popularity: 900_000,
      title: { english: "Other Popular Show", romaji: "Other" },
    },
    {
      id: 999999,
      isAdult: true,
      format: "TV",
      popularity: 999_999,
      title: { english: "Frieren: Beyond Journey's End", romaji: "Adult" },
    },
    {
      id: 154587,
      isAdult: false,
      format: "TV",
      popularity: 500_000,
      title: { english: "Frieren: Beyond Journey's End", romaji: "Sousou no Frieren" },
    },
  ]);
  assert.equal(picked, 154587);
});

test("resolveCanonicalOrigin avoids localhost leakage and forces HTTPS for production hosts", () => {
  assert.equal(resolveCanonicalOrigin("http://localhost:3000/sitemap.xml"), DEFAULT_SITE_URL);
  assert.equal(resolveCanonicalOrigin("http://127.0.0.1:3000/robots.txt"), DEFAULT_SITE_URL);
  assert.equal(
    resolveCanonicalOrigin("http://nocturia-ten.vercel.app/sitemap.xml"),
    "https://nocturia-ten.vercel.app",
  );
  assert.equal(
    resolveCanonicalOrigin("http://localhost:3000/sitemap.xml", "https://nocturia.example.com/"),
    "https://nocturia.example.com",
  );
});

test("escapeXml escapes all XML entities and strips invalid control chars safely", () => {
  const input = `Re:ZERO${String.fromCharCode(0)} & <Starting> "Life" 'Now'${String.fromCharCode(31)}`;
  assert.equal(input.length > 0, true);
  assert.equal(escapeXml(input), "Re:ZERO &amp; &lt;Starting&gt; &quot;Life&quot; &apos;Now&apos;");
});

test("buildRobotsTxt disallows private routes and advertises sitemaps", () => {
  const robots = buildRobotsTxt("https://nocturia-ten.vercel.app");
  assert.match(robots, /Disallow: \/admin/);
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, /Disallow: \/connexion/);
  assert.match(robots, /Sitemap: https:\/\/nocturia-ten\.vercel\.app\/sitemap\.xml/);
});

test("buildSitemapIndexXml lists static pages sitemap and all anime shards", () => {
  const xml = buildSitemapIndexXml(
    "https://nocturia-ten.vercel.app",
    ANIME_SITEMAP_SHARD_COUNT,
    "2026-12-19",
  );
  assert.match(xml, /<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(xml, /https:\/\/nocturia-ten\.vercel\.app\/sitemap-pages\.xml/);
  assert.match(xml, /https:\/\/nocturia-ten\.vercel\.app\/sitemap-animes-1\.xml/);
  assert.match(xml, /https:\/\/nocturia-ten\.vercel\.app\/sitemap-animes-20\.xml/);
});

test("buildStaticPagesSitemapXml includes every public static route", () => {
  const xml = buildStaticPagesSitemapXml("https://nocturia-ten.vercel.app", "2026-12-19");
  for (const route of PUBLIC_STATIC_ROUTES) {
    const expected =
      route.path === "/"
        ? "https://nocturia-ten.vercel.app/"
        : `https://nocturia-ten.vercel.app${route.path}`;
    assert.ok(xml.includes(`<loc>${expected}</loc>`), `Missing route ${expected}`);
  }
});

test("buildAnimeShardSitemapXml emits slugged URLs, image tags, and deduplicates IDs and colliding locs", () => {
  const xml = buildAnimeShardSitemapXml(
    "https://nocturia-ten.vercel.app",
    [
      {
        id: 16498,
        title: "Attack on Titan & Friends",
        imageUrl: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx16498.jpg",
        updatedAt: 1734134400,
        status: "FINISHED",
      },
      {
        id: 16498,
        title: "Duplicate Entry",
      },
      {
        id: 99999,
        title: "Attack on Titan & Friends",
      },
      {
        id: 21,
        title: "One Piece",
        imageUrl: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21.jpg",
        status: "RELEASING",
      },
    ],
    "2026-12-19",
  );

  assert.match(xml, /xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
  assert.match(
    xml,
    /<loc>https:\/\/nocturia-ten\.vercel\.app\/anime\/attack-on-titan-friends<\/loc>/,
  );
  assert.match(xml, /<image:title>Attack on Titan &amp; Friends<\/image:title>/);
  assert.match(xml, /<loc>https:\/\/nocturia-ten\.vercel\.app\/anime\/one-piece<\/loc>/);
  assert.match(xml, /<changefreq>daily<\/changefreq>/);
  assert.equal((xml.match(/attack-on-titan-friends/g) ?? []).length, 1);
});

test("buildAnimeDetailHead generates canonical slug, OpenGraph, and TVSeries JSON-LD", () => {
  const head = buildAnimeDetailHead(16498, {
    id: 16498,
    title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan", native: "進撃の巨人" },
    description: "Humanity fights <i>Titans</i> behind giant walls.",
    format: "TV",
    status: "FINISHED",
    episodes: 25,
    seasonYear: 2013,
    startYear: 2013,
    averageScore: 85,
    popularity: 800000,
    genres: ["Action", "Drama"],
    studio: "Wit Studio",
    coverImage: "https://s4.anilist.co/cover.jpg",
    bannerImage: "https://s4.anilist.co/banner.jpg",
  });

  assert.ok("links" in head);
  assert.equal(head.links[0]?.href, `${DEFAULT_SITE_URL}/anime/attack-on-titan`);
  assert.ok(
    head.meta.some(
      (m) => (m as Record<string, string>)["title"] === "Attack on Titan en VOSTFR & VF — Nocturia",
    ),
  );
  assert.ok(
    head.meta.some(
      (m) =>
        (m as Record<string, string>)["property"] === "og:image" &&
        (m as Record<string, string>)["content"] === "https://s4.anilist.co/banner.jpg",
    ),
  );
  assert.ok(head.scripts && head.scripts.length === 2);
  const tvSchema = JSON.parse(head.scripts[1]!.children);
  assert.equal(tvSchema["@type"], "TVSeries");
  assert.equal(tvSchema.name, "Attack on Titan");
  assert.equal(tvSchema.numberOfEpisodes, 25);
  assert.equal(tvSchema.aggregateRating.ratingValue, 8.5);
});

test("stripHtmlAndTruncate cleans HTML tags and buildPublicPageHead adds canonical", () => {
  assert.equal(stripHtmlAndTruncate("<b>Hello</b><br/>World  &amp;  More"), "Hello World & More");
  const head = buildPublicPageHead({
    title: "Catalogue — Nocturia",
    description: "Parcours tous les animés.",
    path: "/catalogue",
  });
  assert.equal(head.links[0]?.href, `${DEFAULT_SITE_URL}/catalogue`);
});

test("buildHomeWebSiteJsonLd emits top-level WebSite schema with Nocturia site name and subdomain alternateName", () => {
  const schema = buildHomeWebSiteJsonLd("https://nocturia-ten.vercel.app");
  assert.equal(schema["@type"], "WebSite");
  assert.equal(schema["name"], "Nocturia");
  assert.equal(schema["url"], "https://nocturia-ten.vercel.app/");
  assert.deepEqual(schema["alternateName"], ["Nocturia Animés", "nocturia-ten.vercel.app"]);

  const orgScript = buildRootJsonLd("https://nocturia-ten.vercel.app");
  const org = JSON.parse(orgScript.children);
  assert.equal(org["@type"], "Organization");
  assert.equal(org.name, "Nocturia");
  assert.equal(org.logo, "https://nocturia-ten.vercel.app/pwa-512x512.png");
});

test("public sitemap files use updated slug-only anime URLs, valid routes, and pass SEO audit", () => {
  const publicDir = path.resolve(process.cwd(), "public");
  const sitemapXml = fs.readFileSync(path.join(publicDir, "sitemap.xml"), "utf8");
  const pagesXml = fs.readFileSync(path.join(publicDir, "sitemap-pages.xml"), "utf8");
  const robotsTxt = fs.readFileSync(path.join(publicDir, "robots.txt"), "utf8");
  const googleHtml = fs.readFileSync(path.join(publicDir, GOOGLE_VERIFICATION_FILENAME), "utf8");

  const locs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter((v): v is string => Boolean(v));
  assert.ok(locs.length > 3500);
  assert.equal(new Set(locs).size, locs.length, "All <loc> entries in sitemap.xml must be unique");

  for (const deadPath of ["/saison", "/populaires", "/jeux", "/outils", "/communaute", "/ia"]) {
    assert.equal(sitemapXml.includes(`${DEFAULT_SITE_URL}${deadPath}<`), false);
    assert.equal(pagesXml.includes(`${DEFAULT_SITE_URL}${deadPath}<`), false);
  }

  assert.equal(
    locs.includes(`${DEFAULT_SITE_URL}/anime/frieren-beyond-journeys-end`),
    true,
    "Should contain canonical slug URL for Frieren",
  );
  assert.equal(
    locs.includes(`${DEFAULT_SITE_URL}/anime/one-piece`),
    true,
    "Should contain canonical slug URL for One Piece",
  );
  assert.equal(
    locs.some((l) => /\/anime\/154587-/.test(l) || /\/anime\/21-/.test(l)),
    false,
    "Should not contain numeric AniList ID prefixes",
  );

  for (const blockedId of BLOCKED_ADULT_ANIME_IDS) {
    assert.equal(
      sitemapXml.includes(`/bx${blockedId}-`),
      false,
      `Blocked adult anime ${blockedId} must not appear in sitemap`,
    );
  }

  assert.equal(sitemapXml.includes("<lastmod>2026-12-19</lastmod>"), true);
  assert.equal(pagesXml.includes("<lastmod>2026-12-19</lastmod>"), true);

  const audit = evaluateSeoFilesAudit({
    sitemapXml,
    robotsTxt,
    googleVerificationHtml: googleHtml,
    googleVerificationFilename: GOOGLE_VERIFICATION_FILENAME,
  });
  assert.equal(audit.status, "ok", audit.summary);
});

test("handleSeoRoutes issues 301 redirects for legacy numeric anime URLs while keeping canonical numeric-prefixed slugs", async () => {
  const { handleSeoRoutes } = await import("./seo.routes");

  const legacyPrefixed = await handleSeoRoutes(
    new Request("https://nocturia-ten.vercel.app/anime/154587-frieren-beyond-journeys-end"),
  );
  assert.ok(legacyPrefixed);
  assert.equal(legacyPrefixed.status, 301);
  assert.equal(legacyPrefixed.headers.get("location"), "/anime/frieren-beyond-journeys-end");

  const legacyNumericOnly = await handleSeoRoutes(
    new Request("https://nocturia-ten.vercel.app/anime/21?ep=1"),
  );
  assert.ok(legacyNumericOnly);
  assert.equal(legacyNumericOnly.status, 301);
  assert.equal(legacyNumericOnly.headers.get("location"), "/anime/one-piece?ep=1");

  const validNumericTitle = await handleSeoRoutes(
    new Request("https://nocturia-ten.vercel.app/anime/86-eighty-six"),
  );
  assert.equal(validNumericTitle, null);

  const sitemapIndex = await handleSeoRoutes(
    new Request("https://nocturia-ten.vercel.app/sitemap_index.xml"),
  );
  assert.ok(sitemapIndex);
  assert.equal(sitemapIndex.status, 200);
  const indexBody = await sitemapIndex.text();
  assert.match(indexBody, /<sitemapindex\b/);
  assert.match(indexBody, /<lastmod>2026-12-19<\/lastmod>/);
});
