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
  ORB_MODEL_PRESETS,
  buildAsciiSoundMountain,
  computeOrbGaze,
  formatVoiceElapsed,
  getOrbModelPreset,
  resolveFrenchTimeOfDay,
  scrambleRevealingWord,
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
});
