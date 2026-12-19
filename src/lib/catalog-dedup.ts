import type { Media } from "./anilist";

export interface CatalogDedupOptions {
  /** If the user explicitly filtered by format (e.g. "OVA" or "SPECIAL"), allow that format. */
  explicitFormat?: string | null;
  /** Maximum number of deduplicated official items to return. */
  limit?: number;
  /** Keep original ranking order (true for search/trending/popular) instead of resorting. */
  preserveOrder?: boolean;
  /** Exclude follow-up seasons (Season 2, Season 3, Part 2, etc.) even when Season 1 is absent from the slice. Defaults to true. */
  excludeSequelSeasons?: boolean;
}

export interface CatalogDedupStats {
  rawCount: number;
  filteredNonOfficialCount: number;
  collapsedDuplicateCount: number;
  finalCount: number;
}

const NON_OFFICIAL_TITLE_PATTERNS: RegExp[] = [
  /[●○]{2,}/,
  /\b(?:mini[\s-]?anime|petit[\s-]?anime|chibi[\s-]?theater|short[\s-]?theater)\b/i,
  /\b(?:recap|digest|summary|soushuuhen|soshuhen|picture[\s-]?drama|audio[\s-]?drama)\b/i,
  /\b(?:commercial|cm\b|pv\b|promo(?:tional)?(?:\s+video)?|teaser|web[\s-]?preview|special[\s-]?program)\b/i,
  /\b(?:fan[\s-]?made|fan[\s-]?animation|abridged|amv|doujin(?:shi)?|parody|music[\s-]?video)\b/i,
  /\b(?:episode\s*0\s*recap|intermission|manner\s*movie|collaboration\s*cm)\b/i,
  /\b(?:maru\s*maru\s*no\s*mahou|break\s*time|ple\s*ple\s*pleiades|isekai\s*quartet\s*short)\b/i,
];

const SEASON_OR_SEQUEL_TITLE_REGEX =
  /(?:\b(?:season|saison|cour|part|partie|chapter|chapitre|act|arc|stage|phase|series)\s*(?:\d+|one|two|three|four|five|six|final|ii|iii|iv|v|vi)\b|\b(?:\d+(?:st|nd|rd|th)|second|third|fourth|fifth|final)\s*(?:season|saison|cour|part|stage|chapter)\b|\b(?:the\s+final\s+(?:season|chapters?|part))\b|\b(?:s\d{1,2})\b|\b(?:ii|iii|iv|v|vi)\s*$|\s+\d{1,2}\s*$)/gi;

const SEQUEL_ARC_SUBTITLE_REGEX =
  /\s*[:\-–—]\s*(?:season|saison|part|cour|the\s+final|final\s+season|arise\s+from\s+the\s+shadow|entertainment\s+district|swordsmith\s+village|hashira\s+training|mugen\s+train|shibuya\s+incident|culling\s+game|hidden\s+inventory|thousand[\s-]?year\s+blood\s+war|alicization|war\s+of\s+underworld|phantom\s+bullet|gun\s+gale|new\s+world|stone\s+wars|new\s+saga|science\s+future|ryuusui|zoku|shin|kai|r2|second\s+raid|next\s+generations|shippuden|shippuuden|brotherhood\s+specials|ova|specials?|recap).*$/i;

const FORMAT_RANK: Record<string, number> = {
  TV: 6,
  ONA: 4,
  MOVIE: 4,
  TV_SHORT: 3,
  OVA: 2,
  SPECIAL: 1,
  MUSIC: 0,
};

const RELATION_LINK_TYPES = new Set(["PREQUEL", "SEQUEL", "PARENT", "SUMMARY", "COMPILATION"]);

function getCatalogRelations(media: Media) {
  return media.catalogRelations?.edges ?? [];
}

function getAllTitleStrings(media: Media): string[] {
  return [
    media.title.english,
    media.title.romaji,
    media.title.userPreferred,
    media.title.native,
  ].filter((t): t is string => Boolean(t && t.trim()));
}

/**
 * Determines whether an AniList media entry is an official main catalog anime
 * (rejecting music videos, doujinshi/fan-made works, mini-anime shorts, recaps, CMs/PVs).
 */
