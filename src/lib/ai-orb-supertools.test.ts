import { describe, expect, it } from "vitest";
import {
  SUPER_TOOLS,
  SUPER_TOOL_COUNT,
  discoverSuperTools,
  executeSuperTool,
  listSuperToolCategories,
  selectRelevantSuperToolSchemas,
  type SuperToolRuntimeDeps,
} from "./ai-super-tools";
import { AI_TOOL_COUNT } from "./ai.server";
import {
  ORB_CLICK_EMOTIONS,
  ORB_DISLIKE_MOUTHS,
  ORB_LIKE_MOUTHS,
  ORB_MODEL_PRESETS,
  buildAsciiSoundMountain,
  buildOrbPalette,
  computeOrbGaze,
  createOrbAnimeReaction,
  formatVoiceElapsed,
  getOrbEmotionMeta,
  getOrbModelPreset,
  pickAnimeReactionSentiment,
  pickNextOrbEmotion,
  pickOrbMouthForSentiment,
  resolveFrenchTimeOfDay,
  scrambleRevealingWord,
  shouldTriggerHoverAnimeReaction,
  type OrbEmotionId,
} from "./ai-orb-math";

function makeStubDeps(): SuperToolRuntimeDeps {
  return {
    account: {
      authenticated: true,
      activeProfile: "Sora",
      streakDays: 5,
      stats: {
        completed: 14,
        watching: 3,
        planned: 9,
        favorites: 4,
        episodesWatched: 210,
      },
      recentHistory: [{ anilistId: 154587, title: "Frieren", season: 1, episode: 12 }],
      list: [
        { anilistId: 154587, title: "Frieren", status: "watching", favorite: true },
        { anilistId: 21, title: "One Piece", status: "plan_to_watch", favorite: false },
      ],
      favorites: [{ anilistId: 154587, title: "Frieren" }],
    },
    searchAnime: async () => [{ id: 154587, title: "Frieren", score: 93 }],
    getAnimeDetails: async () => ({ id: 154587, title: "Frieren" }),
    webSearch: async () => [{ title: "Test", url: "https://example.com", snippet: "OK" }],
    searchAnimeThemes: async () => [],
    searchCharacters: async () => [],
    searchStudios: async () => [],
    fetchCrossIntel: async () => ({}),
    fetchLatestAnimeNews: async () => [],
    queryBubbleGateway: async () => ({ ok: true }),
  };
}

describe("Yume — Anime-Only Super Tools & NVIDIA NIM", () => {
  it("exposes exclusively anime and Nocturia tools with unique names", () => {
    expect(SUPER_TOOL_COUNT).toBeGreaterThanOrEqual(100);
    expect(AI_TOOL_COUNT).toBeGreaterThan(SUPER_TOOL_COUNT);
    const uniqueNames = new Set(SUPER_TOOLS.map((t) => t.name));
    expect(uniqueNames.size).toBe(SUPER_TOOLS.length);

    const categories = listSuperToolCategories();
    expect(categories.monde_savoir).toBeFalsy();
    expect(categories.maths_conversion).toBeFalsy();
    expect(categories.texte_dev).toBeFalsy();
    expect(SUPER_TOOLS.some((t) => t.name.startsWith("weather_"))).toBe(false);
    expect(SUPER_TOOLS.some((t) => t.name === "news_tech_live")).toBe(false);
    expect(SUPER_TOOLS.some((t) => t.name === "wiki_search_fr")).toBe(false);
    expect(Object.values(categories).filter((count) => count > 0).length).toBeGreaterThanOrEqual(8);
  });

  it("discovers and routes relevant anime super tools dynamically from French queries", () => {
    const offTopicHits = discoverSuperTools("pourcentage", undefined, 10);
    expect(offTopicHits.every((t) => t.category !== "maths_conversion")).toBe(true);

    const schemas = selectRelevantSuperToolSchemas(
      "Je veux un animé sombre de MAPPA dans le genre psychologique",
      12,
    );
    expect(schemas.length).toBeGreaterThan(0);
    expect(schemas.every((s) => s.type === "function" && Boolean(s.function.name))).toBe(true);
  });

  it("executes anime super tools deterministically", async () => {
    const deps = makeStubDeps();
    const firstQuoteTool = SUPER_TOOLS.find((t) => t.category === "culture_jeux");
    expect(firstQuoteTool).toBeDefined();
    const res = await executeSuperTool(firstQuoteTool!.name, {}, deps);
    expect(res).toBeTruthy();

    const firstAccountTool = SUPER_TOOLS.find((t) => t.category === "compte_utilisateur");
    expect(firstAccountTool).toBeDefined();
    const accRes = await executeSuperTool(firstAccountTool!.name, {}, deps);
    expect(accRes).toBeTruthy();
  });
});

