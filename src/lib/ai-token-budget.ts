/**
 * Nocturia IA — Gardien global du budget de tokens (6 000 tokens / minute)
 * et compacteur automatique de contexte.
 *
 * Ce module protège toutes les fonctions IA du site (assistant conversationnel,
 * analyse de fiches, recommandations et compagnon proactif) afin de rester
 * strictement sous le plafond de 6 000 tokens par requête et par minute.
 */
import { abortableSleep } from "./ai-tools-engine";
import type { ProviderMessage } from "./ai.providers";

/** Plafond strict imposé par le fournisseur (tokens par requête et par minute). */
export const AI_MAX_TOKENS_LIMIT = 6_000;

/**
 * Marge de sécurité par requête pour absorber les écarts de tokenisation
 * (accents français, ponctuation JSON, en-têtes internes du fournisseur).
 */
export const AI_SAFE_REQUEST_BUDGET = 5_700;

/** Fenêtre glissante d'une minute (en ms) pour le quota TPM. */
export const AI_TPM_WINDOW_MS = 60_000;

const CHARS_PER_TOKEN_CONSERVATIVE = 3.1;
const MESSAGE_OVERHEAD_TOKENS = 8;
const TOOL_CALL_OVERHEAD_TOKENS = 14;
const TOOLS_SCHEMA_OVERHEAD_TOKENS = 24;

export interface TokenUsageRecord {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

/**
 * Estimation prudente (légèrement majorée) du nombre de tokens d'un texte.
 */
export function estimateTextTokens(text: string | null | undefined): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN_CONSERVATIVE);
}

/**
 * Estime la taille totale en tokens d'une liste de messages et des schémas d'outils.
 */
export function estimateMessagesTokens(
  messages: readonly ProviderMessage[],
  tools?: unknown,
): number {
  let total = 12; // cadrage global de la conversation
  for (const message of messages) {
    total += MESSAGE_OVERHEAD_TOKENS;
    total += estimateTextTokens(message.content);
    if (message.tool_call_id) {
      total += estimateTextTokens(message.tool_call_id) + 2;
    }
    if (Array.isArray(message.tool_calls)) {
      for (const call of message.tool_calls) {
        total += TOOL_CALL_OVERHEAD_TOKENS;
        total += estimateTextTokens(call.function?.name);
        total += estimateTextTokens(call.function?.arguments);
      }
    }
  }
  if (tools) {
    try {
      const serialized = JSON.stringify(tools);
      total += estimateTextTokens(serialized) + TOOLS_SCHEMA_OVERHEAD_TOKENS;
    } catch {
      total += 800;
    }
  }
  return total;
}

