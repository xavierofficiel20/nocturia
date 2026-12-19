import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDisplaySeasons,
  buildEpisodeNumbers,
  buildHeiwaEmbedUrl,
  findDisplayTargetForTmdb,
  findTmdbTargetForDisplay,
  resolveCumulativeSeasonOneEpisode,
  resolveFromHeiwaApiTv,
  resolveTmdbSeasonsAndTarget,
} from "./heiwa-seasons";

describe("resolveTmdbSeasonsAndTarget", () => {
  it("merges split-cour AniList entries into one TMDB season and computes exact episode offset (Attack on Titan)", () => {
    const fribbMap = new Map<number, number>([
      [16498, 1], // S1 (25 eps)
      [20958, 2], // S2 (12 eps)
      [99147, 3], // S3 Part 1 (12 eps)
      [104578, 3], // S3 Part 2 (10 eps)
      [110277, 4], // Final Season Part 1 (16 eps)
      [131681, 4], // Final Season Part 2 (12 eps)
    ]);

    const aniListSeasons = [
      { anilistId: 16498, season: 1, episodeCount: 25, name: "Attack on Titan" },
      { anilistId: 20958, season: 2, episodeCount: 12, name: "Attack on Titan Season 2" },
      { anilistId: 99147, season: 3, episodeCount: 12, name: "Attack on Titan Season 3 Part 1" },
      { anilistId: 104578, season: 4, episodeCount: 10, name: "Attack on Titan Season 3 Part 2" },
      {
        anilistId: 110277,
        season: 5,
        episodeCount: 16,
        name: "Attack on Titan Final Season Part 1",
      },
      {
        anilistId: 131681,
        season: 6,
        episodeCount: 12,
        name: "Attack on Titan Final Season Part 2",
      },
    ];

    const resS3P2 = resolveTmdbSeasonsAndTarget({
      anilistId: 104578,
      aniListSeasons,
      lookupSeason: (id) => fribbMap.get(id),
      fallbackTargetSeason: 4,
    });

    assert.equal(resS3P2.initialSeason, 3);
    assert.equal(resS3P2.initialEpisode, 13);
    assert.equal(resS3P2.seasons.length, 4);
    assert.equal(resS3P2.seasons[2]?.season, 3);
    assert.equal(resS3P2.seasons[2]?.episodeCount, 22);
    assert.equal(resS3P2.seasons[3]?.season, 4);
    assert.equal(resS3P2.seasons[3]?.episodeCount, 28);

    const resFinalP2 = resolveTmdbSeasonsAndTarget({
      anilistId: 131681,
      aniListSeasons,
      lookupSeason: (id) => fribbMap.get(id),
      fallbackTargetSeason: 6,
    });

    assert.equal(resFinalP2.initialSeason, 4);
    assert.equal(resFinalP2.initialEpisode, 17);
  });

  it("reconciles Jujutsu Kaisen stale Fribb Season 2 mapping back into TMDB Season 1 using S3 offset=47", () => {
    const fribbSeasonMap = new Map<number, number>([
      [113415, 1], // JJK S1 (24 eps)
      [145064, 2], // JJK S2 (stale Fribb tmdbSeason=2, 23 eps)
      [172463, 1], // JJK S3 (tmdbSeason=1, episodeOffset=47 -> proves 24 + 23 = 47)
    ]);
    const fribbOffsetMap = new Map<number, number>([[172463, 47]]);

    const aniListSeasons = [
      { anilistId: 113415, season: 1, episodeCount: 24, name: "JUJUTSU KAISEN" },
      { anilistId: 145064, season: 2, episodeCount: 23, name: "JUJUTSU KAISEN Season 2" },
      { anilistId: 172463, season: 3, episodeCount: 12, name: "JUJUTSU KAISEN Season 3" },
    ];

    const resS2 = resolveTmdbSeasonsAndTarget({
      anilistId: 145064,
      aniListSeasons,
      lookupSeason: (id) => fribbSeasonMap.get(id),
      lookupEpisodeOffset: (id) => fribbOffsetMap.get(id),
      fallbackTargetSeason: 2,
    });

    assert.equal(resS2.initialSeason, 1);
    assert.equal(resS2.initialEpisode, 25);
    assert.equal(resS2.seasons.length, 1);
    assert.equal(resS2.seasons[0]?.season, 1);
    assert.equal(resS2.seasons[0]?.episodeCount, 59);
  });

  it("merges SPY x FAMILY Part 1 and Part 2 into TMDB Season 1 with episode 13 offset", () => {
    const fribbMap = new Map<number, number>([
      [140960, 1],
      [142838, 1],
    ]);

    const res = resolveTmdbSeasonsAndTarget({
      anilistId: 142838,
      aniListSeasons: [
        { anilistId: 140960, season: 1, episodeCount: 12, name: "SPY x FAMILY Part 1" },
        { anilistId: 142838, season: 2, episodeCount: 13, name: "SPY x FAMILY Part 2" },
      ],
      lookupSeason: (id) => fribbMap.get(id),
      fallbackTargetSeason: 2,
    });

    assert.equal(res.initialSeason, 1);
    assert.equal(res.initialEpisode, 13);
    assert.equal(res.seasons.length, 1);
    assert.equal(res.seasons[0]?.episodeCount, 25);
  });

  it("falls back cleanly to fallbackTargetSeason when Fribb has no season field", () => {
    const res = resolveTmdbSeasonsAndTarget({
      anilistId: 195516,
      aniListSeasons: undefined,
      lookupSeason: () => undefined,
      fallbackTargetSeason: 3,
    });

    assert.equal(res.initialSeason, 3);
    assert.equal(res.initialEpisode, 1);
    assert.deepEqual(res.seasons, []);
  });
});

