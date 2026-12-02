import { describe, expect, it } from "vitest";
import { getAniListSeriesRoot, type AniListRelationMedia } from "./anilist";

function relationMedia(
  id: number,
  title: string,
  year: number,
  prequel?: AniListRelationMedia,
): AniListRelationMedia {
  return {
    id,
    format: "TV",
    title: { english: title, romaji: title, native: null, userPreferred: title },
    synonyms: [],
    seasonYear: year,
    startDate: { year },
    episodes: 24,
    status: year >= 2027 ? "NOT_YET_RELEASED" : "FINISHED",
    nextAiringEpisode: year >= 2027 ? { episode: 1 } : null,
    relations: { edges: prequel ? [{ relationType: "PREQUEL", node: prequel }] : [] },
  };
}

describe("getAniListSeriesRoot", () => {
  it("counts a three-season prequel chain and returns the first season title and year", () => {
    const root = relationMedia(1, "The Apothecary Diaries", 2023);
    const secondSeason = relationMedia(2, "The Apothecary Diaries Season 2", 2025, root);
    const thirdSeason = relationMedia(3, "The Apothecary Diaries Season 3", 2027, secondSeason);
    root.relations = { edges: [{ relationType: "SEQUEL", node: secondSeason }] };
    secondSeason.relations = {
      edges: [
        { relationType: "PREQUEL", node: root },
        { relationType: "SEQUEL", node: thirdSeason },
      ],
    };
    thirdSeason.relations = { edges: [{ relationType: "PREQUEL", node: secondSeason }] };
    const seriesRoot = getAniListSeriesRoot({
      id: thirdSeason.id,
      title: thirdSeason.title,
      seasonYear: thirdSeason.seasonYear,
      startDate: thirdSeason.startDate,
      synonyms: thirdSeason.synonyms,
      episodes: thirdSeason.episodes,
      relations: thirdSeason.relations ?? { edges: [] },
    });

    expect(seriesRoot).toMatchObject({
      id: root.id,
      title: { english: "The Apothecary Diaries", romaji: "The Apothecary Diaries" },
      year: 2023,
      targetSeason: 3,
      seasons: [
        { season: 1, episodeCount: 24, name: "The Apothecary Diaries" },
        {
          season: 2,
          episodeCount: 24,
          name: "The Apothecary Diaries Season 2",
          year: 2025,
          status: "FINISHED",
          expectedEpisodes: 24,
        },
        {
          season: 3,
          episodeCount: 24,
          name: "The Apothecary Diaries Season 3",
          year: 2027,
          status: "NOT_YET_RELEASED",
          expectedEpisodes: 24,
        },
      ],
    });
  });

  it("keeps Frieren as season one when no TV prequel exists", () => {
    const frieren = relationMedia(154587, "Frieren: Beyond Journey's End", 2023);
    const seriesRoot = getAniListSeriesRoot({
      id: frieren.id,
      title: frieren.title,
      seasonYear: frieren.seasonYear,
      startDate: frieren.startDate,
      synonyms: frieren.synonyms,
      episodes: frieren.episodes,
      relations: frieren.relations ?? { edges: [] },
    });

    expect(seriesRoot).toMatchObject({
      title: { english: "Frieren: Beyond Journey's End" },
      year: 2023,
      targetSeason: 1,
      seasons: [{ season: 1, episodeCount: 24, name: "Frieren: Beyond Journey's End" }],
    });
  });
});
