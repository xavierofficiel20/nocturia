import { test } from "vitest";
import assert from "node:assert/strict";
import type { Media } from "./anilist";
import {
  deduplicateOfficialCatalog,
  deduplicateOfficialCatalogWithStats,
  isOfficialCatalogAnime,
  normalizeFranchiseTitle,
} from "./catalog-dedup";

function makeMedia(overrides: Partial<Media> & { id: number }): Media {
  return {
    title: {
      romaji: "Default Anime",
      english: "Default Anime",
      native: null,
      userPreferred: "Default Anime",
    },
    coverImage: {
      extraLarge: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/default.jpg",
      large: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/default.jpg",
      color: "#8b5cf6",
    },
    bannerImage: null,
    averageScore: 84,
    genres: ["Adventure", "Fantasy"],
    seasonYear: 2023,
    startDate: { year: 2023 },
    season: "FALL",
    format: "TV",
    episodes: 28,
    status: "FINISHED",
    description: "Official anime description",
    popularity: 200_000,
    trailer: null,
    studios: { nodes: [{ name: "Madhouse" }] },
    nextAiringEpisode: null,
    isLicensed: true,
    source: "MANGA",
    duration: 24,
    catalogRelations: { edges: [] },
    ...overrides,
  };
}

test("searching Frieren collapses Season 1 + Season 2 + mini-anime + fan/music into ONE official Frieren", () => {
  const frierenS1 = makeMedia({
    id: 154587,
    title: {
      romaji: "Sousou no Frieren",
      english: "Frieren: Beyond Journey's End",
      native: "葬送のフリーレン",
      userPreferred: "Sousou no Frieren",
    },
    seasonYear: 2023,
    popularity: 420_000,
    catalogRelations: {
      edges: [{ relationType: "SEQUEL", node: { id: 182255, format: "TV" } }],
    },
  });

  const frierenS2 = makeMedia({
    id: 182255,
    title: {
      romaji: "Sousou no Frieren 2nd Season",
      english: "Frieren: Beyond Journey's End Season 2",
      native: "葬送のフリーレン 第2期",
      userPreferred: "Sousou no Frieren 2nd Season",
    },
    seasonYear: 2026,
    popularity: 180_000,
    catalogRelations: {
      edges: [{ relationType: "PREQUEL", node: { id: 154587, format: "TV" } }],
    },
  });

  const frierenMini = makeMedia({
    id: 169918,
    title: {
      romaji: "Sousou no Frieren: ●● no Mahou",
      english: "Frieren: Beyond Journey's End Mini Anime",
      native: null,
      userPreferred: "Sousou no Frieren: ●● no Mahou",
    },
    format: "ONA",
    duration: 2,
    popularity: 22_000,
    catalogRelations: {
      edges: [{ relationType: "PARENT", node: { id: 154587, format: "TV" } }],
    },
  });

  const frierenMusic = makeMedia({
    id: 170001,
    title: {
      romaji: "Yuusha (Frieren OP)",
      english: "Yuusha Music Video",
      native: null,
      userPreferred: "Yuusha",
    },
    format: "MUSIC",
    duration: 3,
    popularity: 15_000,
  });

  const frierenFanDoujin = makeMedia({
    id: 999001,
    title: {
      romaji: "Frieren Fan Animation",
      english: "Frieren Fan Animation",
      native: null,
      userPreferred: "Frieren Fan Animation",
    },
    format: "ONA",
    source: "DOUJINSHI",
    isLicensed: false,
    popularity: 400,
  });

  // Put Season 2 FIRST (as often happens during active airing) to verify Season 1 STILL wins!
  const { items, stats } = deduplicateOfficialCatalogWithStats([
    frierenS2,
    frierenMini,
    frierenS1,
    frierenMusic,
    frierenFanDoujin,
  ]);

  assert.equal(items.length, 1);
  assert.equal(items[0]?.id, 154587);
  assert.equal(stats.filteredNonOfficialCount, 3);
  assert.equal(stats.collapsedDuplicateCount, 1);
});

test("collapses multi-season franchises even without relation edges (Solo Leveling, Demon Slayer, JJK)", () => {
  const soloS1 = makeMedia({
    id: 151807,
    title: {
      romaji: "Ore dake Level Up na Ken",
      english: "Solo Leveling",
      native: null,
      userPreferred: "Solo Leveling",
    },
    seasonYear: 2024,
    popularity: 350_000,
  });

  const soloS2 = makeMedia({
    id: 176496,
    title: {
      romaji: "Ore dake Level Up na Ken Season 2: Arise from the Shadow",
      english: "Solo Leveling Season 2: Arise from the Shadow",
      native: null,
      userPreferred: "Solo Leveling Season 2: Arise from the Shadow",
    },
    seasonYear: 2025,
    popularity: 280_000,
  });

  const jjkS1 = makeMedia({
    id: 113415,
    title: {
      romaji: "Jujutsu Kaisen",
      english: "JUJUTSU KAISEN",
      native: null,
      userPreferred: "Jujutsu Kaisen",
    },
    seasonYear: 2020,
    popularity: 700_000,
  });

  const jjkS2 = makeMedia({
    id: 145064,
    title: {
      romaji: "Jujutsu Kaisen 2nd Season",
      english: "JUJUTSU KAISEN Season 2",
      native: null,
      userPreferred: "Jujutsu Kaisen 2nd Season",
    },
    seasonYear: 2023,
    popularity: 500_000,
  });

  const demonS1 = makeMedia({
    id: 101922,
    title: {
      romaji: "Kimetsu no Yaiba",
      english: "Demon Slayer: Kimetsu no Yaiba",
      native: null,
      userPreferred: "Kimetsu no Yaiba",
    },
    seasonYear: 2019,
    popularity: 800_000,
  });

  const demonArc = makeMedia({
    id: 142329,
    title: {
      romaji: "Kimetsu no Yaiba: Yuukaku-hen",
      english: "Demon Slayer: Kimetsu no Yaiba Entertainment District Arc",
      native: null,
      userPreferred: "Kimetsu no Yaiba: Yuukaku-hen",
    },
    seasonYear: 2021,
    popularity: 600_000,
  });

  const result = deduplicateOfficialCatalog([soloS2, jjkS2, soloS1, demonArc, jjkS1, demonS1]);
  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((m) => m.id),
    [151807, 113415, 101922],
  );
});