describe("resolveFromHeiwaApiTv", () => {
  it("preserves exact available episodes including gaps and Season 0 specials, and snaps initial target", () => {
    const res = resolveFromHeiwaApiTv({
      anilistId: 145064,
      apiSeasons: [
        {
          season: 0,
          episodes: [{ episode: 1, title: "Film 0", languages: ["VF", "VOSTFR"] }],
        },
        {
          season: 1,
          anilist: 113415,
          episodes: [
            { episode: 1, title: "Ryomen Sukuna", languages: ["VF", "VOSTFR"] },
            { episode: 25, title: "Trésor caché", languages: ["VOSTFR"] },
            { episode: 27, title: "Trésor caché 3", languages: ["VOSTFR"] },
          ],
        },
      ],
      aniListSeasons: [
        { anilistId: 113415, season: 1, episodeCount: 24, name: "JUJUTSU KAISEN" },
        { anilistId: 145064, season: 2, episodeCount: 23, name: "JUJUTSU KAISEN Season 2" },
        { anilistId: 172463, season: 3, episodeCount: 12, name: "JUJUTSU KAISEN Season 3" },
      ],
      lookupSeason: (id) => (id === 145064 ? 2 : 1),
      lookupEpisodeOffset: (id) => (id === 172463 ? 47 : undefined),
    });

    assert.equal(res.source, "heiwa_api");
    assert.equal(res.initialSeason, 1);
    assert.equal(res.initialEpisode, 25);
    assert.equal(res.seasons.length, 2);
    assert.equal(res.seasons[0]?.season, 0);
    assert.equal(res.seasons[0]?.name, "Spéciaux");
    assert.deepEqual(
      buildEpisodeNumbers(res.seasons[1]!.episodeCount, 25, res.seasons[1]!.episodes),
      [1, 25, 27],
    );
  });
});

