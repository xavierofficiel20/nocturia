import { describe, expect, it, vi } from "vitest";
import {
  AI_TOOL_COOLDOWN_MS,
  SITE_TOOL_CATALOG,
  abortableSleep,
  computeAnimeComparison,
  createToolCooldownGate,
  formatColoredTextTool,
  isSafeInternalRoute,
  pickRouletteCandidate,
  resolveSiteToolAction,
  safeExternalUrl,
} from "./ai-tools-engine";

describe("createToolCooldownGate", () => {
  it("exécute le premier outil immédiatement sans attente, puis impose le délai avant le deuxième", async () => {
    let clock = 10_000;
    const sleeps: number[] = [];
    const waits: number[] = [];

    const gate = createToolCooldownGate({
      cooldownMs: 2_500,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    });

    const firstWait = await gate.waitBeforeTool((ms) => waits.push(ms));
    expect(firstWait).toBe(0);
    expect(waits).toEqual([]);
    expect(sleeps).toEqual([]);

    // Le premier outil s'exécute pendant 400ms puis se termine
    clock += 400;
    gate.markToolFinished();
    expect(gate.getCompletedCount()).toBe(1);

    // 500ms plus tard, un second outil est demandé : il doit attendre exactement 2000ms
    clock += 500;
    const secondWait = await gate.waitBeforeTool((ms) => waits.push(ms));
    expect(secondWait).toBe(2_000);
    expect(waits).toEqual([2_000]);
    expect(sleeps).toEqual([2_000]);

    gate.markToolFinished();

    // Si plus de 2500ms se sont déjà écoulées depuis le second outil, aucune attente n'est ajoutée
    clock += 3_000;
    const thirdWait = await gate.waitBeforeTool((ms) => waits.push(ms));
    expect(thirdWait).toBe(0);
    expect(waits).toEqual([2_000]);
  });

  it("annule proprement l'attente si le signal AbortController est déclenché", async () => {
    const controller = new AbortController();
    const gate = createToolCooldownGate({
      cooldownMs: 5_000,
      sleep: abortableSleep,
    });

    gate.markToolFinished();
    const waitPromise = gate.waitBeforeTool(undefined, controller.signal);
    controller.abort();

    await expect(waitPromise).rejects.toThrow("Requête interrompue");
  });

  it("expose un cooldown par défaut fixé à 0 ms (aucune attente sur NVIDIA Build 40 req/min)", () => {
    expect(AI_TOOL_COOLDOWN_MS).toBe(0);
  });

  it("déclenche onWait avec la durée exacte avant d'attendre", async () => {
    const onWait = vi.fn();
    let clock = 1_000;
    const gate = createToolCooldownGate({
      cooldownMs: 1_500,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
    });

    gate.markToolFinished();
    await gate.waitBeforeTool(onWait);
    expect(onWait).toHaveBeenCalledTimes(1);
    expect(onWait).toHaveBeenCalledWith(1_500);
  });
});

describe("SITE_TOOL_CATALOG & resolveSiteToolAction", () => {
  it("contient uniquement des routes internes sûres", () => {
    expect(SITE_TOOL_CATALOG.length).toBeGreaterThanOrEqual(12);
    for (const tool of SITE_TOOL_CATALOG) {
      expect(isSafeInternalRoute(tool.href)).toBe(true);
      expect(tool.label.length).toBeGreaterThan(2);
    }
  });

  it("résout les identifiants directs et les alias courants", () => {
    expect(resolveSiteToolAction("jukebox")?.href).toBe("/outils?tab=jukebox");
    expect(resolveSiteToolAction("scene")?.href).toBe("/outils?tab=scene");
    expect(resolveSiteToolAction("tier-list")?.href).toBe("/outils?tab=tierlist");
    expect(resolveSiteToolAction("jeux")?.href).toBe("/jeux");
    expect(resolveSiteToolAction("inconnu_xyz")).toBeNull();
  });

  it("rejette les routes externes ou protocol-relative", () => {
    expect(isSafeInternalRoute("https://evil.test")).toBe(false);
    expect(isSafeInternalRoute("//evil.test/x")).toBe(false);
    expect(isSafeInternalRoute("javascript:alert(1)")).toBe(false);
    expect(isSafeInternalRoute("/outils?tab=jukebox")).toBe(true);
  });
});

describe("safeExternalUrl", () => {
  it("autorise http/https et rejette les schémas dangereux", () => {
    expect(safeExternalUrl("https://anilist.co/anime/1")).toBe("https://anilist.co/anime/1");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<script>1</script>")).toBeNull();
    expect(safeExternalUrl("")).toBeNull();
    expect(safeExternalUrl(42)).toBeNull();
  });
});

describe("computeAnimeComparison", () => {
  it("calcule le gagnant au score, à la popularité, l'écart d'épisodes et les genres communs", () => {
    const result = computeAnimeComparison(
      {
        id: 1,
        title: "Frieren",
        score: 91,
        episodes: 28,
        popularity: 260_000,
        genres: ["Adventure", "Drama", "Fantasy"],
        studio: "MADHOUSE",
      },
      {
        id: 2,
        title: "Vinland Saga",
        score: 88,
        episodes: 24,
        popularity: 310_000,
        genres: ["Action", "Adventure", "Drama"],
        studio: "WIT STUDIO",
      },
    );

    expect(result.scoreWinner).toBe("Frieren");
    expect(result.popularityWinner).toBe("Vinland Saga");
    expect(result.sharedGenres).toEqual(["Adventure", "Drama"]);
    expect(result.episodeDiff).toBe(4);
    expect(result.verdict).toContain("Frieren");
    expect(result.verdict).toContain("Vinland Saga");
  });
});

describe("pickRouletteCandidate", () => {
  it("retourne null sur une liste vide et un choix déterministe avec une graine", () => {
    expect(pickRouletteCandidate([])).toBeNull();
    expect(pickRouletteCandidate(["A", "B", "C"], 4)).toBe("B");
  });
});

describe("formatColoredTextTool", () => {
  it("formate un texte simple en couleur nommée ou hexadécimale sûre", () => {
    const single = formatColoredTextTool({ text: "Nocturia", color: "cyan" });
    expect(single.formatted).toBe("{color:cyan}Nocturia{/color}");
    expect(single.segmentsCount).toBe(1);
    expect(single.paletteUsed).toEqual(["cyan"]);

    const hex = formatColoredTextTool({ text: "Alerte", color: "#38BDF8" });
    expect(hex.formatted).toBe("{color:#38bdf8}Alerte{/color}");
  });

  it("prend en charge plusieurs segments, badges, surlignages et dégradés", () => {
    const multi = formatColoredTextTool({
      segments: [
        { text: "Chef-d'œuvre", color: "vert", style: "badge" },
        { text: "Frieren", color: "bleu", toColor: "violet", style: "gradient" },
        { text: "2026", color: "gemini" },
      ],
    });
    expect(multi.segmentsCount).toBe(3);
    expect(multi.formatted).toBe(
      "{badge:vert}Chef-d'œuvre{/badge} {gradient:bleu-violet}Frieren{/gradient} {gradient:gemini}2026{/gradient}",
    );
  });

  it("neutralise les couleurs invalides et les balises de fermeture injectées", () => {
    const safe = formatColoredTextTool({
      text: "Bonjour {/color} monde",
      color: "javascript:alert(1)",
    });
    expect(safe.formatted).toBe("{color:violet}Bonjour  monde{/color}");
    expect(() => formatColoredTextTool({ text: "   " })).toThrow();
  });
});
