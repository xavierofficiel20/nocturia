import { describe, expect, it, vi } from "vitest";
import {
  AI_MAX_TOKENS_LIMIT,
  AI_SAFE_REQUEST_BUDGET,
  compactMessagesToBudget,
  compactToolResultForModel,
  createTokenBudgetLedger,
  estimateMessagesTokens,
  estimateTextTokens,
} from "./ai-token-budget";
import type { ProviderMessage } from "./ai.providers";

describe("estimateTextTokens & estimateMessagesTokens", () => {
  it("retourne 0 pour un texte vide et estime de façon prudente un texte non vide", () => {
    expect(estimateTextTokens("")).toBe(0);
    expect(estimateTextTokens(null)).toBe(0);
    expect(estimateTextTokens("Bonjour Nocturia")).toBeGreaterThanOrEqual(5);
  });

  it("prend en compte les messages, les tool_calls et les schémas d'outils", () => {
    const messages: ProviderMessage[] = [
      { role: "system", content: "Tu es Nocturia IA." },
      { role: "user", content: "Conseille-moi un animé court." },
    ];
    const withoutTools = estimateMessagesTokens(messages);
    const withTools = estimateMessagesTokens(messages, [
      { type: "function", function: { name: "search_catalogue", parameters: { type: "object" } } },
    ]);
    expect(withTools).toBeGreaterThan(withoutTools);
  });
});

describe("compactToolResultForModel", () => {
  it("produit toujours un JSON valide sous la limite demandée tout en gardant les identifiants", () => {
    const rawAnimeList = Array.from({ length: 12 }, (_, idx) => ({
      id: 100 + idx,
      title: `Anime Test ${idx}`,
      cover: "https://cdn.example.com/very/long/cover/url/image.jpg",
      banner: "https://cdn.example.com/very/long/banner/url/image.jpg",
      description: "Synopsis très long ".repeat(40),
      score: 85 + (idx % 10),
      genres: ["Action", "Drama", "Fantasy", "Sci-Fi", "Mystery"],
      episodes: 24,
      year: 2024,
    }));

    const compactJson = compactToolResultForModel("search_catalogue", rawAnimeList, 1_400);
    expect(compactJson.length).toBeLessThanOrEqual(1_400);

    const parsed = JSON.parse(compactJson) as Array<Record<string, unknown>>;
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed.length).toBeLessThanOrEqual(6);
    expect(parsed[0]?.["id"]).toBe(100);
    expect(parsed[0]?.["title"]).toBe("Anime Test 0");
    expect(parsed[0]?.["cover"]).toBeUndefined();
    expect(parsed[0]?.["banner"]).toBeUndefined();
  });

  it("préserve season, startDate et nextEpisode dans les fiches animés", () => {
    const compactJson = compactToolResultForModel("search_catalogue", [
      {
        id: 185407,
        title: "[Oshi no Ko] Final Season",
        season: "SUMMER",
        year: 2026,
        startDate: "2026-07-08",
        status: "NOT_YET_RELEASED",
        nextEpisode: { episode: 1, hoursUntil: 48 },
        genres: ["Drama", "Mystery"],
      },
    ]);
    const parsed = JSON.parse(compactJson) as Array<Record<string, unknown>>;
    expect(parsed[0]?.["season"]).toBe("SUMMER");
    expect(parsed[0]?.["startDate"]).toBe("2026-07-08");
    expect(parsed[0]?.["nextEpisode"]).toEqual({ episode: 1, hoursUntil: 48 });
  });

  it("retourne un JSON valide même pour une chaîne géante", () => {
    const compact = compactToolResultForModel(
      "web_search",
      [{ title: "A", url: "https://example.com", snippet: "x".repeat(5000), source: "DDG" }],
      500,
    );
    expect(compact.length).toBeLessThanOrEqual(500);
    expect(() => JSON.parse(compact)).not.toThrow();
  });
});

