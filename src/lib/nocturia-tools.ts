import type { WatchListEntry, WatchStatus } from "@/lib/profiles";

export interface AiringCalendarItem {
  id: number;
  title: string;
  episode: number;
  airingAtMs: number;
  durationMinutes?: number | undefined;
  url?: string | undefined;
}

export interface ImportedAnimeEntry {
  title: string;
  status: WatchStatus;
  episode: number;
  totalEpisodes: number;
  score: number | null;
  malId: number | null;
  anilistId: number | null;
}

export type TierKey = "S" | "A" | "B" | "C" | "D";

export interface TierItem {
  id: number;
  title: string;
  coverImage: string;
  score?: number | null;
}

export interface TierRow {
  key: TierKey;
  label: string;
  color: string;
  items: TierItem[];
}

export interface WatchPlanResult {
  remainingEpisodes: number;
  totalMinutes: number;
  totalHours: number;
  daysNeeded: number;
  finishDateIso: string;
  dailyMinutes: number;
  paceLabel: string;
}

export interface WrappedStats {
  totalAnime: number;
  completedAnime: number;
  watchingAnime: number;
  plannedAnime: number;
  favoriteAnime: number;
  totalEpisodes: number;
  totalHours: number;
  totalDays: number;
  completionRate: number;
  averageRating: number | null;
  personalityTitle: string;
  personalitySubtitle: string;
  topTitles: string[];
}

export interface DailyChallengeResult {
  dateKey: string;
  answers: boolean[];
  score: number;
  maxScore: number;
}

const PRIVATE_IPV4_PATTERNS = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./,
  /^224\./,
  /^240\./,
  /^255\./,
];

/**
 * Validates that a user-supplied URL is a safe public http(s) URL
 * (blocks localhost, private networks, metadata IPs, credentials, and unsafe schemes).
 */
export function validatePublicImageUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: "URL d'image invalide ou trop longue." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Format d'URL invalide." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Seules les URL http:// et https:// sont autorisées." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Les identifiants dans l'URL ne sont pas autorisés." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".")
  ) {
    return { ok: false, error: "Adresse réseau locale ou privée refusée." };
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    if (PRIVATE_IPV4_PATTERNS.some((re) => re.test(host))) {
      return { ok: false, error: "Adresse IP privée ou réservée refusée." };
    }
  }

  if (host.includes(":")) {
    if (
      host === "::1" ||
      host === "::" ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80") ||
      host.startsWith("::ffff:")
    ) {
      return { ok: false, error: "Adresse IPv6 locale ou privée refusée." };
    }
  }

  return { ok: true, url: parsed.toString() };
}

/**
 * Verifies image file magic bytes (JPEG, PNG, GIF, WebP).
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Strips HTML tags & decodes common XML/HTML entities into plain text safely.
 */