export function isOfficialCatalogAnime(media: Media, explicitFormat?: string | null): boolean {
  if (!media || !media.id) return false;

  const format = (media.format ?? "").toUpperCase();
  const requestedFormat = (explicitFormat ?? "").toUpperCase();
  const source = (media.source ?? "").toUpperCase();
  const popularity = media.popularity ?? 0;

  // Always exclude Music videos and fan-made Doujinshi
  if (format === "MUSIC" && requestedFormat !== "MUSIC") return false;
  if (source === "DOUJINSHI") return false;

  // Exclude SPECIAL recaps/extras unless user explicitly filters by SPECIAL
  if (format === "SPECIAL" && requestedFormat !== "SPECIAL") return false;

  // Reject titles matching mini-anime / CM / PV / recap / parody / fan-made patterns
  const titles = getAllTitleStrings(media);
  for (const title of titles) {
    if (NON_OFFICIAL_TITLE_PATTERNS.some((pattern) => pattern.test(title))) {
      return false;
    }
  }

  // Exclude very short web promos / mini-anime spinoffs (<= 5 min) unless wildly iconic or explicitly requested
  if (
    typeof media.duration === "number" &&
    media.duration > 0 &&
    media.duration <= 5 &&
    format !== "TV" &&
    format !== "MOVIE" &&
    requestedFormat !== format &&
    popularity < 40_000
  ) {
    return false;
  }

  // Exclude spin-off ONA/OVA/TV_SHORT entries whose PARENT is an official TV/MOVIE series
  // (e.g. "Sousou no Frieren: ●● no Mahou", "Re:Zero Break Time", etc.)
  const relations = getCatalogRelations(media);
  const hasTvOrMovieParent = relations.some(
    (edge) =>
      edge.relationType === "PARENT" && (edge.node.format === "TV" || edge.node.format === "MOVIE"),
  );
  if (
    hasTvOrMovieParent &&
    (format === "ONA" || format === "OVA" || format === "TV_SHORT" || format === "SPECIAL") &&
    requestedFormat !== format
  ) {
    return false;
  }

  // Exclude unlicensed obscure amateur / community entries (keep official TV/MOVIE entries)
  if (media.isLicensed === false && popularity < 2500 && format !== "TV" && format !== "MOVIE") {
    return false;
  }

  // Exclude entries that have no cover artwork at all
  if (!media.coverImage?.extraLarge && !media.coverImage?.large) {
    return false;
  }

  return true;
}

/**
 * Normalizes a single title string into its canonical franchise stem by stripping
 * season numbers, part/cour markers, trailing Roman numerals, and sequel arc subtitles.
 */
