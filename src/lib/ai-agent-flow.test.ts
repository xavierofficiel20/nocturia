import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAiTokenLedger, estimateMessagesTokens } from "./ai-token-budget";
import { runAgent, type AiEvent } from "./ai.server";

describe("runAgent — NVIDIA Build rapide sans attente et publication groupée", () => {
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

  it("route vers NVIDIA Build avec le modèle rapide sans pause artificielle et publie la réponse complète à la fin", async () => {
    process.env["NVIDIA_API_KEY"] = "nvapi-test-key";
    delete process.env["GROQ_API_KEY"];
    globalAiTokenLedger.reset();

    let nvidiaTurn = 0;
    const nvidiaUrls: string[] = [];
    const nvidiaPayloads: Array<{
      model: string;
      max_tokens: number;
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
          max_tokens: number;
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
                  content: "Voici les accès directs vers le Jukebox et la Roue de la Fortune.",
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

    // 2. Tous les appels ciblent NVIDIA Build avec le modèle rapide par défaut et un contexte compact
    expect(nvidiaUrls).toHaveLength(2);
    expect(nvidiaPayloads).toHaveLength(2);
    for (const payload of nvidiaPayloads) {
      expect(payload.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
      const estInput = estimateMessagesTokens(
        payload.messages as Parameters<typeof estimateMessagesTokens>[0],
        payload.tools,
      );
      expect(estInput + payload.max_tokens).toBeLessThanOrEqual(6_000);
      expect(payload.max_tokens).toBeGreaterThanOrEqual(64);
    }

    // 3. Le registre comptabilise bien les tokens utilisés (1460 + 1790)
    expect(globalAiTokenLedger.usedTokens()).toBe(3_250);
  });
});