test("distinct official franchises are all preserved", () => {
  const a = makeMedia({
    id: 1,
    title: { romaji: "One Piece", english: "One Piece", native: null, userPreferred: "One Piece" },
  });
  const b = makeMedia({
    id: 2,
    title: {
      romaji: "Death Note",
      english: "Death Note",
      native: null,
      userPreferred: "Death Note",
    },
  });
  const c = makeMedia({
    id: 3,
    title: {
      romaji: "Vinland Saga",
      english: "Vinland Saga",
      native: null,
      userPreferred: "Vinland Saga",
    },
  });

  const result = deduplicateOfficialCatalog([a, b, c]);
  assert.equal(result.length, 3);
});

test("rejects non-official recaps, PVs, CMs, specials, and unlicensed shorts while respecting explicit format filter", () => {
  const recap = makeMedia({
    id: 10,
    format: "SPECIAL",
    title: {
      romaji: "Anime Recap Special",
      english: "Anime Recap",
      native: null,
      userPreferred: "Anime Recap",
    },
  });
  const promoCm = makeMedia({
    id: 11,
    format: "ONA",
    title: {
      romaji: "Cool Anime CM",
      english: "Cool Anime Commercial",
      native: null,
      userPreferred: "Cool Anime CM",
    },
  });
  const officialOva = makeMedia({
    id: 12,
    format: "OVA",
    duration: 28,
    popularity: 45_000,
    title: {
      romaji: "Hellsing Ultimate",
      english: "Hellsing Ultimate",
      native: null,
      userPreferred: "Hellsing Ultimate",
    },
  });

  assert.equal(isOfficialCatalogAnime(recap), false);
  assert.equal(isOfficialCatalogAnime(promoCm), false);
  assert.equal(isOfficialCatalogAnime(officialOva), true);
  assert.equal(
    normalizeFranchiseTitle("Frieren: Beyond Journey's End Season 2"),
    "frieren beyond journeys end",
  );
});

test("excludes standalone Season 2 / Season 3 / Part 2 entries even when Season 1 is absent, while keeping Movies and OVAs", () => {
  const rampartsS2 = makeMedia({
    id: 201001,
    title: {
      romaji: "Koori no Jouheki 2nd Season",
      english: "The Ramparts of Ice Season 2",
      native: null,
      userPreferred: "The Ramparts of Ice Season 2",
    },
    format: "TV",
    catalogRelations: {
      edges: [{ relationType: "PREQUEL", node: { id: 199001, format: "TV" } }],
    },
  });

  const titledSequelWithoutEdges = makeMedia({
    id: 201002,
    title: {
      romaji: "My Hero Academia Part 2",
      english: "My Hero Academia Season 3",
      native: null,
      userPreferred: "My Hero Academia Season 3",
    },
    format: "TV",
    catalogRelations: { edges: [] },
  });

  const rootTv = makeMedia({
    id: 201003,
    title: {
      romaji: "Dandadan",
      english: "DAN DA DAN",
      native: null,
      userPreferred: "DAN DA DAN",
    },
    format: "TV",
    catalogRelations: { edges: [] },
  });

  const standaloneMovie = makeMedia({
    id: 201004,
    title: {
      romaji: "Suzume no Tojimari",
      english: "Suzume",
      native: null,
      userPreferred: "Suzume",
    },
    format: "MOVIE",
    catalogRelations: { edges: [] },
  });

  const standaloneOva = makeMedia({
    id: 201005,
    title: {
      romaji: "Hellsing Ultimate",
      english: "Hellsing Ultimate",
      native: null,
      userPreferred: "Hellsing Ultimate",
    },
    format: "OVA",
    duration: 45,
    popularity: 95_000,
    catalogRelations: { edges: [] },
  });

  const result = deduplicateOfficialCatalog([
    rampartsS2,
    titledSequelWithoutEdges,
    rootTv,
    standaloneMovie,
    standaloneOva,
  ]);

  assert.deepEqual(
    result.map((m) => m.id),
    [201003, 201004, 201005],
  );
});
