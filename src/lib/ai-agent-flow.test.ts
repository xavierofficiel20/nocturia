import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAiTokenLedger } from "./ai-token-budget";
import { runAgent, type AiEvent } from "./ai.server";

describe("runAgent — NVIDIA Build sans limite de tokens et synthèse garantie", () => {
  const originalNvidiaKey = process.env["NVIDIA_API_KEY"];
  const originalGroqKey = process.env["GROQ_API_KEY"];
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalAiTokenLedger.reset();
    globalThis.fetch = originalFetch;
    if (originalNvidiaKey === undefined) {
      delete process.env["NVIDIA_API_KEY"];
    } else {
      process.env["NVIDIA_API_KEY"] = originalNvidiaKey;
    }
    if (originalGroqKey === undefined) {
      delete process.env["GROQ_API_KEY"];
    } else {
      process.env["GROQ_API_KEY"] = originalGroqKey;
    }
    vi.restoreAllMocks();
  });

  it("route vers NVIDIA Build sans plafond max_tokens et publie la réponse complète à la fin", async () => {
    process.env["NVIDIA_API_KEY"] = "nvapi-test-key";
    delete process.env["GROQ_API_KEY"];
    globalAiTokenLedger.reset();

    let nvidiaTurn = 0;
    const nvidiaUrls: string[] = [];
    const nvidiaPayloads: Array<{
      model: string;
      max_tokens?: number;
      messages: Array<{ role: string; content: string | null }>;
      tools?: unknown[];
    }> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("integrate.api.nvidia.com/v1/models")) {
        return new Response(
          JSON.stringify({
            data: [
              { id: "nvidia/nemotron-3.5-lightning-30b-a3b" },
              { id: "meta/llama-3.3-70b-instruct" },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      }

      if (url.includes("integrate.api.nvidia.com/v1/chat/completions")) {
        nvidiaUrls.push(url);
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          model: string;
          max_tokens?: number;
          messages: Array<{ role: string; content: string | null }>;
          tools?: unknown[];
        };
        nvidiaPayloads.push(body);
        nvidiaTurn += 1;

        if (nvidiaTurn === 1) {
          return new Response(
            JSON.stringify({
              usage: { prompt_tokens: 1400, completion_tokens: 60, total_tokens: 1460 },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: null,
                    tool_calls: [
                      {
                        id: "call_1",
                        type: "function",
                        function: {
                          name: "open_site_tool",
                          arguments: JSON.stringify({ toolId: "jukebox" }),
                        },
                      },
                      {
                        id: "call_2",
                        type: "function",
                        function: {
                          name: "open_site_tool",
                          arguments: JSON.stringify({ toolId: "roue" }),
                        },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response(
          JSON.stringify({
            usage: { prompt_tokens: 1700, completion_tokens: 90, total_tokens: 1790 },
            choices: [
              {
                message: {
                  role: "assistant",
                  content:
                    "<think>Analyse terminée</think>Voici les accès directs vers le Jukebox et la Roue de la Fortune.",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    }) as typeof fetch;

    const events: AiEvent[] = [];
    const req = new Request("http://localhost/api/ai/chat", { method: "POST" });

    await runAgent(req, [{ role: "user", content: "Ouvre le jukebox et la roue" }], (ev) =>
      events.push(ev),
    );

    // 1. Les étapes de raisonnement/outils sont émises sans étape de pause inutile,
    // tandis que la réponse finale et les cartes restent tamponnées jusqu'à la fin
    const eventTypes = events.map((e) => e.type);
    const stepEvents = events.filter((e) => e.type === "step");
    expect(stepEvents.length).toBeGreaterThanOrEqual(4);
    expect(
      stepEvents.some((e) => (e["step"] as { status?: string } | undefined)?.status === "waiting"),
    ).toBe(false);

    const lastStepIndex = eventTypes.lastIndexOf("step");
    const actionsIndex = eventTypes.indexOf("actions");
    const textIndex = eventTypes.indexOf("text");
    const doneIndex = eventTypes.indexOf("done");

    expect(actionsIndex).toBeGreaterThan(lastStepIndex);
    expect(textIndex).toBeGreaterThan(actionsIndex);
    expect(doneIndex).toBe(eventTypes.length - 1);

    const textEvent = events.find((e) => e.type === "text");
    expect(textEvent?.["text"]).toBe(
      "Voici les accès directs vers le Jukebox et la Roue de la Fortune.",
    );

    // 2. Tous les appels ciblent NVIDIA Build sans aucun plafond max_tokens artificiel
    expect(nvidiaUrls).toHaveLength(2);
    expect(nvidiaPayloads).toHaveLength(2);
    for (const payload of nvidiaPayloads) {
      expect(payload.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
      expect(payload.max_tokens).toBeUndefined();
    }

    // 3. Le registre comptabilise bien les tokens utilisés (1460 + 1790)
    expect(globalAiTokenLedger.usedTokens()).toBe(3_250);
  });

  it("force une passe de synthèse sans outils si les 5 tours consomment uniquement des outils", async () => {
    process.env["NVIDIA_API_KEY"] = "nvapi-test-key";
    delete process.env["GROQ_API_KEY"];
    globalAiTokenLedger.reset();

    let callIndex = 0;
    const toolChoicesPerCall: Array<boolean> = [];
    const toolIds = ["jukebox", "roue", "catalogue", "saison", "arcade"] as const;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("integrate.api.nvidia.com/v1/models")) {
        return new Response(
          JSON.stringify({ data: [{ id: "nvidia/nemotron-3.5-lightning-30b-a3b" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("integrate.api.nvidia.com/v1/chat/completions")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { tools?: unknown[] };
        toolChoicesPerCall.push(Array.isArray(body.tools) && body.tools.length > 0);
        const currentTurn = callIndex;
        callIndex += 1;

        if (currentTurn < 5) {
          const toolId = toolIds[currentTurn] ?? "catalogue";
          return new Response(
            JSON.stringify({
              usage: { prompt_tokens: 1000, completion_tokens: 40, total_tokens: 1040 },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: null,
                    tool_calls: [
                      {
                        id: `call_turn_${currentTurn}`,
                        type: "function",
                        function: {
                          name: "open_site_tool",
                          arguments: JSON.stringify({ toolId }),
                        },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        // 6e appel : passe de synthèse sans outils
        return new Response(
          JSON.stringify({
            usage: { prompt_tokens: 2000, completion_tokens: 120, total_tokens: 2120 },
            choices: [
              {
                message: {
                  role: "assistant",
                  content:
                    "Conclusion : la saison finale d'[Oshi no Ko] est annoncée sans date précise pour le moment.",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    }) as typeof fetch;

    const events: AiEvent[] = [];
    await runAgent(
      new Request("http://localhost/api/ai/chat", { method: "POST" }),
      [{ role: "user", content: "Quand sort la saison finale ?" }],
      (ev) => events.push(ev),
    );

    expect(callIndex).toBe(6);
    expect(toolChoicesPerCall).toEqual([true, true, true, true, true, false]);
    const textEvent = events.find((e) => e.type === "text");
    expect(textEvent?.["text"]).toContain("Conclusion :");
    expect(textEvent?.["text"]).not.toBe(
      "Voici les éléments que j'ai rassemblés pour votre demande.",
    );
  });
});