function truncateText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1).trimEnd()}…` : clean;
}

function compactAnimeSummary(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (raw["id"] != null) out["id"] = raw["id"];
  if (raw["title"] != null) out["title"] = raw["title"];
  if (raw["score"] != null) out["score"] = raw["score"];
  if (raw["season"] != null) out["season"] = raw["season"];
  if (raw["year"] != null) out["year"] = raw["year"];
  if (raw["startDate"] != null) out["startDate"] = raw["startDate"];
  if (raw["endDate"] != null) out["endDate"] = raw["endDate"];
  if (raw["nextEpisode"] != null) out["nextEpisode"] = raw["nextEpisode"];
  if (raw["episodes"] != null) out["episodes"] = raw["episodes"];
  if (raw["format"] != null) out["format"] = raw["format"];
  if (raw["status"] != null) out["status"] = raw["status"];
  if (raw["studio"] != null) out["studio"] = raw["studio"];
  if (Array.isArray(raw["genres"]) && raw["genres"].length > 0) {
    out["genres"] = raw["genres"].slice(0, 6);
  }
  const desc = truncateText(raw["description"], 600);
  if (desc) out["description"] = desc;
  return out;
}

function compactUnknownValue(value: unknown, toolName: string): unknown {
  if (value == null) return value;

  if (Array.isArray(value)) {
    if (toolName === "search_catalogue" || toolName === "trending") {
      return value
        .slice(0, 8)
        .map((item) =>
          item && typeof item === "object"
            ? compactAnimeSummary(item as Record<string, unknown>)
            : item,
        );
    }
    if (toolName === "web_search") {
      return value.slice(0, 8).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          title: truncateText(r["title"], 140),
          source: r["source"],
          url: r["url"],
          snippet: truncateText(r["snippet"], 420),
        };
      });
    }
    if (toolName === "search_anime_themes") {
      return value.slice(0, 5).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          id: r["id"],
          title: truncateText(r["title"], 80),
          artist: truncateText(r["artist"], 60),
          releaseYear: r["releaseYear"],
          hasPreview: Boolean(r["previewUrl"]),
        };
      });
    }
    if (toolName === "search_characters") {
      return value.slice(0, 5).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        const anime = r["anime"] as Record<string, unknown> | undefined;
        return {
          id: r["id"],
          name: r["name"],
          birthday: r["birthday"],
          favourites: r["favourites"],
          anime: anime ? { id: anime["id"], title: anime["title"] } : null,
          bio: truncateText(r["bio"], 110),
        };
      });
    }
    if (toolName === "search_studios") {
      return value.slice(0, 4).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        const topAnime = Array.isArray(r["topAnime"])
          ? (r["topAnime"] as Record<string, unknown>[])
              .slice(0, 4)
              .map((a) => ({ id: a["id"], title: a["title"], score: a["score"], year: a["year"] }))
          : [];
        return {
          id: r["id"],
          name: r["name"],
          favourites: r["favourites"],
          topAnime,
        };
      });
    }
    if (toolName === "latest_anime_news") {
      return value.slice(0, 6).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          source: r["source"],
          title: truncateText(r["title"], 100),
          excerpt: truncateText(r["excerpt"], 140),
          link: r["link"],
        };
      });
    }
    if (toolName === "search_github_repos") {
      return value.slice(0, 5).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          name: r["name"],
          stars: r["stars"],
          language: r["language"],
          description: truncateText(r["description"], 120),
          url: r["url"],
        };
      });
    }
    if (toolName === "get_tech_world_news") {
      return value.slice(0, 6).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          title: truncateText(r["title"], 100),
          source: r["source"],
          summary: truncateText(r["summary"], 120),
          publishedAt: r["publishedAt"],
          url: r["url"],
        };
      });
    }
    if (toolName === "search_books") {
      return value.slice(0, 5).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          title: truncateText(r["title"], 90),
          authors: r["authors"],
          year: r["year"],
          pages: r["pages"],
          url: r["url"],
        };
      });
    }
    if (toolName === "search_recipes") {
      return value.slice(0, 2).map((item) => {
        if (!item || typeof item !== "object") return item;
        const r = item as Record<string, unknown>;
        return {
          title: r["title"],
          category: r["category"],
          cuisine: r["cuisine"],
          ingredients: Array.isArray(r["ingredients"]) ? r["ingredients"].slice(0, 10) : [],
          instructions: truncateText(r["instructions"], 260),
          url: r["url"],
        };
      });
    }
    return value.slice(0, 6);
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;

    if (toolName === "fetch_webpage") {
      return {
        url: obj["url"],
        title: truncateText(obj["title"], 160),
        excerpt: truncateText(obj["excerpt"], 3_200),
      };
    }

    if (toolName === "search_wikipedia") {
      const articles = Array.isArray(obj["articles"])
        ? (obj["articles"] as Record<string, unknown>[]).slice(0, 3).map((a) => ({
            title: a["title"],
            description: truncateText(a["description"], 140),
            extract: truncateText(a["extract"], 1_200),
            url: a["url"],
          }))
        : [];
      return { found: obj["found"], articles };
    }

    if (toolName === "get_weather") {
      return {
        location: obj["location"],
        current: obj["current"],
        forecast: Array.isArray(obj["forecast"]) ? obj["forecast"].slice(0, 5) : [],
      };
    }

    if (toolName === "anime_details") {
      return {
        anime:
          obj["anime"] && typeof obj["anime"] === "object"
            ? compactAnimeSummary(obj["anime"] as Record<string, unknown>)
            : null,
        characters: Array.isArray(obj["characters"]) ? obj["characters"].slice(0, 6) : [],
        relations: Array.isArray(obj["relations"]) ? obj["relations"].slice(0, 6) : [],
        recommendations: Array.isArray(obj["recommendations"])
          ? (obj["recommendations"] as Record<string, unknown>[])
              .slice(0, 4)
              .map(compactAnimeSummary)
          : [],
      };
    }

    if (toolName === "my_account") {
      return {
        authenticated: obj["authenticated"],
        activeProfile: obj["activeProfile"],
        stats: obj["stats"],
        recentHistory: Array.isArray(obj["recentHistory"])
          ? (obj["recentHistory"] as Record<string, unknown>[]).slice(0, 8).map((h) => ({
              id: h["anilistId"],
              title: h["title"],
              ep: h["episode"],
            }))
          : [],
        favorites: Array.isArray(obj["favorites"])
          ? (obj["favorites"] as Record<string, unknown>[]).slice(0, 10)
          : [],
        list: Array.isArray(obj["list"])
          ? (obj["list"] as Record<string, unknown>[]).slice(0, 16).map((w) => ({
              id: w["anilistId"],
              title: w["title"],
              status: w["status"],
              score: w["score"],
              fav: w["favorite"],
            }))
          : [],
        notes: Array.isArray(obj["notes"])
          ? (obj["notes"] as Record<string, unknown>[]).slice(0, 6).map((n) => ({
              id: n["animeId"],
              title: n["title"],
              rating: n["rating"],
              note: truncateText(n["note"], 80),
            }))
          : [],
      };
    }

    if (toolName === "compare_animes") {
      return {
        comparison: obj["comparison"],
        animes: Array.isArray(obj["animes"])
          ? (obj["animes"] as Record<string, unknown>[]).map(compactAnimeSummary)
          : [],
      };
    }

    if (toolName === "plan_marathon") {
      const rest = { ...obj };
      if (rest["anime"] && typeof rest["anime"] === "object") {
        rest["anime"] = compactAnimeSummary(rest["anime"] as Record<string, unknown>);
      }
      return rest;
    }

    if (toolName === "spin_anime_roulette") {
      const rest = { ...obj };
      if (rest["picked"] && typeof rest["picked"] === "object") {
        rest["picked"] = compactAnimeSummary(rest["picked"] as Record<string, unknown>);
      }
      return rest;
    }

    if (toolName === "anime_cross_intel") {
      const wiki = obj["wikipedia"] as Record<string, unknown> | undefined;
      const kitsu = obj["kitsu"] as Record<string, unknown> | undefined;
      const mappings = obj["mappings"] as Record<string, unknown> | undefined;
      return {
        kitsu: kitsu
          ? {
              title: kitsu["canonicalTitle"],
              ageRating: kitsu["ageRating"],
              rank: kitsu["ratingRank"],
              url: kitsu["url"],
            }
          : null,
        wikipedia: wiki
          ? {
              title: wiki["title"],
              url: wiki["url"],
              extract: truncateText(wiki["extract"], 260),
            }
          : null,
        episodesCount: Array.isArray(mappings?.["episodes"])
          ? (mappings["episodes"] as unknown[]).length
          : undefined,
      };
    }

    if (toolName === "identify_anime_scene") {
      const matches = Array.isArray(obj["matches"])
        ? (obj["matches"] as Record<string, unknown>[]).slice(0, 3).map((m) => ({
            anilistId: m["anilistId"],
            title: m["title"],
            episode: m["episode"],
            from: m["from"],
            similarity: m["similarity"],
          }))
        : [];
      return { matches };
    }
  }

  return value;
}

/**
 * Réduit la réponse d'un outil en JSON valide et compact pour le modèle IA
 * tout en préservant les identifiants, scores et titres exacts.
 */
export function compactToolResultForModel(
  toolName: string,
  result: unknown,
  maxChars = 8_000,
): string {
  const compacted = compactUnknownValue(result, toolName);
  let serialized = "";
  try {
    serialized = JSON.stringify(compacted);
  } catch {
    serialized = JSON.stringify({ summary: "Résultat disponible" });
  }

  if (serialized.length <= maxChars) return serialized;

  // Si c'est encore un tableau trop long, on réduit progressivement le nombre d'éléments.
  if (Array.isArray(compacted)) {
    for (let len = compacted.length - 1; len >= 1; len -= 1) {
      const candidate = JSON.stringify(compacted.slice(0, len));
      if (candidate.length <= maxChars) return candidate;
    }
  }

  return JSON.stringify({
    compact: true,
    preview: serialized.slice(0, Math.max(80, maxChars - 40)),
  });
}

export interface CompactBudgetInput {
  messages: ProviderMessage[];
  tools?: unknown;
  desiredMaxTokens: number;
  maxTotalTokens?: number;
  minCompletionTokens?: number;
  unlimited?: boolean;
}

export interface CompactBudgetOutput {
  messages: ProviderMessage[];
  maxTokens: number;
  estimatedInputTokens: number;
  estimatedTotalTokens: number;
  trimmed: boolean;
}

/**
 * Réduit l'historique si un plafond strict est imposé (ex. Groq 6 000 TPM).
 * Quand `unlimited` vaut true ou `maxTotalTokens` n'est pas fini, conserve
 * tout le contexte sans restriction.
 */
export function compactMessagesToBudget(input: CompactBudgetInput): CompactBudgetOutput {
  if (input.unlimited || input.maxTotalTokens === Infinity) {
    const working: ProviderMessage[] = input.messages.map((m) => ({ ...m }));
    const estimatedInput = estimateMessagesTokens(working, input.tools);
    return {
      messages: working,
      maxTokens: Math.max(0, Math.floor(input.desiredMaxTokens)),
      estimatedInputTokens: estimatedInput,
      estimatedTotalTokens: estimatedInput + Math.max(0, Math.floor(input.desiredMaxTokens)),
      trimmed: false,
    };
  }

  const ceiling = Math.min(
    AI_MAX_TOKENS_LIMIT,
    Math.max(256, Math.floor(input.maxTotalTokens ?? AI_SAFE_REQUEST_BUDGET)),
  );
  const minCompletion = Math.min(
    Math.max(120, input.minCompletionTokens ?? 220),
    Math.floor(ceiling * 0.35),
  );
  const desiredMax = Math.max(minCompletion, Math.min(input.desiredMaxTokens, AI_MAX_TOKENS_LIMIT));

  const working: ProviderMessage[] = input.messages.map((m) => ({ ...m }));
  let trimmed = false;

  const currentMaxInputForDesired = () => Math.max(256, ceiling - desiredMax);

  // Trouve l'index du dernier message utilisateur pour préserver le tour courant.
  const findLastUserIndex = (list: ProviderMessage[]) => {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i]?.role === "user") return i;
    }
    return list.length - 1;
  };

  // 1. Supprimer les anciens échanges (après le message système) tant qu'on dépasse le budget.
  while (estimateMessagesTokens(working, input.tools) > currentMaxInputForDesired()) {
    const lastUserIdx = findLastUserIndex(working);
    const firstHistoryIdx = working[0]?.role === "system" ? 1 : 0;
    if (lastUserIdx > firstHistoryIdx) {
      // Si l'élément à retirer est un assistant avec tool_calls, retirer aussi ses réponses tool liées.
      const candidate = working[firstHistoryIdx];
      if (candidate?.role === "assistant" && candidate.tool_calls?.length) {
        let removeCount = 1;
        while (
          firstHistoryIdx + removeCount < lastUserIdx &&
          working[firstHistoryIdx + removeCount]?.role === "tool"
        ) {
          removeCount += 1;
        }
        working.splice(firstHistoryIdx, removeCount);
      } else {
        working.splice(firstHistoryIdx, 1);
      }
      trimmed = true;
      continue;
    }
    break;
  }

  // 2. Si le tour courant reste trop lourd, compacter d'abord les sorties d'outils anciennes.
  if (estimateMessagesTokens(working, input.tools) > currentMaxInputForDesired()) {
    const toolIndices = working
      .map((m, idx) => (m.role === "tool" ? idx : -1))
      .filter((idx) => idx >= 0);

    for (const idx of toolIndices) {
      if (estimateMessagesTokens(working, input.tools) <= currentMaxInputForDesired()) break;
      const current = working[idx];
      if (current?.content && current.content.length > 420) {
        working[idx] = {
          ...current,
          content: JSON.stringify({
            compact: true,
            excerpt: current.content.slice(0, 320),
          }),
        };
        trimmed = true;
      }
    }
  }

  // 3. Si le prompt système est très long, le raccourcir proprement en dernier recours.
  if (
    estimateMessagesTokens(working, input.tools) > currentMaxInputForDesired() &&
    working[0]?.role === "system" &&
    working[0].content &&
    working[0].content.length > 1_600
  ) {
    working[0] = {
      ...working[0],
      content: `${working[0].content.slice(0, 1_550)}\n[Contexte abrégé]`,
    };
    trimmed = true;
  }

  // 4. Si un message utilisateur unique dépasse encore le budget, le tronquer proprement.
  if (estimateMessagesTokens(working, input.tools) > currentMaxInputForDesired()) {
    const lastUserIdx = findLastUserIndex(working);
    const lastUser = working[lastUserIdx];
    if (lastUser?.content && lastUser.content.length > 800) {
      working[lastUserIdx] = {
        ...lastUser,
        content: `${lastUser.content.slice(0, 750)}…`,
      };
      trimmed = true;
    }
  }

  // 5. Calcul final de `maxTokens` garanti pour rester <= ceiling (et <= AI_MAX_TOKENS_LIMIT).
  let estimatedInput = estimateMessagesTokens(working, input.tools);

  // Repli ultime si même avec 1 message + outils on frôle le plafond :
  // libérer de la place dans les messages système/outil pour garder `minCompletion` disponible.
  if (estimatedInput + minCompletion > ceiling) {
    const systemMsg = working[0]?.role === "system" ? working[0] : null;
    if (systemMsg?.content && systemMsg.content.length > 700) {
      working[0] = { ...systemMsg, content: systemMsg.content.slice(0, 680) };
      trimmed = true;
      estimatedInput = estimateMessagesTokens(working, input.tools);
    }
  }

  const remainingForOutput = Math.max(64, ceiling - estimatedInput);
  const maxTokens = Math.min(desiredMax, remainingForOutput, AI_MAX_TOKENS_LIMIT - estimatedInput);
  const safeMaxTokens = Math.max(64, maxTokens);

  return {
    messages: working,
    maxTokens: safeMaxTokens,
    estimatedInputTokens: estimatedInput,
    estimatedTotalTokens: estimatedInput + safeMaxTokens,
    trimmed,
  };
}

export interface TokenLedgerEntry {
  at: number;
  tokens: number;
  pending: boolean;
}

export interface TokenBudgetReservation {
  /** Remplace l'estimation initiale par le décompte réel retourné par Groq. */
  finalize: (actualTotalTokens?: number | null) => void;
  /** Libère la réservation si l'appel n'a pas pu partir. */
  release: () => void;
}

export interface TokenBudgetLedgerOptions {
  limitPerMinute?: number;
  windowMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface TokenBudgetLedger {
  readonly limitPerMinute: number;
  readonly windowMs: number;
  usedTokens: () => number;
  availableTokens: () => number;
  canFitNow: (estimatedTokens: number) => boolean;
  msUntilAvailable: (estimatedTokens: number) => number;
  reserve: (estimatedTokens: number) => TokenBudgetReservation;
  waitAndReserve: (
    estimatedTokens: number,
    options?: {
      maxWaitMs?: number;
      signal?: AbortSignal;
      onWait?: (waitMs: number) => void;
    },
  ) => Promise<TokenBudgetReservation | null>;
  reset: () => void;
}

/**
 * Registre glissant sur 60 secondes partagé par toutes les fonctions IA
 * pour respecter le plafond de 6 000 tokens par minute.
 */
export function createTokenBudgetLedger(options: TokenBudgetLedgerOptions = {}): TokenBudgetLedger {
  const limitPerMinute = Math.max(500, Math.floor(options.limitPerMinute ?? AI_MAX_TOKENS_LIMIT));
  const windowMs = Math.max(1_000, Math.floor(options.windowMs ?? AI_TPM_WINDOW_MS));
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? abortableSleep;

  const entries: TokenLedgerEntry[] = [];

  const prune = (ts = now()) => {
    while (entries.length > 0) {
      const head = entries[0];
      if (!head) break;
      // On garde une réservation en cours au maximum 2 minutes pour éviter toute fuite.
      const expiry = head.pending ? Math.max(windowMs, 120_000) : windowMs;
      if (ts - head.at >= expiry) {
        entries.shift();
      } else {
        break;
      }
    }
  };

  const usedTokens = () => {
    prune();
    return entries.reduce((sum, entry) => sum + entry.tokens, 0);
  };

  const availableTokens = () => Math.max(0, limitPerMinute - usedTokens());

  const msUntilAvailable = (estimatedTokens: number): number => {
    const needed = Math.max(1, Math.min(limitPerMinute, Math.ceil(estimatedTokens)));
    const ts = now();
    prune(ts);

    const currentUsed = entries.reduce((sum, entry) => sum + entry.tokens, 0);
    if (currentUsed + needed <= limitPerMinute) return 0;

    let excess = currentUsed + needed - limitPerMinute;
    for (const entry of entries) {
      excess -= entry.tokens;
      if (excess <= 0) {
        return Math.max(100, entry.at + windowMs - ts + 50);
      }
    }
    return windowMs;
  };

  const reserve = (estimatedTokens: number): TokenBudgetReservation => {
    const ts = now();
    prune(ts);
    const entry: TokenLedgerEntry = {
      at: ts,
      tokens: Math.max(1, Math.min(limitPerMinute, Math.ceil(estimatedTokens))),
      pending: true,
    };
    entries.push(entry);

    let settled = false;
    return {
      finalize(actualTotalTokens?: number | null) {
        if (settled) return;
        settled = true;
        entry.pending = false;
        entry.at = now();
        if (
          typeof actualTotalTokens === "number" &&
          Number.isFinite(actualTotalTokens) &&
          actualTotalTokens > 0
        ) {
          entry.tokens = Math.min(limitPerMinute * 2, Math.ceil(actualTotalTokens));
        }
      },
      release() {
        if (settled) return;
        settled = true;
        const idx = entries.indexOf(entry);
        if (idx >= 0) entries.splice(idx, 1);
      },
    };
  };

  return {
    limitPerMinute,
    windowMs,
    usedTokens,
    availableTokens,
    canFitNow(estimatedTokens: number) {
      return usedTokens() + Math.max(1, Math.ceil(estimatedTokens)) <= limitPerMinute;
    },
    msUntilAvailable,
    reserve,
    async waitAndReserve(estimatedTokens, waitOptions = {}) {
      if (waitOptions.signal?.aborted) {
        throw new DOMException("Requête interrompue", "AbortError");
      }
      const targetTokens = Math.max(1, Math.min(limitPerMinute, Math.ceil(estimatedTokens)));
      const maxWaitMs = waitOptions.maxWaitMs ?? windowMs + 2_000;
      const startedAt = now();

      while (true) {
        const waitMs = msUntilAvailable(targetTokens);
        if (waitMs <= 0) {
          return reserve(targetTokens);
        }
        const elapsed = now() - startedAt;
        if (maxWaitMs <= 0 || elapsed + waitMs > maxWaitMs) {
          return null;
        }
        waitOptions.onWait?.(waitMs);
        await sleep(waitMs, waitOptions.signal);
      }
    },
    reset() {
      entries.length = 0;
    },
  };
}

/** Instance partagée côté serveur entre le chat et les appels IA annexes. */
export const globalAiTokenLedger = createTokenBudgetLedger({
  limitPerMinute: AI_MAX_TOKENS_LIMIT,
  windowMs: AI_TPM_WINDOW_MS,
});