describe("buildHeiwaEmbedUrl, buildEpisodeNumbers & resolveCumulativeSeasonOneEpisode", () => {
  it("formats official non-padded TV and movie embed URLs with documented query params", () => {
    assert.equal(
      buildHeiwaEmbedUrl({
        origin: "https://heiwastream.fr",
        siteKey: "pk_test",
        tmdbId: 1429,
        type: "tv",
        season: 3,
        episode: 13,
      }),
      "https://heiwastream.fr/embed/tv/1429/3/13?site=pk_test",
    );
    assert.equal(
      buildHeiwaEmbedUrl({
        origin: "https://heiwastream.fr",
        siteKey: "pk_test",
        tmdbId: 21,
        type: "tv",
        season: 1,
        episode: 1089,
        lang: "vostfr",
        colors: true,
        hideInternalEpisodes: true,
      }),
      "https://heiwastream.fr/embed/tv/21/1/1089?site=pk_test&lang=vostfr&colors=1&episodes=0",
    );
    assert.equal(
      buildHeiwaEmbedUrl({
        origin: "https://heiwastream.fr",
        siteKey: "pk_test",
        tmdbId: 95479,
        type: "tv",
        season: 0,
        episode: 1,
      }),
      "https://heiwastream.fr/embed/tv/95479/0/1?site=pk_test",
    );
    assert.equal(
      buildHeiwaEmbedUrl({
        origin: "https://heiwastream.fr",
        siteKey: "pk_test",
        tmdbId: 500,
        type: "movie",
        colors: true,
      }),
      "https://heiwastream.fr/embed/movie/500?site=pk_test&colors=1",
    );
  });

  it("generates bounded episode lists and computes cumulative Season 1 self-healing fallback", () => {
    assert.deepEqual(buildEpisodeNumbers(3, 1), [1, 2, 3]);
    assert.equal(buildEpisodeNumbers(12, 15).length, 15);
    assert.equal(buildEpisodeNumbers(0, 1).length, 1);

    assert.equal(
      resolveCumulativeSeasonOneEpisode(
        [
          { season: 1, episodeCount: 24 },
          { season: 2, episodeCount: 23 },
        ],
        2,
        1,
      ),
      25,
    );
    assert.equal(resolveCumulativeSeasonOneEpisode([{ season: 1, episodeCount: 24 }], 1, 5), null);
  });
});