describe("Nocturia IA — Orb Gaze Tracking & Voice ASCII Waveform", () => {
  it("computes directional gaze toward the pointer and clamps within max offset", () => {
    const rightUp = computeOrbGaze({
      pointerX: 1120,
      pointerY: 160,
      orbCenterX: 60,
      orbCenterY: 840,
      maxEyeOffsetPx: 8.5,
    });
    expect(rightUp.eyeX).toBeGreaterThan(0);
    expect(rightUp.eyeY).toBeLessThan(0);
    expect(Math.hypot(rightUp.eyeX, rightUp.eyeY)).toBeLessThanOrEqual(8.51);

    const centered = computeOrbGaze({
      pointerX: 60,
      pointerY: 840,
      orbCenterX: 60,
      orbCenterY: 840,
    });
    expect(centered.eyeX).toBe(0);
    expect(centered.eyeY).toBe(0);
  });

  it("builds a centered ASCII sound pyramid and formats voice dictation state", () => {
    const lines = buildAsciiSoundMountain({
      columns: 44,
      rows: 6,
      level: 0.72,
      phase: 1.4,
    });
    expect(lines).toHaveLength(6);
    expect(lines.every((line) => line.length === 44)).toBe(true);
    expect(lines[5]!.trim().length).toBeGreaterThan(10);

    expect(formatVoiceElapsed(0)).toBe("0:00");
    expect(formatVoiceElapsed(65)).toBe("1:05");

    expect(scrambleRevealingWord("Nocturia", 1, 3)).toBe("Nocturia");
    expect(scrambleRevealingWord("Nocturia", 0.25, 3)).toHaveLength("Nocturia".length);

    expect(ORB_MODEL_PRESETS.every((p) => p.provider === "nvidia")).toBe(true);
    expect(getOrbModelPreset("Deep").reasoning).toBe("high");
    expect(resolveFrenchTimeOfDay(21)).toBe("soir");
    expect(resolveFrenchTimeOfDay(2)).toBe("nuit");
  });

  it("picks a strictly different emotion on every click and cycles cleanly", () => {
    expect(ORB_CLICK_EMOTIONS.length).toBeGreaterThanOrEqual(8);
    expect(getOrbEmotionMeta("neutral").id).toBe("neutral");

    let current: OrbEmotionId = "neutral";
    const recent: OrbEmotionId[] = [];
    const seen = new Set<OrbEmotionId>();

    for (let i = 0; i < ORB_CLICK_EMOTIONS.length; i += 1) {
      const next = pickNextOrbEmotion(current, recent, (i * 0.37) % 1);
      expect(next).not.toBe(current);
      expect(next).not.toBe("neutral");
      recent.push(next);
      seen.add(next);
      current = next;
    }

    // With full recent history avoiding repeats, every click emotion is visited
    expect(seen.size).toBe(ORB_CLICK_EMOTIONS.length);

    // Even when recent history is full, fallback still never repeats current
    const afterFull = pickNextOrbEmotion(current, recent, 0);
    expect(afterFull).not.toBe(current);
  });

  it("adapts the orb lighting palette to any theme or custom hex color", () => {
    const emerald = buildOrbPalette("#10b981");
    const crimson = buildOrbPalette("#ef4444");
    const withAurora = buildOrbPalette("#22d3ee", ["#22d3ee", "#f472b6", "#38bdf8"]);

    expect(emerald.accentHex).toBe("#10b981");
    expect(crimson.accentHex).toBe("#ef4444");
    expect(emerald.haloBg).not.toBe(crimson.haloBg);
    expect(emerald.sphereGradient(48, 36)).not.toBe(crimson.sphereGradient(48, 36));
    expect(emerald.floorShadowBg).not.toBe(crimson.floorShadowBg);
    expect(withAurora.rimBg).toContain("rgba(244,114,182,");
    expect(withAurora.sphereGradient(50, 40)).toContain("rgba(56,189,248,");
    expect(emerald.swirlConicBg).toContain("conic-gradient");
    expect(emerald.swirlConicBg).not.toBe(crimson.swirlConicBg);
    expect(emerald.blobABg).not.toBe(crimson.blobABg);
    expect(emerald.blobBBg).not.toBe(crimson.blobBBg);

    // Invalid hex falls back cleanly without NaN
    const fallback = buildOrbPalette("not-a-color");
    expect(fallback.haloBg).not.toContain("NaN");
    expect(fallback.boxShadow).not.toContain("NaN");
    expect(fallback.swirlConicBg).not.toContain("NaN");
  });

  it("picks like/dislike anime reactions with matching mouths, head gestures, and hover cooldown", () => {
    expect(pickAnimeReactionSentiment({ averageScore: 92, randomValue: 0.5 })).toBe("like");
    expect(pickAnimeReactionSentiment({ averageScore: 92, randomValue: 0.95 })).toBe("dislike");
    expect(pickAnimeReactionSentiment({ averageScore: 52, randomValue: 0.5 })).toBe("dislike");
    expect(pickAnimeReactionSentiment({ averageScore: 52, randomValue: 0.1 })).toBe("like");

    const likeMouth = pickOrbMouthForSentiment("like", 0.4);
    const dislikeMouth = pickOrbMouthForSentiment("dislike", 0.7);
    expect(ORB_LIKE_MOUTHS).toContain(likeMouth);
    expect(ORB_DISLIKE_MOUTHS).toContain(dislikeMouth);

    const liked = createOrbAnimeReaction({
      sentiment: "like",
      animeId: 154587,
      animeTitle: "Frieren",
      randomValue: 0.1,
      key: 1,
    });
    expect(liked.headGesture).toBe("nod");
    expect(liked.emotion).toBe("like");
    expect(liked.label).toContain("Frieren");

    const disliked = createOrbAnimeReaction({
      sentiment: "dislike",
      animeId: 999,
      animeTitle: "Meh Anime",
      randomValue: 0.5,
      key: 2,
    });
    expect(disliked.headGesture).toBe("shake");
    expect(disliked.emotion).toBe("dislike");
    expect(disliked.label).toContain("Meh Anime");

    // Hover cooldown & rarity gating
    expect(
      shouldTriggerHoverAnimeReaction({
        lastReactionAtMs: 10_000,
        nowMs: 15_000,
        cooldownMs: 22_000,
        probability: 1,
        randomValue: 0.01,
      }),
    ).toBe(false);
    expect(
      shouldTriggerHoverAnimeReaction({
        lastReactionAtMs: 10_000,
        nowMs: 40_000,
        cooldownMs: 22_000,
        probability: 0.2,
        randomValue: 0.15,
      }),
    ).toBe(true);
    expect(
      shouldTriggerHoverAnimeReaction({
        lastReactionAtMs: 10_000,
        nowMs: 40_000,
        cooldownMs: 22_000,
        probability: 0.2,
        randomValue: 0.75,
      }),
    ).toBe(false);
  });
});