export function stripHtmlToPlainText(raw: string): string {
  const withoutCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const withoutTags = withoutCdata.replace(/<[^>]+>/g, " ");
  const decoded = withoutTags
    .replace(/&amp;|&#0*38;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;|&#0*34;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&#8217;|&#x2019;/gi, "’")
    .replace(/&#8211;|&#x2013;/gi, "–")
    .replace(/&#8212;|&#x2014;/gi, "—")
    .replace(/&#8230;|&#x2026;/gi, "…")
    .replace(/&nbsp;/g, " ");
  return decoded.replace(/\s+/g, " ").trim();
}

function formatIcsDateUtc(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * Generates an RFC 5545 `.ics` calendar file for upcoming anime episode releases.
 */
export function generateAiringIcs(
  items: readonly AiringCalendarItem[],
  calendarName = "Nocturia — Sorties Animés",
  nowMs = Date.now(),
): string {
  const stamp = formatIcsDateUtc(nowMs);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nocturia//Calendrier Anime//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const item of items) {
    if (!Number.isFinite(item.airingAtMs) || item.airingAtMs <= 0) continue;
    const durationMin = Math.max(5, Math.min(240, item.durationMinutes ?? 24));
    const start = formatIcsDateUtc(item.airingAtMs);
    const end = formatIcsDateUtc(item.airingAtMs + durationMin * 60_000);
    const summary = `${item.title} — Épisode ${item.episode}`;
    const desc = item.url
      ? `Sortie de l'épisode ${item.episode} de ${item.title}. Regarder sur Nocturia : ${item.url}`
      : `Sortie de l'épisode ${item.episode} de ${item.title} sur Nocturia.`;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:nocturia-${item.id}-ep-${item.episode}@nocturia.app`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${start}`);
    lines.push(`DTEND:${end}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (item.url && /^https?:\/\//i.test(item.url)) {
      lines.push(`URL:${item.url}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

function mapExternalStatus(raw: string): WatchStatus {
  const s = raw.trim().toLowerCase();
  if (s === "completed" || s === "terminés" || s === "termine") return "Terminés";
  if (s === "watching" || s === "current" || s === "en cours" || s === "repeating")
    return "En cours";
  if (s === "favorite" || s === "favoris") return "Favoris";
  return "À voir";
}

function extractXmlTag(block: string, tag: string): string {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  if (!match?.[1]) return "";
  return stripHtmlToPlainText(match[1]);
}

/**
 * Safely parses a MyAnimeList XML export into normalized Nocturia entries (no HTML execution).
 */
export function parseMalXml(xmlText: string, maxEntries = 500): ImportedAnimeEntry[] {
  if (!xmlText || xmlText.length > 2_500_000) return [];
  const entries: ImportedAnimeEntry[] = [];
  const blockRe = /<anime>([\s\S]*?)<\/anime>/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRe.exec(xmlText)) !== null && entries.length < maxEntries) {
    const block = match[1] ?? "";
    const title = extractXmlTag(block, "series_title");
    if (!title) continue;
    const malIdRaw = Number(extractXmlTag(block, "series_animedb_id"));
    const watched = Number(extractXmlTag(block, "my_watched_episodes"));
    const total = Number(extractXmlTag(block, "series_episodes"));
    const scoreRaw = Number(extractXmlTag(block, "my_score"));
    const statusRaw = extractXmlTag(block, "my_status");

    entries.push({
      title,
      status: mapExternalStatus(statusRaw),
      episode: Number.isFinite(watched) && watched >= 0 ? Math.floor(watched) : 0,
      totalEpisodes: Number.isFinite(total) && total >= 0 ? Math.floor(total) : 0,
      score: Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.min(10, scoreRaw) : null,
      malId: Number.isFinite(malIdRaw) && malIdRaw > 0 ? Math.floor(malIdRaw) : null,
      anilistId: null,
    });
  }

  return entries;
}

/**
 * Parses either a Nocturia WatchList JSON export or an AniList MediaListCollection JSON export.
 */
export function parseAniListJson(jsonText: string, maxEntries = 500): ImportedAnimeEntry[] {
  if (!jsonText || jsonText.length > 2_500_000) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }

  const results: ImportedAnimeEntry[] = [];

  // Format 1: Nocturia exported array of WatchListEntry
  if (Array.isArray(parsed)) {
    for (const raw of parsed) {
      if (results.length >= maxEntries) break;
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const title = typeof item["title"] === "string" ? item["title"].trim() : "";
      if (!title) continue;
      const animeId = Number(item["animeId"] ?? item["id"] ?? 0);
      const episode = Number(item["episode"] ?? item["progress"] ?? 0);
      const total = Number(item["totalEpisodes"] ?? item["episodes"] ?? 0);
      const status =
        typeof item["status"] === "string" ? mapExternalStatus(item["status"]) : "À voir";
      results.push({
        title,
        status,
        episode: Number.isFinite(episode) && episode >= 0 ? Math.floor(episode) : 0,
        totalEpisodes: Number.isFinite(total) && total >= 0 ? Math.floor(total) : 0,
        score: null,
        malId: null,
        anilistId: Number.isFinite(animeId) && animeId > 0 ? Math.floor(animeId) : null,
      });
    }
    return results;
  }

  // Format 2: AniList MediaListCollection { data: { MediaListCollection: { lists: [...] } } } or { lists: [...] }
  if (parsed && typeof parsed === "object") {
    const root = parsed as Record<string, unknown>;
    const dataNode = (root["data"] as Record<string, unknown> | undefined) ?? root;
    const collection =
      (dataNode["MediaListCollection"] as Record<string, unknown> | undefined) ?? dataNode;
    const lists = Array.isArray(collection["lists"]) ? collection["lists"] : [];

    for (const list of lists) {
      if (!list || typeof list !== "object") continue;
      const entries = Array.isArray((list as Record<string, unknown>)["entries"])
        ? ((list as Record<string, unknown>)["entries"] as unknown[])
        : [];
      for (const entry of entries) {
        if (results.length >= maxEntries) break;
        if (!entry || typeof entry !== "object") continue;
        const row = entry as Record<string, unknown>;
        const media = (row["media"] as Record<string, unknown> | undefined) ?? {};
        const titleObj = (media["title"] as Record<string, unknown> | undefined) ?? {};
        const title = String(
          titleObj["english"] ??
            titleObj["romaji"] ??
            titleObj["userPreferred"] ??
            row["title"] ??
            "",
        ).trim();
        if (!title) continue;
        const anilistId = Number(media["id"] ?? row["mediaId"] ?? 0);
        const malId = Number(media["idMal"] ?? 0);
        const progress = Number(row["progress"] ?? 0);
        const episodes = Number(media["episodes"] ?? 0);
        const score = Number(row["score"] ?? 0);
        const status = mapExternalStatus(String(row["status"] ?? ""));

        results.push({
          title,
          status,
          episode: Number.isFinite(progress) && progress >= 0 ? Math.floor(progress) : 0,
          totalEpisodes: Number.isFinite(episodes) && episodes >= 0 ? Math.floor(episodes) : 0,
          score:
            Number.isFinite(score) && score > 0
              ? Math.min(10, score > 10 ? score / 10 : score)
              : null,
          malId: Number.isFinite(malId) && malId > 0 ? Math.floor(malId) : null,
          anilistId: Number.isFinite(anilistId) && anilistId > 0 ? Math.floor(anilistId) : null,
        });
      }
    }
  }

  return results;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Protect spreadsheets from formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportWatchListCsv(entries: readonly WatchListEntry[]): string {
  const header = [
    "ID AniList",
    "Titre",
    "Statut",
    "Épisode actuel",
    "Total épisodes",
    "Progression %",
  ];
  const rows = entries.map((e) => {
    const pct =
      e.totalEpisodes > 0 ? Math.min(100, Math.round((e.episode / e.totalEpisodes) * 100)) : 0;
    return [
      escapeCsvCell(e.animeId),
      escapeCsvCell(e.title),
      escapeCsvCell(e.status),
      escapeCsvCell(e.episode),
      escapeCsvCell(e.totalEpisodes || ""),
      escapeCsvCell(`${pct}%`),
    ].join(",");
  });
  return [header.join(","), ...rows].join("\r\n");
}

export function exportWatchListMarkdown(entries: readonly WatchListEntry[]): string {
  const totalEp = entries.reduce((sum, e) => sum + Math.max(0, e.episode), 0);
  const lines = [
    `# Ma Liste Nocturia (${entries.length} animés · ${totalEp} épisodes)`,
    "",
    "| Titre | Statut | Progression |",
    "| --- | --- | --- |",
    ...entries.map((e) => {
      const safeTitle = e.title.replace(/\|/g, "\\|");
      const progress = `${e.episode}/${e.totalEpisodes > 0 ? e.totalEpisodes : "?"}`;
      return `| ${safeTitle} | ${e.status} | ${progress} |`;
    }),
  ];
  return lines.join("\n");
}

/**
 * Pure Tier List data model & immutable operations.
 */
export function createDefaultTiers(): TierRow[] {
  return [
    { key: "S", label: "S · Chef-d'œuvre", color: "#a855f7", items: [] },
    { key: "A", label: "A · Excellent", color: "#3b82f6", items: [] },
    { key: "B", label: "B · Très bon", color: "#10b981", items: [] },
    { key: "C", label: "C · Sympa", color: "#f59e0b", items: [] },
    { key: "D", label: "D · À oublier", color: "#ef4444", items: [] },
  ];
}

export function addTierItem(
  rows: readonly TierRow[],
  targetKey: TierKey,
  item: TierItem,
): TierRow[] {
  // Remove duplicates across all tiers first
  const cleaned = rows.map((row) => ({
    ...row,
    items: row.items.filter((existing) => existing.id !== item.id),
  }));
  return cleaned.map((row) =>
    row.key === targetKey ? { ...row, items: [...row.items, item] } : row,
  );
}

export function moveTierItem(
  rows: readonly TierRow[],
  itemId: number,
  targetKey: TierKey,
): TierRow[] {
  let found: TierItem | null = null;
  for (const row of rows) {
    const match = row.items.find((item) => item.id === itemId);
    if (match) {
      found = match;
      break;
    }
  }
  if (!found) return [...rows];
  return addTierItem(rows, targetKey, found);
}

export function removeTierItem(rows: readonly TierRow[], itemId: number): TierRow[] {
  return rows.map((row) => ({
    ...row,
    items: row.items.filter((item) => item.id !== itemId),
  }));
}

/**
 * Computes a realistic marathon / binge watch schedule.
 */
export function computeWatchPlan(params: {
  totalEpisodes: number;
  currentEpisode: number;
  episodesPerDay: number;
  minutesPerEpisode?: number;
  skipIntroOutro?: boolean;
  startMs?: number;
}): WatchPlanResult {
  const total = Math.max(1, Math.floor(params.totalEpisodes));
  const current = Math.max(0, Math.min(total, Math.floor(params.currentEpisode)));
  const remainingEpisodes = Math.max(0, total - current);
  const perDay = Math.max(0.5, Math.min(48, params.episodesPerDay));
  const baseMin = Math.max(3, Math.min(180, params.minutesPerEpisode ?? 24));
  const effectiveMin = params.skipIntroOutro ? Math.max(3, baseMin - 3) : baseMin;
  const totalMinutes = remainingEpisodes * effectiveMin;
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const daysNeeded = remainingEpisodes === 0 ? 0 : Math.ceil(remainingEpisodes / perDay);
  const dailyMinutes = Math.round(perDay * effectiveMin);
  const finishDate = new Date((params.startMs ?? Date.now()) + daysNeeded * 86_400_000);
  const finishDateIso = finishDate.toISOString().slice(0, 10);

  let paceLabel = "Rythme détendu";
  if (perDay >= 10) paceLabel = "Mode Marathon Nocturne";
  else if (perDay >= 5) paceLabel = "Binge intensif";
  else if (perDay >= 2) paceLabel = "Rythme régulier";

  return {
    remainingEpisodes,
    totalMinutes,
    totalHours,
    daysNeeded,
    finishDateIso,
    dailyMinutes,
    paceLabel,
  };
}

/**
 * Deterministic UTC daily seed (YYYY-MM-DD -> positive 32-bit integer) for Daily Challenge.
 */
export function getDailyDateKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getDailyChallengeSeed(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  let state = seed || 1;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

export function formatDailyShareText(result: DailyChallengeResult): string {
  const squares = result.answers.map((ok) => (ok ? "🟪" : "⬛")).join("");
  return `Nocturia · Défi du Jour (${result.dateKey})\n${squares}  ${result.score}/${result.maxScore}\nTeste ta culture animé sur Nocturia`;
}

/**
 * Computes Nocturia Wrapped / Otaku Profile Card stats from watchlist & personal ratings.
 */
export function computeWrappedStats(
  watchList: readonly WatchListEntry[],
  ratings: readonly number[] = [],
): WrappedStats {
  const totalAnime = watchList.length;
  const completedAnime = watchList.filter((e) => e.status === "Terminés").length;
  const watchingAnime = watchList.filter((e) => e.status === "En cours").length;
  const plannedAnime = watchList.filter((e) => e.status === "À voir").length;
  const favoriteAnime = watchList.filter((e) => e.status === "Favoris").length;
  const totalEpisodes = watchList.reduce((sum, e) => sum + Math.max(0, e.episode), 0);
  const totalHours = Math.round((totalEpisodes * 24) / 60);
  const totalDays = Math.round((totalHours / 24) * 10) / 10;
  const completionRate =
    totalAnime > 0 ? Math.round(((completedAnime + favoriteAnime) / totalAnime) * 100) : 0;

  const validRatings = ratings.filter((r) => Number.isFinite(r) && r > 0 && r <= 10);
  const averageRating =
    validRatings.length > 0
      ? Math.round((validRatings.reduce((a, b) => a + b, 0) / validRatings.length) * 10) / 10
      : null;

  let personalityTitle = "Spectateur Curieux";
  let personalitySubtitle = "Prêt à découvrir ses prochaines pépites nocturnes.";
  if (totalEpisodes >= 500) {
    personalityTitle = "Archiviste Légendaire";
    personalitySubtitle = "Une culture animé monumentale forgée au fil des saisons.";
  } else if (totalEpisodes >= 150) {
    personalityTitle = "Cinéphile de Minuit";
    personalitySubtitle = "Fidèle aux sorties de saison et aux récits ambitieux.";
  } else if (totalEpisodes >= 40) {
    personalityTitle = "Explorateur de Saisons";
    personalitySubtitle = "Un rythme solide entre classiques et découvertes récentes.";
  } else if (totalAnime >= 5) {
    personalityTitle = "Collectionneur d'Affiches";
    personalitySubtitle = "Ta liste grandit vite — la prochaine séance t'attend.";
  }

  const topTitles = [...watchList]
    .sort((a, b) => b.episode - a.episode)
    .slice(0, 3)
    .map((e) => e.title);

  return {
    totalAnime,
    completedAnime,
    watchingAnime,
    plannedAnime,
    favoriteAnime,
    totalEpisodes,
    totalHours,
    totalDays,
    completionRate,
    averageRating,
    personalityTitle,
    personalitySubtitle,
    topTitles,
  };
}
