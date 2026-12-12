import { describe, expect, it } from "vitest";
import {
  AI_MODELS,
  AUTO_GROQ_MODEL,
  AUTO_NVIDIA_MODEL,
  AUTO_SMALL_MAX_CHARS,
  DEFAULT_PROVIDER,
  DEFAULT_REASONING,
  isAutoSmallRequest,
  modelsForProvider,
  normalizeProvider,
  normalizeReasoning,
  reasoningProfile,
  resolvePlan,
} from "./ai.catalog";

const both = ["groq", "nvidia"] as const;

describe("mode Auto", () => {
  it("envoie une petite question sur Groq", () => {
    const plan = resolvePlan({
      provider: "auto",
      reasoning: "low",
      lastUserMessage: "Un anime court à voir ce soir ?",
      turns: 1,
      available: [...both],
    });

    expect(plan.provider).toBe("groq");
    expect(plan.model).toBe(AUTO_GROQ_MODEL);
    expect(plan.reason).toBe("auto-petite");
  });

  it("envoie une demande lourde sur NVIDIA", () => {
    const plan = resolvePlan({
      provider: "auto",
      reasoning: "high",
      lastUserMessage:
        "Compare mon historique avec les tendances et recommande un classement détaillé",
      turns: 2,
      available: [...both],
    });

    expect(plan.provider).toBe("nvidia");
    expect(plan.model).toBe(AUTO_NVIDIA_MODEL);
    expect(plan.reason).toBe("auto-volumineuse");
    expect(plan.reasoning).toBe("high");
  });

  it("bascule sur NVIDIA quand Groq est saturé (clé absente)", () => {
    const plan = resolvePlan({
      provider: "auto",
      lastUserMessage: "Salut",
      turns: 0,
      available: ["nvidia"],
    });

    expect(plan.provider).toBe("nvidia");
    expect(plan.model).toBe(AUTO_NVIDIA_MODEL);
  });

  it("bascule sur Groq quand seul Groq est configuré", () => {
    const plan = resolvePlan({
      provider: "auto",
      lastUserMessage: "Analyse détaillée de mon historique",
      turns: 3,
      available: ["groq"],
    });

    expect(plan.provider).toBe("groq");
    expect(plan.model).toBe(AUTO_GROQ_MODEL);
  });
});

describe("sélection manuelle", () => {
  it("respecte le fournisseur choisi", () => {
    const plan = resolvePlan({
      provider: "nvidia",
      reasoning: "medium",
      lastUserMessage: "Bonjour",
      turns: 0,
      available: [...both],
    });

    expect(plan.provider).toBe("nvidia");
    expect(plan.reason).toBe("manuel");
    expect(plan.reasoning).toBe("medium");
  });

  it("ignore un modèle qui appartient à l'autre fournisseur", () => {
    const plan = resolvePlan({
      provider: "groq",
      model: "deepseek-ai/deepseek-r1",
      lastUserMessage: "Bonjour",
      turns: 0,
      available: [...both],
    });

    expect(plan.provider).toBe("groq");
    expect(plan.model).toBe(AUTO_GROQ_MODEL);
  });

  it("utilise le modèle demandé s'il correspond au fournisseur", () => {
    const plan = resolvePlan({
      provider: "nvidia",
      model: "nvidia/nemotron-3-ultra-550b-a55b",
      lastUserMessage: "Bonjour",
      turns: 0,
      available: [...both],
    });

    expect(plan.model).toBe("nvidia/nemotron-3-ultra-550b-a55b");
  });

  it("replie sur un fournisseur configuré si la clé demandée manque", () => {
    const plan = resolvePlan({
      provider: "nvidia",
      lastUserMessage: "Bonjour",
      turns: 0,
      available: ["groq"],
    });

    expect(plan.provider).toBe("groq");
    expect(plan.reason).toBe("repli");
  });
});

describe("niveaux de réflexion", () => {
  it("augmente le budget de tokens avec le niveau", () => {
    const budgets = (["off", "low", "medium", "high"] as const).map(
      (level) => reasoningProfile(level).maxTokens,
    );

    expect(budgets).toEqual([...budgets].sort((a, b) => a - b));
    expect(reasoningProfile("high").maxTokens).toBeGreaterThan(reasoningProfile("off").maxTokens);
  });

  it("retombe sur les valeurs par défaut si l'entrée est inconnue", () => {
    expect(normalizeProvider("mistral")).toBe(DEFAULT_PROVIDER);
    expect(normalizeReasoning("maximum")).toBe(DEFAULT_REASONING);
    expect(reasoningProfile(normalizeReasoning(undefined)).id).toBe(DEFAULT_REASONING);
  });
});

describe("catalogue", () => {
  it("couvre les deux fournisseurs", () => {
    expect(modelsForProvider("groq").length).toBeGreaterThan(0);
    expect(modelsForProvider("nvidia").length).toBeGreaterThan(0);
    expect(modelsForProvider("groq").every((model) => model.provider === "groq")).toBe(true);
    expect(modelsForProvider("nvidia").every((model) => model.provider === "nvidia")).toBe(true);
    expect(AI_MODELS.length).toBe(
      modelsForProvider("groq").length + modelsForProvider("nvidia").length,
    );
  });

  it("détecte les messages longs comme volumineux", () => {
    expect(isAutoSmallRequest("a".repeat(AUTO_SMALL_MAX_CHARS + 1), 0)).toBe(false);
    expect(isAutoSmallRequest("a".repeat(AUTO_SMALL_MAX_CHARS), 0)).toBe(true);
  });
});
