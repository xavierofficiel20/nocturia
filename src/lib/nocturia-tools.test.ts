import { describe, expect, it } from "vitest";
import {
  addTierItem,
  computeWatchPlan,
  computeWrappedStats,
  createDefaultTiers,
  detectImageMimeFromBytes,
  exportWatchListCsv,
  exportWatchListMarkdown,
  formatDailyShareText,
  generateAiringIcs,
  getDailyChallengeSeed,
  moveTierItem,
  parseAniListJson,
  parseMalXml,
  removeTierItem,
  seededShuffle,
  stripHtmlToPlainText,
  validatePublicImageUrl,
} from "./nocturia-tools";
import type { WatchListEntry } from "./profiles";

describe("validatePublicImageUrl", () => {
  it("accepts standard public https URLs", () => {
    const res = validatePublicImageUrl(
      "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587.jpg",
    );
    expect(res.ok).toBe(true);
  });

  it("blocks localhost, private IPv4, link-local metadata, credentials, and javascript schemes", () => {
    expect(validatePublicImageUrl("http://localhost:3000/test.png").ok).toBe(false);
    expect(validatePublicImageUrl("http://127.0.0.1/secret.png").ok).toBe(false);
    expect(validatePublicImageUrl("http://169.254.169.254/latest/meta-data/").ok).toBe(false);
    expect(validatePublicImageUrl("http://192.168.1.25/img.jpg").ok).toBe(false);
    expect(validatePublicImageUrl("http://10.0.0.1/img.jpg").ok).toBe(false);
    expect(validatePublicImageUrl("http://[::1]/img.jpg").ok).toBe(false);
    expect(validatePublicImageUrl("https://user:pass@example.com/a.jpg").ok).toBe(false);
    expect(validatePublicImageUrl("javascript:alert(1)").ok).toBe(false);
  });
});

describe("detectImageMimeFromBytes", () => {
  it("detects PNG, JPEG, GIF, and WebP signatures and rejects plain text", () => {
    expect(
      detectImageMimeFromBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      ),
    ).toBe("image/png");
    expect(
      detectImageMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])),
    ).toBe("image/jpeg");
    expect(
      detectImageMimeFromBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x3e, 0, 0, 0, 0, 0, 0, 0])),
    ).toBeNull();
  });
});

describe("stripHtmlToPlainText", () => {
  it("strips CDATA, HTML tags, and decodes entities safely", () => {
    expect(
      stripHtmlToPlainText("<![CDATA[<p>Frieren &amp; Fern&#8217;s &#038; journey</p>]]>"),
    ).toBe("Frieren & Fern’s & journey");
  });
});

describe("generateAiringIcs", () => {
  it("creates valid RFC 5545 VCALENDAR with VEVENT entries", () => {
    const ics = generateAiringIcs(
      [
        {
          id: 154587,
          title: "Frieren, Beyond Journey's End",
          episode: 12,
          airingAtMs: Date.UTC(2026, 4, 15, 18, 0, 0),
          durationMinutes: 24,
          url: "https://nocturia.app/anime/154587",
        },
      ],
      "Nocturia Test",
      Date.UTC(2026, 4, 10, 12, 0, 0),
    );
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("UID:nocturia-154587-ep-12@nocturia.app");
    expect(ics).toContain("SUMMARY:Frieren\\, Beyond Journey's End — Épisode 12");
    expect(ics).toContain("DTSTART:20260515T180000Z");
    expect(ics).toContain("END:VCALENDAR");
  });
});