describe("buildDisplaySeasons & bidirectional TMDB mapping", () => {
  it("splits Frieren TMDB Season 1 (38 eps) into Saison 1 (28 ép.) and Saison 2 (10 ép.) with exact TMDB coordinates", () => {
    const fribbSeasonMap = new Map<number, number>([
      [154587, 1],
      [182255, 1],
    ]);
    const fribbOffsetMap = new Map<number, number>([[182255, 28]]);

    const aniZipByAniList = new Map([
      [
        154587,
        new Map([
          [
            1,
            {
              episodeNumber: 1,
              tvdbSeasonNumber: 1,
              tvdbEpisodeNumber: 1,
              absoluteEpisodeNumber: 1,
              titleFr: "La fin de l’aventure",
              titleEn: "The Journey's End",
              thumbnail: "https://artworks.thetvdb.com/frieren-s1e1.jpg",
              runtime: 26,
            },
          ],
        ]),
      ],
      [
        182255,
        new Map([
          [
            1,
            {
              episodeNumber: 1,
              tvdbSeasonNumber: 2,
              tvdbEpisodeNumber: 1,
              absoluteEpisodeNumber: 29,
              titleEn: "Shall We Go, Then?",
              thumbnail: "https://artworks.thetvdb.com/frieren-s2e1.jpg",
              runtime: 24,
            },
          ],
        ]),
      ],
    ]);

    const tmdbEpisodesFr = new Map([
      [
        "1:29",
        {
          tmdbSeason: 1,
          tmdbEpisode: 29,
          titleFr: "Et si on y allait ?",
          thumbnail: "https://image.tmdb.org/t/p/w500/frieren-s2e1.jpg",
          runtime: 24,
        },
      ],
    ]);

    const displaySeasons = buildDisplaySeasons({
      aniListSeasons: [
        { anilistId: 154587, season: 1, episodeCount: 28, name: "Frieren", year: 2023 },
        { anilistId: 182255, season: 2, episodeCount: 10, name: "Frieren Season 2", year: 2026 },
      ],
      resolvedTmdbSeasons: [{ season: 1, episodeCount: 38 }],
      lookupSeason: (id) => fribbSeasonMap.get(id),
      lookupEpisodeOffset: (id) => fribbOffsetMap.get(id),
      aniZipByAniList,
      tmdbEpisodesFr,
    });

    assert.equal(displaySeasons.length, 2);
    assert.equal(displaySeasons[0]?.displaySeason, 1);
    assert.equal(displaySeasons[0]?.year, 2023);
    assert.equal(displaySeasons[0]?.episodeCount, 28);
    assert.equal(displaySeasons[0]?.episodes[0]?.title, "La fin de l’aventure");
    assert.equal(displaySeasons[0]?.episodes[0]?.tmdbSeason, 1);
    assert.equal(displaySeasons[0]?.episodes[0]?.tmdbEpisode, 1);

    assert.equal(displaySeasons[1]?.displaySeason, 2);
    assert.equal(displaySeasons[1]?.year, 2026);
    assert.equal(displaySeasons[1]?.episodeCount, 10);
    // TMDB fr-FR takes priority over AniZip EN
    assert.equal(displaySeasons[1]?.episodes[0]?.title, "Et si on y allait ?");
    assert.equal(displaySeasons[1]?.episodes[0]?.tmdbSeason, 1);
    assert.equal(displaySeasons[1]?.episodes[0]?.tmdbEpisode, 29);

    // Bidirectional mapping
    const tmdbTarget = findTmdbTargetForDisplay(displaySeasons, 2, 1);
    assert.equal(tmdbTarget?.tmdbSeason, 1);
    assert.equal(tmdbTarget?.tmdbEpisode, 29);

    const displayTarget = findDisplayTargetForTmdb(displaySeasons, 1, 29);
    assert.equal(displayTarget?.displaySeason, 2);
    assert.equal(displayTarget?.displayEpisode, 1);
  });

  it("merges Attack on Titan split-cours into one Saison 3 (22 ép.) and appends HeiwaStream API Season 0 specials", () => {
    const fribbMap = new Map<number, number>([
      [16498, 1],
      [20958, 2],
      [99147, 3],
      [104578, 3],
    ]);

    const displaySeasons = buildDisplaySeasons({
      aniListSeasons: [
        { anilistId: 16498, season: 1, episodeCount: 25, name: "Attack on Titan", year: 2013 },
        {
          anilistId: 20958,
          season: 2,
          episodeCount: 12,
          name: "Attack on Titan Season 2",
          year: 2017,
        },
        {
          anilistId: 99147,
          season: 3,
          episodeCount: 12,
          name: "Attack on Titan Season 3 Part 1",
          year: 2018,
        },
        {
          anilistId: 104578,
          season: 4,
          episodeCount: 10,
          name: "Attack on Titan Season 3 Part 2",
          year: 2019,
        },
      ],
      resolvedTmdbSeasons: [
        { season: 1, episodeCount: 25 },
        { season: 2, episodeCount: 12 },
        { season: 3, episodeCount: 22 },
      ],
      lookupSeason: (id) => fribbMap.get(id),
      heiwaApiSeasons: [
        {
          season: 0,
          episodes: [{ episode: 1, title: "Le carnet d'Ilse", languages: ["VOSTFR"] }],
        },
        {
          season: 3,
          episodes: [
            { episode: 1, title: "Signal de fumée", languages: ["VF", "VOSTFR"] },
            { episode: 13, title: "La cité où tout a commencé", languages: ["VF", "VOSTFR"] },
          ],
        },
      ],
    });

    // Only Season 3 (filtered to 2 available episodes) + Season 0 Specials
    assert.equal(displaySeasons.length, 2);
    assert.equal(displaySeasons[0]?.displaySeason, 1);
    assert.equal(displaySeasons[0]?.episodes.length, 2);
    assert.equal(displaySeasons[0]?.episodes[1]?.tmdbSeason, 3);
    assert.equal(displaySeasons[0]?.episodes[1]?.tmdbEpisode, 13);
    assert.equal(displaySeasons[0]?.episodes[1]?.title, "La cité où tout a commencé");
    assert.equal(displaySeasons[1]?.displaySeason, 0);
    assert.equal(displaySeasons[1]?.name, "Spéciaux");
    assert.equal(displaySeasons[1]?.episodes[0]?.title, "Le carnet d'Ilse");
  });
});
