export interface ContentSafetyMediaLike {
  id?: number | null;
  isAdult?: boolean | null;
  genres?: readonly (string | null | undefined)[] | null;
  tags?:
    | readonly ({
        name?: string | null;
        isAdult?: boolean | null;
        rank?: number | null;
      } | null)[]
    | null;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
    userPreferred?: string | null;
  } | null;
  synonyms?: readonly (string | null | undefined)[] | null;
}

export const CONTENT_SUSPENSION_DELAY_SECONDS = 10;
export const CONTENT_SUSPENSION_DELAY_MS = CONTENT_SUSPENSION_DELAY_SECONDS * 1000;
export const CONTENT_SUSPENSION_DURATION_MS = 60 * 60 * 1000; // 1 heure

export const BLOCKED_CONTENT_COPY = {
  eyebrow: "Prévention · Contenu non autorisé",
  title: "Contenu bloqué sur Nocturia",
  message:
    "Notre plateforme n'autorise pas les animés hentai ou à caractère sexuel explicite (+18), y compris les titres de ce genre comme Overflow.",
  submessage:
    "Nocturia est un espace dédié à l'animation japonaise grand public. Ce contenu a été automatiquement bloqué par notre filtre de protection.",
  suspensionWarningPrefix: "Suspension automatique du compte (1 heure) dans",
  suspensionFunnyMessage: "Le site n'est pas un endroit pour se vider :)",
  suspensionOfficialReason: "Non-respect de l'utilisation du site",
  suspensionDurationLabel: "1 heure",
} as const;

export interface ContentSuspensionRecord {
  startedAt: string;
  expiresAt: string;
  durationMs: number;
  durationLabel: string;
  funnyMessage: string;
  officialReason: string;
  query?: string | null;
}

export function buildContentSuspensionRecord(
  nowMs = Date.now(),
  query?: string | null,
): ContentSuspensionRecord {
  const startedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + CONTENT_SUSPENSION_DURATION_MS).toISOString();
  return {
    startedAt,
    expiresAt,
    durationMs: CONTENT_SUSPENSION_DURATION_MS,
    durationLabel: BLOCKED_CONTENT_COPY.suspensionDurationLabel,
    funnyMessage: BLOCKED_CONTENT_COPY.suspensionFunnyMessage,
    officialReason: BLOCKED_CONTENT_COPY.suspensionOfficialReason,
    query: query ? query.trim().slice(0, 120) : null,
  };
}