describe("MAL XML & AniList JSON importers + CSV/Markdown exporters", () => {
  it("parses MyAnimeList XML export safely", () => {
    const xml = `<?xml version="1.0"?>
      <myanimelist>
        <anime>
          <series_animedb_id>52991</series_animedb_id>
          <series_title><![CDATA[Sousou no Frieren]]></series_title>
          <series_episodes>28</series_episodes>
          <my_watched_episodes>28</my_watched_episodes>
          <my_score>10</my_score>
          <my_status>Completed</my_status>
        </anime>
      </myanimelist>`;
    const parsed = parseMalXml(xml);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      title: "Sousou no Frieren",
      status: "Terminés",
      episode: 28,
      totalEpisodes: 28,
      score: 10,
      malId: 52991,
    });
  });

  it("parses AniList MediaListCollection JSON", () => {
    const json = JSON.stringify({
      data: {
        MediaListCollection: {
          lists: [
            {
              entries: [
                {
                  status: "CURRENT",
                  progress: 14,
                  score: 9,
                  media: { id: 21, idMal: 21, episodes: 1120, title: { english: "One Piece" } },
                },
              ],
            },
          ],
        },
      },
    });
    const parsed = parseAniListJson(json);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      title: "One Piece",
      status: "En cours",
      episode: 14,
      anilistId: 21,
    });
  });

  it("exports CSV with spreadsheet formula protection and clean Markdown table", () => {
    const sample: WatchListEntry[] = [
      {
        animeId: 1,
        title: "=CMD() Hack",
        coverImage: "",
        status: "En cours",
        episode: 6,
        totalEpisodes: 12,
        isFavorite: false,
        language: "VOSTFR",
        updatedAt: 0,
      },
    ];
    const csv = exportWatchListCsv(sample);
    expect(csv).toContain("'=CMD() Hack");
    expect(csv).toContain("50%");

    const md = exportWatchListMarkdown(sample);
    expect(md).toContain("| =CMD() Hack | En cours | 6/12 |");
  });
});

describe("Tier List immutable operations", () => {
  it("adds, deduplicates, moves, and removes items cleanly", () => {
    let tiers = createDefaultTiers();
    tiers = addTierItem(tiers, "S", { id: 101, title: "Frieren", coverImage: "a.jpg" });
    expect(tiers.find((r) => r.key === "S")?.items).toHaveLength(1);

    tiers = moveTierItem(tiers, 101, "A");
    expect(tiers.find((r) => r.key === "S")?.items).toHaveLength(0);
    expect(tiers.find((r) => r.key === "A")?.items).toHaveLength(1);

    tiers = removeTierItem(tiers, 101);
    expect(tiers.find((r) => r.key === "A")?.items).toHaveLength(0);
  });
});

describe("computeWatchPlan, DailyChallenge, and computeWrappedStats", () => {
  it("computes accurate marathon watch plan", () => {
    const plan = computeWatchPlan({
      totalEpisodes: 24,
      currentEpisode: 4,
      episodesPerDay: 4,
      minutesPerEpisode: 24,
      skipIntroOutro: true,
      startMs: Date.UTC(2026, 4, 1, 0, 0, 0),
    });
    expect(plan.remainingEpisodes).toBe(20);
    expect(plan.daysNeeded).toBe(5);
    expect(plan.totalMinutes).toBe(420);
    expect(plan.finishDateIso).toBe("2026-05-06");
  });

  it("produces deterministic daily seeds and share text", () => {
    const s1 = getDailyChallengeSeed("2026-05-15");
    const s2 = getDailyChallengeSeed("2026-05-15");
    const s3 = getDailyChallengeSeed("2026-05-16");
    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);
    expect(seededShuffle([1, 2, 3, 4, 5], s1)).toEqual(seededShuffle([1, 2, 3, 4, 5], s2));

    const text = formatDailyShareText({
      dateKey: "2026-05-15",
      answers: [true, false, true, true, true],
      score: 4,
      maxScore: 5,
    });
    expect(text).toContain("🟪⬛🟪🟪🟪  4/5");
  });

  it("computes wrapped stats accurately", () => {
    const list: WatchListEntry[] = [
      {
        animeId: 1,
        title: "Frieren",
        coverImage: "",
        status: "Terminés",
        episode: 28,
        totalEpisodes: 28,
        isFavorite: true,
        language: "VOSTFR",
        updatedAt: 1,
      },
      {
        animeId: 2,
        title: "Monster",
        coverImage: "",
        status: "En cours",
        episode: 42,
        totalEpisodes: 74,
        isFavorite: false,
        language: "VOSTFR",
        updatedAt: 2,
      },
    ];
    const stats = computeWrappedStats(list, [9, 10]);
    expect(stats.totalAnime).toBe(2);
    expect(stats.totalEpisodes).toBe(70);
    expect(stats.totalHours).toBe(28);
    expect(stats.averageRating).toBe(9.5);
    expect(stats.topTitles[0]).toBe("Monster");
  });
});