export function normalizeFranchiseTitle(rawTitle: string | null | undefined): string {
  if (!rawTitle) return "";
  let s = rawTitle
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  // Strip bracketed tags like "(TV)", "[2024]", "(2nd Season)"
  s = s.replace(
    /\([^)]*(?:tv|season|saison|part|cour|ova|ona|movie|film|20\d\d|19\d\d)[^)]*\)/gi,
    " ",
  );
  s = s.replace(/\[[^\]]*\]/g, " ");

  // Strip known sequel arc / subtitle suffixes
  s = s.replace(SEQUEL_ARC_SUBTITLE_REGEX, "");

  // Strip explicit season / part / cour / trailing sequel numbers
  s = s.replace(SEASON_OR_SEQUEL_TITLE_REGEX, " ");

  // Strip Gintama-style punctuation sequel markers (', °, ., !, ?, ★, ☆)
  s = s.replace(/['"`´°★☆!?]+/g, "");

  // Replace punctuation with spaces and collapse whitespace
  s = s.replace(/[^a-z0-9]+/g, " ").trim();

  // Strip one more pass of trailing standalone season number if exposed after colon removal
  s = s.replace(/\s+(?:season|saison|part|cour|ii|iii|iv|v|vi|\d{1,2})$/i, "").trim();

  return s;
}

/**
 * Extracts normalized franchise keys (both English and Romaji when available) so two seasons
 * of the same anime collide even if one has a localized English subtitle.
 */
export function extractFranchiseKeys(media: Media): string[] {
  const keys = new Set<string>();
  const candidates = [media.title.english, media.title.romaji, media.title.userPreferred];
  for (const raw of candidates) {
    const stem = normalizeFranchiseTitle(raw);
    if (stem.length >= 3) {
      keys.add(stem);
    }
    // Also add the primary prefix before ":" if it is long enough and distinctive (>= 6 chars)
    // e.g. "Frieren: Beyond Journey's End" + "Frieren: Beyond Journey's End Season 2"
    if (raw && raw.includes(":")) {
      const prefix = normalizeFranchiseTitle(raw.split(":")[0]);
      if (prefix.length >= 6) {
        keys.add(prefix);
      }
    }
  }
  if (keys.size === 0) {
    keys.add(`id_${media.id}`);
  }
  return [...keys];
}

function hasTvPrequel(media: Media): boolean {
  return getCatalogRelations(media).some(
    (edge) =>
      edge.relationType === "PREQUEL" &&
      (edge.node.format === "TV" || edge.node.format === "TV_SHORT" || edge.node.format === "ONA"),
  );
}

function looksLikeSequelTitle(media: Media): boolean {
  const titles = [media.title.english, media.title.romaji, media.title.userPreferred].filter(
    (t): t is string => Boolean(t),
  );
  return titles.some((t) =>
    /(?:\b(?:season\s*[2-9]|saison\s*[2-9]|[2-9](?:nd|rd|th)\s*season|part\s*[2-9]|partie\s*[2-9]|cour\s*[2-9]|[2-9](?:nd|rd|th)\s*cour|final\s+season|the\s+final\s+chapters?|second\s+season|third\s+season|fourth\s+season|fifth\s+season|s[2-9]\b)|\s+(?:ii|iii|iv|v|vi|[2-9])\s*$)/i.test(
      t,
    ),
  );
}

/**
 * Returns true when a TV / TV_SHORT / ONA entry is a follow-up season or split cour
 * (Season 2, Season 3, Part 2, Final Season, etc.) rather than a root series, Movie, or OVA.
 * Because Nocturia lets users switch seasons directly inside the main anime's detail page,
 * sequel seasons should never appear as duplicate cards on Home or in the Catalogue.
 */
export function isSequelSeasonEntry(media: Media): boolean {
  const format = (media.format ?? "TV").toUpperCase();
  if (format === "MOVIE" || format === "OVA" || format === "SPECIAL" || format === "MUSIC") {
    return false;
  }
  return hasTvPrequel(media) || looksLikeSequelTitle(media);
}

/**
 * Scores a candidate within a deduplicated franchise group to choose the single
 * canonical official entry (strongly preferring Season 1 / root official TV entry).
 */
function canonicalCandidateScore(media: Media): number {
  let score = 0;

  // 1. Strongest preference: official TV root without a TV prequel (Season 1)
  if (!hasTvPrequel(media)) score += 1000;
  if (!looksLikeSequelTitle(media)) score += 600;

  // 2. Format priority (TV > ONA/MOVIE > TV_SHORT > OVA > SPECIAL)
  const format = (media.format ?? "TV").toUpperCase();
  score += (FORMAT_RANK[format] ?? 2) * 150;

  // 3. Licensed official status bonus
  if (media.isLicensed !== false) score += 120;

  // 4. Earlier release year wins between seasons of the same franchise
  const year = media.seasonYear ?? media.startDate?.year ?? 2100;
  score += Math.max(0, 2100 - year) * 4;

  // 5. Popularity tie-breaker (bounded so it never overrides Season 1 vs Season 2)
  const pop = Math.max(0, media.popularity ?? 0);
  score += Math.min(250, Math.log10(pop + 1) * 40);

  return score;
}

/**
 * Filters out non-official / community / mini-anime / recap entries AND collapses
 * duplicate seasons/sequels into ONE canonical official entry per franchise.
 */
export function deduplicateOfficialCatalogWithStats(
  items: readonly Media[],
  options: CatalogDedupOptions = {},
): { items: Media[]; stats: CatalogDedupStats } {
  const rawCount = items.length;
  if (rawCount === 0) {
    return {
      items: [],
      stats: {
        rawCount: 0,
        filteredNonOfficialCount: 0,
        collapsedDuplicateCount: 0,
        finalCount: 0,
      },
    };
  }

  // Step 1: Unique by AniList ID + official filter
  const seenIds = new Set<number>();
  const official: Media[] = [];
  let filteredNonOfficialCount = 0;

  for (const media of items) {
    if (!media || seenIds.has(media.id)) continue;
    seenIds.add(media.id);
    if (!isOfficialCatalogAnime(media, options.explicitFormat)) {
      filteredNonOfficialCount += 1;
      continue;
    }
    official.push(media);
  }

  const excludeSequelSeasons = options.excludeSequelSeasons !== false;

  if (official.length <= 1) {
    const single = official[0];
    if (single && excludeSequelSeasons && isSequelSeasonEntry(single)) {
      return {
        items: [],
        stats: {
          rawCount,
          filteredNonOfficialCount,
          collapsedDuplicateCount: 1,
          finalCount: 0,
        },
      };
    }
    const sliced = options.limit ? official.slice(0, options.limit) : official;
    return {
      items: sliced,
      stats: {
        rawCount,
        filteredNonOfficialCount,
        collapsedDuplicateCount: 0,
        finalCount: sliced.length,
      },
    };
  }

  // Step 2: Disjoint-set union to cluster seasons/entries of the same franchise
  // via BOTH AniList relation links (PREQUEL/SEQUEL/PARENT/SUMMARY/COMPILATION)
  // AND normalized English/Romaji franchise title stems.
  const parent = official.map((_, i) => i);
  const find = (i: number): number => {
    let curr = i;
    while (parent[curr] !== curr) {
      parent[curr] = parent[parent[curr]!]!;
      curr = parent[curr]!;
    }
    return curr;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      if (ra < rb) parent[rb] = ra;
      else parent[ra] = rb;
    }
  };

  const indexById = new Map<number, number>();
  official.forEach((m, idx) => indexById.set(m.id, idx));

  // Link by AniList relations
  official.forEach((media, idx) => {
    for (const edge of getCatalogRelations(media)) {
      if (!RELATION_LINK_TYPES.has(edge.relationType)) continue;
      const relatedIdx = indexById.get(edge.node.id);
      if (relatedIdx !== undefined) {
        union(idx, relatedIdx);
      }
    }
  });

  // Link by normalized franchise title stems
  const firstIndexByKey = new Map<string, number>();
  official.forEach((media, idx) => {
    const keys = extractFranchiseKeys(media);
    for (const key of keys) {
      const prevIdx = firstIndexByKey.get(key);
      if (prevIdx !== undefined) {
        union(prevIdx, idx);
      } else {
        firstIndexByKey.set(key, idx);
      }
    }
  });

  // Step 3: Pick the single best canonical official entry per cluster, preserving
  // the earliest position in the original ranking so search/trending order stays natural.
  const clusters = new Map<number, { firstPos: number; members: Media[] }>();
  official.forEach((media, idx) => {
    const root = find(idx);
    const existing = clusters.get(root);
    if (existing) {
      existing.members.push(media);
    } else {
      clusters.set(root, { firstPos: idx, members: [media] });
    }
  });

  const winners: Array<{ pos: number; media: Media }> = [];
  let collapsedDuplicateCount = 0;

  for (const cluster of clusters.values()) {
    if (cluster.members.length > 1) {
      collapsedDuplicateCount += cluster.members.length - 1;
    }
    let best = cluster.members[0]!;
    let bestScore = canonicalCandidateScore(best);
    for (let i = 1; i < cluster.members.length; i += 1) {
      const candidate = cluster.members[i]!;
      const candidateScore = canonicalCandidateScore(candidate);
      if (candidateScore > bestScore) {
        best = candidate;
        bestScore = candidateScore;
      }
    }
    if (excludeSequelSeasons && isSequelSeasonEntry(best)) {
      collapsedDuplicateCount += 1;
      continue;
    }
    winners.push({ pos: cluster.firstPos, media: best });
  }

  if (options.preserveOrder !== false) {
    winners.sort((a, b) => a.pos - b.pos);
  }

  const deduped = winners.map((w) => w.media);
  const finalItems = options.limit ? deduped.slice(0, options.limit) : deduped;

  return {
    items: finalItems,
    stats: {
      rawCount,
      filteredNonOfficialCount,
      collapsedDuplicateCount,
      finalCount: finalItems.length,
    },
  };
}

export function deduplicateOfficialCatalog(
  items: readonly Media[],
  options: CatalogDedupOptions = {},
): Media[] {
  return deduplicateOfficialCatalogWithStats(items, options).items;
}