describe("compactMessagesToBudget", () => {
  it("supprime d'abord les anciens tours et maintient total <= 6000 tokens", () => {
    const longHistory: ProviderMessage[] = [
      { role: "system", content: "Instructions système Nocturia." },
      ...Array.from({ length: 20 }, (_, i) => ({
        role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
        content:
          `Tour ${i} : ` + "Voici une longue discussion sur les animés de la saison. ".repeat(35),
      })),
      { role: "user", content: "Quelle est ta meilleure reco finale ?" },
    ];

    const result = compactMessagesToBudget({
      messages: longHistory,
      desiredMaxTokens: 900,
      maxTotalTokens: AI_SAFE_REQUEST_BUDGET,
    });

    expect(result.trimmed).toBe(true);
    expect(result.estimatedTotalTokens).toBeLessThanOrEqual(AI_SAFE_REQUEST_BUDGET);
    expect(result.estimatedTotalTokens).toBeLessThanOrEqual(AI_MAX_TOKENS_LIMIT);
    expect(result.messages[0]?.role).toBe("system");
    expect(result.messages[result.messages.length - 1]?.content).toBe(
      "Quelle est ta meilleure reco finale ?",
    );
  });

  it("conserve tout l'historique sans troncature quand unlimited=true", () => {
    const longHistory: ProviderMessage[] = [
      { role: "system", content: "Instructions système Nocturia." },
      ...Array.from({ length: 12 }, (_, i) => ({
        role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
        content: `Tour ${i} : ` + "Contenu détaillé. ".repeat(60),
      })),
    ];
    const result = compactMessagesToBudget({
      messages: longHistory,
      desiredMaxTokens: 0,
      unlimited: true,
    });
    expect(result.trimmed).toBe(false);
    expect(result.messages).toHaveLength(longHistory.length);
  });

  it("plafonne maxTokens pour ne jamais dépasser 6000 tokens au total", () => {
    const result = compactMessagesToBudget({
      messages: [
        { role: "system", content: "Système" },
        { role: "user", content: "Mot ".repeat(4_000) },
      ],
      desiredMaxTokens: 2_000,
    });

    expect(result.estimatedTotalTokens).toBeLessThanOrEqual(AI_MAX_TOKENS_LIMIT);
    expect(result.maxTokens).toBeLessThanOrEqual(2_000);
    expect(result.maxTokens).toBeGreaterThanOrEqual(64);
  });
});

describe("createTokenBudgetLedger (6000 TPM)", () => {
  it("suit les réservations, ajuste selon usage réel et libère au bout de 60 s", async () => {
    let clock = 100_000;
    const waits: number[] = [];

    const ledger = createTokenBudgetLedger({
      limitPerMinute: 6_000,
      windowMs: 60_000,
      now: () => clock,
      sleep: async (ms) => {
        waits.push(ms);
        clock += ms;
      },
    });

    expect(ledger.availableTokens()).toBe(6_000);

    const r1 = ledger.reserve(4_200);
    expect(ledger.usedTokens()).toBe(4_200);
    expect(ledger.availableTokens()).toBe(1_800);

    // Groq renvoie un usage réel plus faible
    r1.finalize(3_500);
    expect(ledger.usedTokens()).toBe(3_500);
    expect(ledger.canFitNow(2_500)).toBe(true);
    expect(ledger.canFitNow(2_600)).toBe(false);

    // Une requête de 3_000 tokens attend l'expiration des 3_500 précédents
    clock += 15_000;
    const onWait = vi.fn();
    const r2 = await ledger.waitAndReserve(3_000, { onWait });
    expect(r2).not.toBeNull();
    expect(onWait).toHaveBeenCalledTimes(1);
    expect(waits[0]).toBeGreaterThan(40_000);
    expect(ledger.usedTokens()).toBe(3_000);
  });

  it("libère immédiatement une réservation annulée via release()", () => {
    const ledger = createTokenBudgetLedger({ limitPerMinute: 6_000 });
    const res = ledger.reserve(2_000);
    expect(ledger.usedTokens()).toBe(2_000);
    res.release();
    expect(ledger.usedTokens()).toBe(0);
  });
});
