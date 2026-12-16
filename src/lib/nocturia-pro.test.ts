import { test } from "vitest";
import assert from "node:assert/strict";
import {
  buildAniListServerFilterVars,
  buildEpisodeNotifications,
  buildHeiwaIframeSandbox,
  computeProfileAnalytics,
  isSuspiciousAdUrl,
} from "./nocturia-pro";
import type { Media } from "./anilist";
import type { WatchListEntry } from "./profiles";

test("buildHeiwaIframeSandbox enforces strict anti-popup sandbox without allow-popups", () => {
  const strict = buildHeiwaIframeSandbox("strict");
  assert.ok(strict);
  assert.ok(strict.includes("allow-scripts"));
  assert.ok(strict.includes("allow-same-origin"));
  assert.equal(strict.includes("allow-popups"), false);
  assert.equal(strict.includes("allow-top-navigation"), false);

  const balanced = buildHeiwaIframeSandbox("balanced");
  assert.ok(balanced?.includes("allow-pointer-lock"));
  assert.equal(balanced?.includes("allow-popups"), false);

  assert.equal(buildHeiwaIframeSandbox("off"), undefined);
});

test("isSuspiciousAdUrl flags known ad networks and allows legitimate URLs", () => {
  assert.equal(isSuspiciousAdUrl("https://doubleclick.net/track?id=1"), true);
  assert.equal(isSuspiciousAdUrl("https://popads.net/go"), true);
  assert.equal(isSuspiciousAdUrl("https://heiwastream.fr/embed/tv/123/01/01"), false);
  assert.equal(isSuspiciousAdUrl(""), false);
});

test("buildAniListServerFilterVars converts UI filters into valid AniList variables", () => {
  const vars = buildAniListServerFilterVars({
    minScore: 8,
    decade: "2010s",
    shortOnly: true,
    excludeGenres: ["Horror", "Sports", "Horror"],
  });
  assert.equal(vars.averageScoreGreater, 79);
  assert.equal(vars.startDateGreater, 20100000);
  assert.equal(vars.startDateLesser, 20191231);
  assert.equal(vars.episodesLesser, 14);
  assert.deepEqual(vars.genreNotIn, ["Horror", "Sports"]);
});

test("computeProfileAnalytics aggregates totals, rating buckets, and persona", () => {
  const list: WatchListEntry[] = [
    {
      animeId: 1,
      title: "Frieren",
      coverImage: null,
      status: "Terminés",
      isFavorite: true,
      episode: 28,
      totalEpisodes: 28,
      language: "VOSTFR",
      updatedAt: 10,
    },
    {
      animeId: 2,
      title: "Dandadan",
      coverImage: null,
      status: "En cours",
      isFavorite: false,
      episode: 6,
      totalEpisodes: 12,
      language: "VF",
      updatedAt: 20,
    },
  ];
  const notes = {
    "1": { rating: 10, note: "Chef-d'oeuvre", updatedAt: 10 },
    "2": { rating: 8, note: "Super rythme", updatedAt: 20 },
  };
  const meta = new Map<number, Pick<Media, "genres" | "studios">>([
    [1, { genres: ["Fantasy", "Adventure"], studios: { nodes: [{ name: "Madhouse" }] } }],
    [2, { genres: ["Action", "Fantasy"], studios: { nodes: [{ name: "Science SARU" }] } }],
  ]);

  const stats = computeProfileAnalytics(list, notes, meta);
  assert.equal(stats.totalAnime, 2);
  assert.equal(stats.totalEpisodes, 34);
  assert.equal(stats.averageRating, 9);
  assert.equal(stats.topGenres[0]?.name, "Fantasy");
  assert.equal(stats.topGenres[0]?.value, 2);
  assert.equal(stats.persona.title, "Chasseur de Chefs-d'Œuvre");
});

test("buildEpisodeNotifications detects behind episodes and upcoming releases", () => {
  const watchList: WatchListEntry[] = [
    {
      animeId: 101,
      title: "Solo Leveling",
      coverImage: null,
      status: "En cours",
      isFavorite: false,
      episode: 4,
      totalEpisodes: 12,
      language: "VOSTFR",
      updatedAt: 1,
    },
    {
      animeId: 102,
      title: "Blue Box",
      coverImage: null,
      status: "En cours",
      isFavorite: false,
      episode: 7,
      totalEpisodes: 25,
      language: "VOSTFR",
      updatedAt: 1,
    },
  ];
  const airing = [
    {
      id: 101,
      title: {
        english: "Solo Leveling",
        romaji: "Solo Leveling",
        native: null,
        userPreferred: null,
      },
      coverImage: { large: null, extraLarge: null, color: null },
      episodes: 12,
      status: "RELEASING",
      nextAiringEpisode: { episode: 7, timeUntilAiring: 100000 },
    },
    {
      id: 102,
      title: { english: "Blue Box", romaji: "Ao no Hako", native: null, userPreferred: null },
      coverImage: { large: null, extraLarge: null, color: null },
      episodes: 25,
      status: "RELEASING",
      nextAiringEpisode: { episode: 8, timeUntilAiring: 7200 },
    },
  ] as unknown as Media[];

  const notifs = buildEpisodeNotifications(watchList, airing, new Set(), 1_700_000_000_000);
  assert.equal(notifs.length, 2);
  assert.equal(notifs[0]!.kind, "episode");
  assert.ok(notifs[0]!.body.includes("2 nouveaux épisodes"));
  assert.equal(notifs[1]!.kind, "upcoming");
});
