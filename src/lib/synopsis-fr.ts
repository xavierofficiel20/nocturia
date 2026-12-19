/**
 * Pure French synopsis normalization, language detection, and translation response parsing helpers.
 * Kept strictly side-effect-free for deterministic unit testing.
 */

const SOURCE_NOTE_RE =
  /(?:\s*\((?:Source|Note)\s*:[^)]*\)|\s*\[Written by [^\]]+\]|\s*\(Translated from [^)]*\))\s*$/gi;

const FRENCH_MARKERS_RE =
  /\b(?:le|la|les|des|une|un|dans|avec|pour|qui|que|mais|est|sont|cette|cet|son|ses|leur|leurs|aux|sur|par|plus|tout|tous|sans|vers|depuis|entre|après|avant|cependant|pourtant|pendant|monde|histoire|jeune|vie)\b/gi;

const ENGLISH_MARKERS_RE =
  /\b(?:the|and|with|from|that|this|into|their|have|has|been|were|was|are|for|who|which|when|where|after|before|while|about|through|world|story|life|young|human|humans|king|court)\b/gi;

const FRENCH_ACCENTS_RE = /[àâäçéèêëîïôöùûüœæ]/gi;

/**
 * Removes trailing AniList/MAL attribution boilerplate like `(Source: Crunchyroll)` or `[Written by MAL Rewrite]`.
 */
export function stripSynopsisSourceNote(raw: string | null | undefined): string {
  if (!raw) return "";
  let text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .trim();
  // Strip repeated trailing source notes
  let prev = "";
  while (text !== prev) {
    prev = text;
    text = text.replace(SOURCE_NOTE_RE, "").trim();
  }
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Lightweight heuristic to avoid re-translating a synopsis that is already written in French.
 */
export function isLikelyFrenchText(raw: string | null | undefined): boolean {
  const text = stripSynopsisSourceNote(raw);
  if (text.length < 24) return false;

  const frWords = (text.match(FRENCH_MARKERS_RE) ?? []).length;
  const enWords = (text.match(ENGLISH_MARKERS_RE) ?? []).length;
  const accents = (text.match(FRENCH_ACCENTS_RE) ?? []).length;

  // Strong French signal: accented chars + more French than English stopwords
  if (accents >= 2 && frWords >= enWords) return true;
  if (frWords >= 4 && frWords > enWords * 1.5) return true;
  return false;
}

/**
 * Cleans and trims a synopsis to a sensible length at a sentence boundary before neural translation.
 */
export function prepareSynopsisForTranslation(
  raw: string | null | undefined,
  maxChars = 900,
): string {
  const cleaned = stripSynopsisSourceNote(raw).replace(/\s*\n+\s*/g, " ");
  if (cleaned.length <= maxChars) return cleaned;

  const slice = cleaned.slice(0, maxChars);
  const lastSentenceEnd = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? "),
  );
  if (lastSentenceEnd >= Math.floor(maxChars * 0.45)) {
    return slice.slice(0, lastSentenceEnd + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
}

/**
 * Normalizes spacing and typography on translated French synopses.
 */
export function cleanFrenchSynopsis(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = stripSynopsisSourceNote(raw)
    .replace(/\s*\n+\s*/g, " ")
    .replace(/\s+([.,])/g, "$1")
    .replace(/\s+([;:!?])/g, "\u00a0$1")
    .replace(/['`]/g, "’")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length >= 12 ? cleaned : null;
}

/**
 * Parses Wikimedia MinT (`POST https://translate.wmcloud.org/api/translate`) JSON payloads.
 */
export function parseWikimediaMintResponse(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as { translation?: unknown };
  return typeof record.translation === "string" ? cleanFrenchSynopsis(record.translation) : null;
}

/**
 * Parses Google Translate GTX (`translate_a/single?client=gtx&dt=t`) JSON payloads.
 */
export function parseGoogleGtxResponse(payload: unknown): string | null {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) return null;
  const parts: string[] = [];
  for (const segment of payload[0]) {
    if (Array.isArray(segment) && typeof segment[0] === "string") {
      parts.push(segment[0]);
    }
  }
  return cleanFrenchSynopsis(parts.join(""));
}

/**
 * Picks the highest-quality French synopsis from official TMDB `fr-FR`, neural translation, or already-French source.
 */
export function pickPreferredFrenchSynopsis(candidates: {
  tmdbOverviewFr?: string | null | undefined;
  translatedFr?: string | null | undefined;
  original?: string | null | undefined;
}): string | null {
  const official = cleanFrenchSynopsis(candidates.tmdbOverviewFr);
  if (official && isLikelyFrenchText(official)) {
    return official;
  }

  const translated = cleanFrenchSynopsis(candidates.translatedFr);
  if (translated) {
    return translated;
  }

  const original = cleanFrenchSynopsis(candidates.original);
  if (original && isLikelyFrenchText(original)) {
    return original;
  }

  return null;
}
