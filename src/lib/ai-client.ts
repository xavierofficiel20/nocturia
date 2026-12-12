/**
 * Nocturia — appels client vers les routes IA d'analyse.
 * Les clés restent côté serveur : ici on ne parle qu'à /api/ai/*.
 */
import type {
  AnimeInsight,
  AnimeInsightInput,
  ClientUserContext,
  ProactiveAiMessage,
  RecommendationResult,
  TasteItem,
} from "./ai.insight.types";

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const payload = (await response.json().catch(() => null)) as
    (T & { ok?: boolean; error?: string }) | null;
  if (!response.ok || !payload || payload.ok === false) {
    throw new Error(payload?.error ?? `Requête impossible (${response.status})`);
  }
  return payload;
}

export async function fetchAnimeInsight(
  input: AnimeInsightInput,
  options: { force?: boolean } = {},
): Promise<AnimeInsight> {
  const data = await postJson<{ insight: AnimeInsight }>("/api/ai/insight", {
    anime: input,
    force: options.force === true,
  });
  return data.insight;
}

export async function fetchRecommendations(
  items: TasteItem[],
  options: { force?: boolean } = {},
): Promise<RecommendationResult> {
  return postJson<RecommendationResult>("/api/ai/recommendations", {
    items,
    force: options.force === true,
  });
}

export async function fetchProactiveMessage(input: {
  clientContext: ClientUserContext;
  force?: boolean;
  excludeAnimeIds?: number[];
}): Promise<ProactiveAiMessage> {
  const data = await postJson<{ proactive: ProactiveAiMessage }>("/api/ai/proactive", {
    clientContext: input.clientContext,
    force: input.force === true,
    excludeAnimeIds: input.excludeAnimeIds ?? [],
  });
  return data.proactive;
}
