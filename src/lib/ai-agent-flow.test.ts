import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAiTokenLedger, estimateMessagesTokens } from "./ai-token-budget";
import { runAgent, type AiEvent } from "./ai.server";

describe("runAgent — plafond 6000 tokens et publication finale groupée", () => {
  const originalKey = process.env["GROQ_API_KEY"];
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalAiTokenLedger.reset();
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) {
      delete process.env["GROQ_API_KEY"];
    } else {
      process.env["GROQ_API_KEY"] = originalKey;
    }
    vi.restoreAllMocks();
  });

  it("tamponne les résultats d'outils et publie la réponse complète uniquement à la fin sous 6000 tokens", async () => {
    process.env["GROQ_API_KEY"] = "test-groq-key";
    globalAiTokenLedger.reset();

    let groqTurn = 0;
    const groqPayloads: Array<{
      max_tokens: number;
      messages: Array<{ role: string; content: string | null }>;
      tools?: unknown[];
    }> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("/openai/v1/models")) {
        return new Response(JSON.stringify({ data: [{ id: "llama-3.3-70b-versatile" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.includes("/openai/v1/chat/completions")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          max_tokens: number;
          messages: Array<{ role: string; content: string | null }>;
          tools?: unknown[];
        };
        groqPayloads.push(body);
        groqTurn += 1;

        if (groqTurn === 1) {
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

    await runAgent(
      req,
      [{ role: "user", content: "Ouvre le jukebox et la roue" }],
      (ev) => events.push(ev),
      { toolCooldownMs: 25 },
    );

    // 1. Les étapes de raisonnement/outils sont émises pour ChatReasoning,
    // tandis que la réponse finale et les cartes restent tamponnées jusqu'à la fin
    const eventTypes = events.map((e) => e.type);
    const stepEvents = events.filter((e) => e.type === "step");
    expect(stepEvents.length).toBeGreaterThanOrEqual(4);
    expect(
      stepEvents.some((e) => (e["step"] as { status?: string } | undefined)?.status === "waiting"),
    ).toBe(true);

    const lastStepIndex = eventTypes.lastIndexOf("step");
    const actionsIndex = eventTypes.indexOf("actions");
    const textIndex = eventTypes.indexOf("text");
    const doneIndex = eventTypes.indexOf("done");

    expect(actionsIndex).toBeGreaterThan(lastStepIndex);
    expect(textIndex).toBeGreaterThan(actionsIndex);
    expect(doneIndex).toBe(eventTypes.length - 1);

    // 2. Chaque appel Groq respecte strictement <= 6000 tokens (entrée + max_tokens)
    expect(groqPayloads).toHaveLength(2);
    for (const payload of groqPayloads) {
      const estInput = estimateMessagesTokens(
        payload.messages as Parameters<typeof estimateMessagesTokens>[0],
        payload.tools,
      );
      expect(estInput + payload.max_tokens).toBeLessThanOrEqual(6_000);
      expect(payload.max_tokens).toBeGreaterThanOrEqual(64);
    }

    // 3. Le registre TPM cumule correctement les tokens réels (1460 + 1790)
    expect(globalAiTokenLedger.usedTokens()).toBe(3_250);
  });
});