export function isContentSuspensionActive(
  record: Pick<ContentSuspensionRecord, "expiresAt"> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!record?.expiresAt) return false;
  const expiresMs = Date.parse(record.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

export function computePendingCountdownSeconds(
  triggerAtMs: number | null | undefined,
  nowMs = Date.now(),
): number {
  if (typeof triggerAtMs !== "number" || !Number.isFinite(triggerAtMs)) return 0;
  const remainingMs = triggerAtMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

export function formatSuspensionCountdown(
  expiresAtIso: string | null | undefined,
  nowMs = Date.now(),
): string {
  if (!expiresAtIso) return "00m 00s";
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return "00m 00s";
  const diffSec = Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}h ${mm}m ${ss}s`;
  return `${mm}m ${ss}s`;
}

export function buildServerContentViolationReason(): string {
  return `${BLOCKED_CONTENT_COPY.suspensionOfficialReason} — ${BLOCKED_CONTENT_COPY.suspensionFunnyMessage}`;
}

export function splitSuspensionReasonDetails(cleanReason: string | null | undefined): {
  officialReason: string;
  funnyMessage: string | null;
} {
  const raw = (cleanReason ?? "").trim();
  if (!raw) {
    return { officialReason: "Votre compte a été suspendu.", funnyMessage: null };
  }
  const funny = BLOCKED_CONTENT_COPY.suspensionFunnyMessage;
  if (raw.includes(funny)) {
    const stripped = raw
      .replace(funny, "")
      .replace(/[—–-]\s*$/, "")
      .trim();
    return {
      officialReason: stripped || BLOCKED_CONTENT_COPY.suspensionOfficialReason,
      funnyMessage: funny,
    };
  }
  return { officialReason: raw, funnyMessage: null };
}

/**
 * AniList IDs explicitly blocked (notorious hentai & borderline-hentai explicit titles).
 * AniList already marks most hentai with isAdult: true / genre "Hentai",
 * and this list guarantees immediate blocking even before metadata resolves.
 */
export const BLOCKED_ADULT_ANIME_IDS = new Set<number>([
  113417, // Overflow
  113425, // Kaifuku Jutsushi no Yarinaoshi (Redo of Healer)
  110270, // Ishuzoku Reviewers (Interspecies Reviewers)
  1639, // Boku no Pico
  4866, // Pico to Chico
  5391, // Pico x CoCo x Chico
  368, // Bible Black
  10851, // Euphoria
  20906, // Mankitsu Happening
  21808, // Shoujo Ramune
  3838, // Resort Boin
  21114, // Dropout
  100664, // Joshi Ochi!: 2-kai kara Onnanoko ga... Futtekita!?
  108632, // Araiya-san!: Ore to Aitsu ga Onnayu de!?
  121435, // Kyonyuu Kazoku Saimin
  20477, // Oni Chichi
  10779, // Oni Chichi: Re-born
  20623, // Master Piece The Animation
  116750, // Isekai Harem Monogatari
  131912, // Imouto Bitch ni Shiboraretai
  21325, // Eroge! H mo Game mo Kaihatsu Zanmai
  15843, // Kanojo x Kanojo x Kanojo
  106441, // Megane no Megami
]);

export const BLOCKED_ADULT_GENRES = new Set<string>(["hentai", "erotica", "adult", "rx"]);

const EXPLICIT_ADULT_TAGS = new Set<string>([
  "ahegao",
  "anal sex",
  "ashikoki",
  "bdsm",
  "blowjob",
  "boobjob",
  "creampie",
  "cumflation",
  "cunnilingus",
  "defloration",
  "double penetration",
  "erotic piercing",
  "facial",
  "fellatio",
  "fisting",
  "footjob",
  "futanari",
  "gangbang",
  "group sex",
  "handjob",
  "hentai",
  "human pet",
  "hypersexuality",
  "incest",
  "irrumatio",
  "lactation",
  "masturbation",
  "nakadashi",
  "netorare",
  "netori",
  "paizuri",
  "prostitution",
  "public sex",
  "rape",
  "rimjob",
  "scat",
  "scissoring",
  "sex toys",
  "shimaidon",
  "squirting",
  "sumata",
  "sweat",
  "tentacles",
  "threesome",
  "vaginal sex",
  "voyeur",
  "watersports",
]);

const BLOCKED_TITLE_PATTERNS: readonly RegExp[] = [
  /\bhentai\b/i,
  /^overflow(?:\s*(?:uncensored|vostfr|vf|ova|ona|saison\s*\d+|season\s*\d+|episode\s*\d+|ep\s*\d+))?$/i,
  /おーばーふろぉ/i,
  /\bboku\s+no\s+pico\b/i,
  /\bbible\s+black\b/i,
  /\bmankitsu\s+happening\b/i,
  /\bshoujo\s+ramune\b/i,
  /\bshojo\s+ramune\b/i,
  /\bresort\s+boin\b/i,
  /\boni\s*chichi\b/i,
  /\bredo\s+of\s+healer\b/i,
  /\bkaifuku\s+jutsushi\b/i,
  /\binterspecies\s+reviewers\b/i,
  /\bishuzoku\s+reviewers\b/i,
  /\bisekai\s+harem\s+monogatari\b/i,
  /\bkanojo\s*x\s*kanojo\s*x\s*kanojo\b/i,
];

const BLOCKED_SEARCH_PATTERNS: readonly RegExp[] = [
  /\bhenta[iïl1]\b/i,
  /\bhentail\b/i,
  /\boverflow\b/i,
  /おーばーふろぉ/i,
  /\bboku\s+no\s+pico\b/i,
  /\bbible\s+black\b/i,
  /\bmankitsu\s+happening\b/i,
  /\bshoujo\s+ramune\b/i,
  /\bshojo\s+ramune\b/i,
  /\bresort\s+boin\b/i,
  /\boni\s*chichi\b/i,
  /\bredo\s+of\s+healer\b/i,
  /\bkaifuku\s+jutsushi\b/i,
  /\binterspecies\s+reviewers\b/i,
  /\bishuzoku\s+reviewers\b/i,
  /\bporno?\b/i,
  /\bpornographie\b/i,
  /\bnsfw\b/i,
  /\bxxx\b/i,
  /\brule\s*34\b/i,
  /\br34\b/i,
  /\bdoujinshi\b/i,
  /\beroge\b/i,
  /\bnakadashi\b/i,
  /\bnetorare\b/i,
];

export function normalizeSafetyText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isBlockedAdultSearchQuery(query: string | null | undefined): boolean {
  const normalized = normalizeSafetyText(query);
  if (!normalized) return false;
  return BLOCKED_SEARCH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isBlockedAdultAnime(media: ContentSafetyMediaLike | null | undefined): boolean {
  if (!media) return false;

  if (typeof media.id === "number" && BLOCKED_ADULT_ANIME_IDS.has(media.id)) {
    return true;
  }

  if (media.isAdult === true) {
    return true;
  }

  if (Array.isArray(media.genres)) {
    for (const genre of media.genres) {
      if (!genre) continue;
      if (BLOCKED_ADULT_GENRES.has(genre.trim().toLowerCase())) {
        return true;
      }
    }
  }

  if (Array.isArray(media.tags)) {
    for (const tag of media.tags) {
      if (!tag) continue;
      const tagName = (tag.name ?? "").trim().toLowerCase();
      if (tag.isAdult === true && (tag.rank == null || tag.rank >= 55)) {
        return true;
      }
      if (tagName && EXPLICIT_ADULT_TAGS.has(tagName) && (tag.rank == null || tag.rank >= 60)) {
        return true;
      }
    }
  }

  const candidateTitles = [
    media.title?.romaji,
    media.title?.english,
    media.title?.native,
    media.title?.userPreferred,
    ...(Array.isArray(media.synonyms) ? media.synonyms : []),
  ];

  for (const rawTitle of candidateTitles) {
    const normalized = normalizeSafetyText(rawTitle);
    if (!normalized) continue;
    if (BLOCKED_TITLE_PATTERNS.some((pattern) => pattern.test(normalized))) {
      return true;
    }
  }

  return false;
}

export function filterSafeAnimeList<T extends ContentSafetyMediaLike>(items: readonly T[]): T[] {
  return items.filter((item) => !isBlockedAdultAnime(item));
}
