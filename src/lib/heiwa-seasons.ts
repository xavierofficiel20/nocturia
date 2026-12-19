export interface AniListSeasonInput {
  anilistId?: number | undefined;
  season: number;
  episodeCount: number;
  name?: string | undefined;
  year?: number | undefined;
  status?: string | null | undefined;
  expectedEpisodes?: number | null | undefined;
}

export interface FribbSeasonLookupEntry {
  tmdbId: number;
  type?: "tv" | "movie" | undefined;
  tmdbSeason?: number | undefined;
  episodeOffset?: number | undefined;
}

export interface HeiwaEpisodeDetail {
  episode: number;
  title?: string | null | undefined;
  airDate?: string | null | undefined;
  languages?: string[] | undefined;
  quality?: string | null | undefined;
  sources?: number | undefined;
  mobile?: boolean | undefined;
}

export interface ResolvedTmdbSeason {
  season: number;
  episodeCount: number;
  name?: string | undefined;
  languages?: string[] | undefined;
  year?: number | undefined;
  status?: string | null | undefined;
  expectedEpisodes?: number | null | undefined;
  /** Exact available episodes returned by HeiwaStream API v1 (`GET /tv/{tmdb}`). */
  episodes?: HeiwaEpisodeDetail[] | undefined;
  /** Optional AniList ID reported by HeiwaStream API v1 for this season. */
  anilistId?: number | null | undefined;
}

export interface TmdbSeasonResolution {
  initialSeason: number;
  initialEpisode: number;
  seasons: ResolvedTmdbSeason[];
  source: "heiwa_api" | "estimated";
}

export interface HeiwaApiSeasonInput {
  season: number;
  mal?: number | null | undefined;
  anilist?: number | null | undefined;
  episodes: Array<{
    episode: number;
    title?: string | null | undefined;
    air_date?: string | null | undefined;
    languages?: string[] | undefined;
    quality?: string | null | undefined;
    sources?: number | undefined;
    mobile?: boolean | undefined;
  }>;
}

export type HeiwaPlayerLang = "vf" | "vfq" | "vostfr" | "vo";

function cleanMergedSeasonName(name: string | undefined, seasonNumber: number): string {
  if (!name) return seasonNumber === 0 ? "Spéciaux" : `Saison ${seasonNumber}`;
  const cleaned = name
    .replace(/\s*(?:Part|Cour)\s*\d+\b/gi, "")
    .replace(/\s*[-:]\s*$/, "")
    .trim();
  return cleaned || (seasonNumber === 0 ? "Spéciaux" : `Saison ${seasonNumber}`);
}

function effectiveEpisodeCount(entry: AniListSeasonInput): number {
  const count = Number(entry.episodeCount) || 0;
  if (count > 0) return Math.floor(count);
  const expected = Number(entry.expectedEpisodes) || 0;
  if (expected > 0) return Math.floor(expected);
  return 0;
}

/**
 * Reconciles contradictory Fribb mappings where a later AniList sequel maps back to TMDB Season 1
 * with an `episode_offset` that proves an intermediate entry assigned to TMDB Season > 1
 * actually belongs inside TMDB Season 1.
 *
 * Real-world example — Jujutsu Kaisen (TMDB 95479):
 * - S1 (AniList 113415): tmdbSeason=1, 24 eps (1..24)
 * - S2 (AniList 145064): stale Fribb tmdbSeason=2, 23 eps
 * - S3 (AniList 172463): tmdbSeason=1, episodeOffset=47 (24 + 23 = 47!)
 * Reconciling places 145064 at tmdbSeason=1, episodeOffset=24 (episodes 25..47).
 */
function reconcileSeasonOneGaps<
  T extends { entry: AniListSeasonInput; tmdbSeason: number; episodeOffset: number },
>(mappedEntries: T[]): T[] {
  const result = mappedEntries.map((item) => ({ ...item }));

  // Check if Season 1 has any entry with an explicit offset leaving a gap after prior Season 1 parts
  for (let i = 0; i < result.length; i += 1) {
    const anchor = result[i]!;
    if (anchor.tmdbSeason !== 1 || anchor.episodeOffset <= 0) continue;

    // Sum episodes of entries already in Season 1 before this anchor
    let priorSeasonOneEps = 0;
    const displacedCandidates: number[] = [];
    for (let j = 0; j < i; j += 1) {
      const prev = result[j]!;
      if (prev.tmdbSeason === 1) {
        const eps = effectiveEpisodeCount(prev.entry);
        priorSeasonOneEps = Math.max(
          priorSeasonOneEps + eps,
          prev.episodeOffset > 0 ? prev.episodeOffset + eps : 0,
        );
      } else if (prev.tmdbSeason > 1 && prev.episodeOffset === 0) {
        displacedCandidates.push(j);
      }
    }

    const gap = anchor.episodeOffset - priorSeasonOneEps;
    if (gap <= 0 || displacedCandidates.length === 0) continue;

    // Verify the displaced candidate(s) sum to the exact missing gap in Season 1
    const displacedSum = displacedCandidates.reduce(
      (sum, idx) => sum + effectiveEpisodeCount(result[idx]!.entry),
      0,
    );
    if (displacedSum === gap) {
      let runningOffset = priorSeasonOneEps;
      for (const idx of displacedCandidates) {
        const candidate = result[idx]!;
        candidate.tmdbSeason = 1;
        candidate.episodeOffset = runningOffset;
        runningOffset += effectiveEpisodeCount(candidate.entry);
      }
    }
  }

  return result;
}

/**
 * Authoritative resolution using exact season/episode availability returned by
 * HeiwaStream API v1 (`GET https://heiwastream.fr/api/v1/tv/{tmdb}`).
 * Guarantees that every displayed episode actually has a playable source on HeiwaStream.
 */
export function resolveFromHeiwaApiTv(params: {
  anilistId: number;
  apiSeasons: readonly HeiwaApiSeasonInput[];
  aniListSeasons?: readonly AniListSeasonInput[] | undefined;
  lookupSeason?: ((anilistId: number) => number | undefined) | undefined;
  lookupEpisodeOffset?: ((anilistId: number) => number | undefined) | undefined;
  fallbackTargetSeason?: number | undefined;
}): TmdbSeasonResolution {
  const {
    anilistId,
    apiSeasons,
    aniListSeasons,
    lookupSeason,
    lookupEpisodeOffset,
    fallbackTargetSeason = 1,
  } = params;

  // Compute an estimated target (season, episode) from AniList + Fribb so split-cour entries
  // land on the exact right episode inside the authoritative HeiwaStream season list.
  const estimated = resolveTmdbSeasonsAndTarget({
    anilistId,
    aniListSeasons,
    lookupSeason: lookupSeason ?? (() => undefined),
    lookupEpisodeOffset,
    fallbackTargetSeason,
  });

  const seasons: ResolvedTmdbSeason[] = apiSeasons
    .filter((s) => Array.isArray(s.episodes) && s.episodes.length > 0)
    .map((s) => {
      const sortedEpisodes: HeiwaEpisodeDetail[] = [...s.episodes]
        .sort((a, b) => a.episode - b.episode)
        .map((ep) => ({
          episode: ep.episode,
          title: ep.title ?? null,
          airDate: ep.air_date ?? null,
          languages: ep.languages,
          quality: ep.quality ?? null,
          sources: ep.sources,
          mobile: ep.mobile,
        }));
      const langSet = new Set<string>();
      for (const ep of sortedEpisodes) {
        for (const lang of ep.languages ?? []) langSet.add(lang);
      }
      const matchingAniList = aniListSeasons?.find((al) => al.anilistId === s.anilist);
      return {
        season: s.season,
        episodeCount: sortedEpisodes.length,
        name: s.season === 0 ? "Spéciaux" : cleanMergedSeasonName(matchingAniList?.name, s.season),
        ...(langSet.size > 0 ? { languages: [...langSet] } : {}),
        ...(matchingAniList?.year ? { year: matchingAniList.year } : {}),
        episodes: sortedEpisodes,
        anilistId: s.anilist ?? null,
      };
    });

  if (seasons.length === 0) {
    return { ...estimated, source: "heiwa_api" };
  }

  // 1. Direct match via HeiwaStream's own `season.anilist` tag
  const directApiSeason = seasons.find((s) => s.anilistId === anilistId);
  // 2. Otherwise match the estimated TMDB season (which already reconciles split-cour & JJK gaps)
  const matchedSeason =
    directApiSeason ??
    seasons.find((s) => s.season === estimated.initialSeason) ??
    seasons.find((s) => s.season >= 1) ??
    seasons[0]!;

  // Pick the desired episode if it exists in this authoritative season; otherwise snap to the
  // nearest available episode >= desired, or the first available episode in the season.
  const desiredEpisode =
    matchedSeason.season === estimated.initialSeason ? estimated.initialEpisode : 1;
  const availableEpisodes = matchedSeason.episodes ?? [];
  const exactEp = availableEpisodes.find((ep) => ep.episode === desiredEpisode);
  const nextOrFirstEp =
    exactEp ?? availableEpisodes.find((ep) => ep.episode >= desiredEpisode) ?? availableEpisodes[0];

  return {
    initialSeason: matchedSeason.season,
    initialEpisode: nextOrFirstEp?.episode ?? 1,
    seasons,
    source: "heiwa_api",
  };
}

/**
 * Resolves AniList's split-cour prequel/sequel entries into TMDB/HeiwaStream seasons
 * when HeiwaStream API v1 (`HEIWA_API_KEY`) is not configured.
 *
 * Examples:
 * - Attack on Titan S3 Part 1 (12 eps, tmdbSeason=3) + S3 Part 2 (10 eps, tmdbSeason=3)
 *   -> merged into TMDB Season 3 (22 eps). Opening S3 Part 2 yields initialSeason=3, initialEpisode=13.
 * - Jujutsu Kaisen S1 (24 eps, tmdb=1) + S2 (23 eps, stale tmdb=2) + S3 (tmdb=1, offset=47)
 *   -> reconciled into TMDB Season 1. Opening S2 yields initialSeason=1, initialEpisode=25.
 * - Frieren S1 (28 eps, tmdb=1) + S2 (10 eps, tmdb=1, offset=28)
 *   -> merged into TMDB Season 1 (38 eps). Opening S2 yields initialSeason=1, initialEpisode=29.
 */
export function resolveTmdbSeasonsAndTarget(params: {
  anilistId: number;
  aniListSeasons?: readonly AniListSeasonInput[] | undefined;
  lookupSeason: (anilistId: number) => number | undefined;
  lookupEpisodeOffset?: ((anilistId: number) => number | undefined) | undefined;
  fallbackTargetSeason?: number | undefined;
}): TmdbSeasonResolution {
  const {
    anilistId,
    aniListSeasons,
    lookupSeason,
    lookupEpisodeOffset,
    fallbackTargetSeason = 1,
  } = params;
  const directTmdbSeason = lookupSeason(anilistId);
  const directEpisodeOffset = lookupEpisodeOffset?.(anilistId);
  const safeDirectOffset =
    directEpisodeOffset && Number.isSafeInteger(directEpisodeOffset) && directEpisodeOffset > 0
      ? directEpisodeOffset
      : 0;
  const safeFallbackSeason =
    Number.isSafeInteger(fallbackTargetSeason) && fallbackTargetSeason >= 1
      ? fallbackTargetSeason
      : 1;

  if (!aniListSeasons || aniListSeasons.length === 0) {
    const season =
      directTmdbSeason && Number.isSafeInteger(directTmdbSeason) && directTmdbSeason >= 1
        ? directTmdbSeason
        : safeFallbackSeason;
    return {
      initialSeason: season,
      initialEpisode: safeDirectOffset + 1,
      seasons: [],
      source: "estimated",
    };
  }

  const ordered = [...aniListSeasons].sort((a, b) => a.season - b.season);

  // Map every AniList node to its TMDB season number
  const rawMapped = ordered.map((entry) => {
    const fribbSeason =
      entry.anilistId && entry.anilistId > 0 ? lookupSeason(entry.anilistId) : undefined;
    const fribbOffset =
      entry.anilistId && entry.anilistId > 0 ? lookupEpisodeOffset?.(entry.anilistId) : undefined;
    const tmdbSeason =
      fribbSeason && Number.isSafeInteger(fribbSeason) && fribbSeason >= 1
        ? fribbSeason
        : Math.max(1, Math.floor(entry.season) || 1);
    const episodeOffset =
      fribbOffset && Number.isSafeInteger(fribbOffset) && fribbOffset > 0 ? fribbOffset : 0;
    return { entry, tmdbSeason, episodeOffset };
  });

  // Reconcile contradictory Fribb mappings (e.g. Jujutsu Kaisen S2 stale tmdbSeason=2 while S3 is tmdbSeason=1 offset=47)
  const mappedEntries = reconcileSeasonOneGaps(rawMapped);

  // Group split-cour entries belonging to the same TMDB season and compute episode offsets
  const grouped = new Map<
    number,
    {
      season: number;
      episodeCount: number;
      expectedEpisodes: number;
      hasExpected: boolean;
      name?: string | undefined;
      year?: number | undefined;
      status?: string | null | undefined;
      partCount: number;
    }
  >();

  let resolvedInitialSeason: number | null = null;
  let resolvedInitialEpisode = 1;

  for (const { entry, tmdbSeason, episodeOffset } of mappedEntries) {
    const existing = grouped.get(tmdbSeason);
    const episodesBeforeThisPart = existing ? existing.episodeCount : 0;
    const effectiveOffset = episodeOffset > 0 ? episodeOffset : episodesBeforeThisPart;

    if (entry.anilistId === anilistId && resolvedInitialSeason === null) {
      resolvedInitialSeason = tmdbSeason;
      resolvedInitialEpisode = Math.max(1, effectiveOffset + 1);
    }

    const partEpisodes = effectiveEpisodeCount(entry);
    const partExpected = Number(entry.expectedEpisodes) || 0;
    const minTotalFromOffset = episodeOffset > 0 ? episodeOffset + partEpisodes : 0;

    if (!existing) {
      const totalEps = Math.max(partEpisodes, minTotalFromOffset);
      grouped.set(tmdbSeason, {
        season: tmdbSeason,
        episodeCount: totalEps,
        expectedEpisodes: Math.max(
          partExpected > 0 ? partExpected : partEpisodes,
          minTotalFromOffset,
        ),
        hasExpected: entry.expectedEpisodes != null && partExpected > 0,
        name: entry.name,
        year: entry.year,
        status: entry.status,
        partCount: 1,
      });
    } else {
      existing.episodeCount = Math.max(existing.episodeCount + partEpisodes, minTotalFromOffset);
      existing.expectedEpisodes = Math.max(
        existing.expectedEpisodes + (partExpected > 0 ? partExpected : partEpisodes),
        minTotalFromOffset,
      );
      existing.hasExpected =
        existing.hasExpected || (entry.expectedEpisodes != null && partExpected > 0);
      existing.partCount += 1;
      existing.name = cleanMergedSeasonName(existing.name ?? entry.name, tmdbSeason);
      if (entry.status === "RELEASING") {
        existing.status = "RELEASING";
      }
    }
  }

  const seasons: ResolvedTmdbSeason[] = [...grouped.values()]
    .filter((group) => group.episodeCount > 0 || group.season === resolvedInitialSeason)
    .sort((a, b) => a.season - b.season)
    .map((group) => ({
      season: group.season,
      episodeCount: group.episodeCount,
      name: group.name ?? `Saison ${group.season}`,
      ...(group.year ? { year: group.year } : {}),
      ...(group.status !== undefined ? { status: group.status } : {}),
      ...(group.hasExpected ? { expectedEpisodes: group.expectedEpisodes } : {}),
    }));

  const finalSeason =
    resolvedInitialSeason ??
    (directTmdbSeason && directTmdbSeason >= 1 ? directTmdbSeason : safeFallbackSeason);
  const finalEpisode =
    resolvedInitialSeason !== null ? resolvedInitialEpisode : safeDirectOffset + 1;

  return {
    initialSeason: finalSeason,
    initialEpisode: finalEpisode,
    seasons,
    source: "estimated",
  };
}

/**
 * Formats an official HeiwaStream embed URL per https://heiwastream.fr/docs/api-lecteur:
 * - Movie: `https://heiwastream.fr/embed/movie/{tmdb}?site=pk_...`
 * - TV:    `https://heiwastream.fr/embed/tv/{tmdb}/{season}/{episode}?site=pk_...` (non-padded integers; season 0 allowed for specials)
 */
export function buildHeiwaEmbedUrl(params: {
  origin: string;
  siteKey: string;
  tmdbId: number;
  type: "tv" | "movie";
  season?: number | undefined;
  episode?: number | undefined;
  lang?: HeiwaPlayerLang | undefined;
  colors?: boolean | undefined;
  hideInternalEpisodes?: boolean | undefined;
  seasonal?: boolean | undefined;
  room?: boolean | undefined;
  hide?: readonly string[] | undefined;
  startAtSeconds?: number | undefined;
}): string {
  const {
    origin,
    siteKey,
    tmdbId,
    type,
    season = 1,
    episode = 1,
    lang,
    colors,
    hideInternalEpisodes,
    seasonal,
    room,
    hide,
    startAtSeconds,
  } = params;

  const query = new URLSearchParams();
  if (siteKey) query.set("site", siteKey);
  if (lang) query.set("lang", lang);
  if (colors) query.set("colors", "1");
  if (hideInternalEpisodes) query.set("episodes", "0");
  if (seasonal === false) query.set("seasonal", "0");
  if (room === false) query.set("room", "0");
  if (hide && hide.length > 0) query.set("hide", hide.join(","));
  if (startAtSeconds && Number.isFinite(startAtSeconds) && startAtSeconds >= 5) {
    query.set("t", String(Math.floor(startAtSeconds)));
  }

  const qs = query.toString();
  const suffix = qs ? `?${qs}` : "";

  if (type === "movie") {
    return `${origin}/embed/movie/${tmdbId}${suffix}`;
  }
  const safeSeason = Math.max(0, Math.floor(Number.isFinite(season) ? season : 1));
  const safeEpisode = Math.max(1, Math.floor(Number.isFinite(episode) ? episode : 1));
  return `${origin}/embed/tv/${tmdbId}/${safeSeason}/${safeEpisode}${suffix}`;
}

/**
 * Computes episode numbers for a selected season safely.
 * When exact HeiwaStream API episodes are provided, returns ONLY those existing episode numbers
 * (preserving gaps and preventing clicks on non-existent episodes).
 */
export function buildEpisodeNumbers(
  episodeCount: number,
  currentEpisode = 1,
  exactEpisodes?: readonly HeiwaEpisodeDetail[] | undefined,
): number[] {
  if (exactEpisodes && exactEpisodes.length > 0) {
    const nums = exactEpisodes
      .map((ep) => Math.floor(Number(ep.episode) || 0))
      .filter((n) => n >= 1);
    if (nums.length > 0) {
      return [...new Set(nums)].sort((a, b) => a - b);
    }
  }
  const baseCount = Math.max(1, Math.floor(episodeCount) || 1);
  const effectiveMax = Math.min(2000, Math.max(baseCount, Math.floor(currentEpisode) || 1));
  return Array.from({ length: effectiveMax }, (_, idx) => idx + 1);
}

/**
 * Computes the cumulative Season 1 absolute episode number when a TV season > 1 fails with
 * `{ heiwa: "error" }` on a show whose TMDB entry actually groups all cours under Season 1
 * (e.g. Jujutsu Kaisen S2E1 -> S1E25 when S1 has 24 episodes).
 */
export function resolveCumulativeSeasonOneEpisode(
  seasons: readonly Pick<ResolvedTmdbSeason, "season" | "episodeCount">[],
  targetSeason: number,
  targetEpisode: number,
): number | null {
  if (targetSeason <= 1 || targetEpisode < 1) return null;
  let offset = 0;
  let foundEarlier = false;
  for (const s of seasons) {
    if (s.season >= 1 && s.season < targetSeason && s.episodeCount > 0) {
      offset += s.episodeCount;
      foundEarlier = true;
    }
  }
  if (!foundEarlier || offset <= 0) return null;
  return offset + targetEpisode;
}

export interface DisplayEpisode {
  /** 1-based episode number shown inside this display season. */
  displayEpisode: number;
  /** Real TMDB season number sent to HeiwaStream (`/embed/tv/{tmdb}/{tmdbSeason}/{tmdbEpisode}`). */
  tmdbSeason: number;
  /** Real TMDB episode number sent to HeiwaStream. */
  tmdbEpisode: number;
  title?: string | null | undefined;
  overview?: string | null | undefined;
  thumbnail?: string | null | undefined;
  runtime?: number | null | undefined;
  airDate?: string | null | undefined;
  languages?: string[] | undefined;
}

export interface DisplaySeason {
  /** Real broadcast season number shown to the user (1, 2, 3... or 0 for Specials). */
  displaySeason: number;
  name: string;
  year?: number | undefined;
  episodeCount: number;
  thumbnail?: string | null | undefined;
  anilistId?: number | null | undefined;
  episodes: DisplayEpisode[];
}

export interface EpisodeRichMetaInput {
  episodeNumber: number;
  tvdbSeasonNumber?: number | undefined;
  tvdbEpisodeNumber?: number | undefined;
  absoluteEpisodeNumber?: number | undefined;
  titleFr?: string | null | undefined;
  titleEn?: string | null | undefined;
  overview?: string | null | undefined;
  thumbnail?: string | null | undefined;
  runtime?: number | null | undefined;
  airDate?: string | null | undefined;
}

export interface TmdbRichMetaInput {
  tmdbSeason: number;
  tmdbEpisode: number;
  titleFr?: string | null | undefined;
  overview?: string | null | undefined;
  thumbnail?: string | null | undefined;
  runtime?: number | null | undefined;
  airDate?: string | null | undefined;
}

const SPLIT_COUR_PATTERN =
  /\b(?:part|cour)\s*(?:[2-9]|ii|iii)\b|\b(?:2nd|3rd|second|third)\s+cour\b/i;
const EXPLICIT_NEW_SEASON_PATTERN =
  /\b(?:season\s*[2-9]\d*|[2-9](?:nd|rd|th)\s*season|saison\s*[2-9]\d*)\b/i;

function shouldMergeWithPreviousDisplaySeason(params: {
  prev: {
    tmdbSeason: number;
    year?: number | undefined;
    tvdbSeason?: number | undefined;
    name?: string | undefined;
  };
  next: {
    tmdbSeason: number;
    year?: number | undefined;
    tvdbSeason?: number | undefined;
    name?: string | undefined;
  };
}): boolean {
  const { prev, next } = params;
  // Different TMDB seasons are always distinct display seasons
  if (prev.tmdbSeason !== next.tmdbSeason) return false;

  const nextName = next.name ?? "";
  // Explicit Part 2 / Cour 2 always merges into the same display season (e.g. AoT S3 Part 2, SPY x FAMILY Part 2)
  if (SPLIT_COUR_PATTERN.test(nextName)) return true;

  // When TVDB season numbers are known for both entries (via AniZip), trust TVDB strictly:
  // - Frieren S1 (tvdb=1) vs S2 (tvdb=2) -> separate
  // - Jujutsu Kaisen S1 (tvdb=1) vs S2 (tvdb=2) -> separate
  // - SPY x FAMILY Part 1 (tvdb=1) vs Part 2 (tvdb=1) -> merged
  if (prev.tvdbSeason && next.tvdbSeason) {
    return prev.tvdbSeason === next.tvdbSeason;
  }

  // Explicit "Season 2" / "Season 3" / "2nd Season" title -> separate display season
  if (EXPLICIT_NEW_SEASON_PATTERN.test(nextName)) return false;

  // Multi-year gap without Part/Cour marker -> separate season
  if (prev.year && next.year && next.year - prev.year >= 2) return false;

  return true;
}

/**
 * Builds user-facing display seasons (e.g. Frieren Saison 1 [28 ép.] + Saison 2 [10 ép.])
 * where every episode carries its exact TMDB player coordinates `(tmdbSeason, tmdbEpisode)`,
 * enriched with TMDB `fr-FR` titles/stills, AniZip TVDB stills/runtimes, and HeiwaStream API v1 availability.
 */
export function buildDisplaySeasons(params: {
  aniListSeasons?: readonly AniListSeasonInput[] | undefined;
  resolvedTmdbSeasons: readonly ResolvedTmdbSeason[];
  lookupSeason: (anilistId: number) => number | undefined;
  lookupEpisodeOffset?: ((anilistId: number) => number | undefined) | undefined;
  aniZipByAniList?: ReadonlyMap<number, ReadonlyMap<number, EpisodeRichMetaInput>> | undefined;
  tmdbEpisodesFr?: ReadonlyMap<string, TmdbRichMetaInput> | undefined;
  heiwaApiSeasons?: readonly HeiwaApiSeasonInput[] | undefined;
}): DisplaySeason[] {
  const {
    aniListSeasons,
    resolvedTmdbSeasons,
    lookupSeason,
    lookupEpisodeOffset,
    aniZipByAniList,
    tmdbEpisodesFr,
    heiwaApiSeasons,
  } = params;

  // Build lookup of exact available HeiwaStream API v1 episodes when present
  const heiwaApiMap = new Map<
    string,
    {
      title?: string | null | undefined;
      languages?: string[] | undefined;
      airDate?: string | null | undefined;
    }
  >();
  if (heiwaApiSeasons && heiwaApiSeasons.length > 0) {
    for (const s of heiwaApiSeasons) {
      for (const ep of s.episodes) {
        heiwaApiMap.set(`${s.season}:${ep.episode}`, {
          title: ep.title ?? null,
          languages: ep.languages,
          airDate: ep.air_date ?? null,
        });
      }
    }
  }
  const hasHeiwaApiFilter = heiwaApiMap.size > 0;

  const enrichEpisode = (
    displayEpisode: number,
    tmdbSeason: number,
    tmdbEpisode: number,
    anizipEp?: EpisodeRichMetaInput | undefined,
  ): DisplayEpisode => {
    const tmdbKey = `${tmdbSeason}:${tmdbEpisode}`;
    const tmdbMeta = tmdbEpisodesFr?.get(tmdbKey);
    const apiMeta = heiwaApiMap.get(tmdbKey);
    const overview = tmdbMeta?.overview ?? anizipEp?.overview ?? null;
    return {
      displayEpisode,
      tmdbSeason,
      tmdbEpisode,
      title: tmdbMeta?.titleFr ?? anizipEp?.titleFr ?? apiMeta?.title ?? anizipEp?.titleEn ?? null,
      ...(overview ? { overview } : {}),
      thumbnail: tmdbMeta?.thumbnail ?? anizipEp?.thumbnail ?? null,
      runtime: tmdbMeta?.runtime ?? anizipEp?.runtime ?? null,
      airDate: tmdbMeta?.airDate ?? anizipEp?.airDate ?? apiMeta?.airDate ?? null,
      ...(apiMeta?.languages?.length ? { languages: apiMeta.languages } : {}),
    };
  };

  // Fallback when no AniList season breakdown was provided: mirror resolved TMDB seasons 1:1
  if (!aniListSeasons || aniListSeasons.length === 0) {
    return resolvedTmdbSeasons
      .map((s) => {
        const epNums = buildEpisodeNumbers(s.episodeCount, 1, s.episodes);
        const episodes = epNums
          .filter((epNum) => !hasHeiwaApiFilter || heiwaApiMap.has(`${s.season}:${epNum}`))
          .map((epNum, idx) => enrichEpisode(idx + 1, s.season, epNum, undefined));
        const firstThumb = episodes.find((e) => e.thumbnail)?.thumbnail ?? null;
        return {
          displaySeason: s.season,
          name: s.season === 0 ? "Spéciaux" : `Saison ${s.season}`,
          ...(s.year ? { year: s.year } : {}),
          episodeCount: episodes.length,
          thumbnail: firstThumb,
          anilistId: s.anilistId ?? null,
          episodes,
        };
      })
      .filter((s) => s.episodes.length > 0);
  }

  const ordered = [...aniListSeasons].sort((a, b) => a.season - b.season);

  // Map every AniList node to its TMDB season & offset, reconciling JJK-style Fribb gaps
  const rawMapped = ordered.map((entry) => {
    const fribbSeason =
      entry.anilistId && entry.anilistId > 0 ? lookupSeason(entry.anilistId) : undefined;
    const fribbOffset =
      entry.anilistId && entry.anilistId > 0 ? lookupEpisodeOffset?.(entry.anilistId) : undefined;
    const tmdbSeason =
      fribbSeason && Number.isSafeInteger(fribbSeason) && fribbSeason >= 1
        ? fribbSeason
        : Math.max(1, Math.floor(entry.season) || 1);
    const episodeOffset =
      fribbOffset && Number.isSafeInteger(fribbOffset) && fribbOffset > 0 ? fribbOffset : 0;
    const anizipEps = entry.anilistId ? aniZipByAniList?.get(entry.anilistId) : undefined;
    const firstAnizipEp = anizipEps?.get(1);
    return {
      entry,
      tmdbSeason,
      episodeOffset,
      anizipEps,
      tvdbSeason: firstAnizipEp?.tvdbSeasonNumber,
    };
  });

  const mappedEntries = reconcileSeasonOneGaps(rawMapped);

  // Track cumulative TMDB episode offset per TMDB season
  const tmdbRunningCount = new Map<number, number>();
  const groups: Array<{
    displaySeason: number;
    tmdbSeason: number;
    year?: number | undefined;
    tvdbSeason?: number | undefined;
    name?: string | undefined;
    anilistId?: number | null | undefined;
    episodes: DisplayEpisode[];
  }> = [];

  const coveredTmdbKeys = new Set<string>();

  for (const item of mappedEntries) {
    const count = effectiveEpisodeCount(item.entry);
    if (count <= 0) continue;

    const priorInTmdbSeason = tmdbRunningCount.get(item.tmdbSeason) ?? 0;
    // Also check AniZip's absoluteEpisodeNumber for TMDB Season 1 when Fribb lacked an explicit offset
    const anizipFirstAbs = item.anizipEps?.get(1)?.absoluteEpisodeNumber;
    const inferredOffset =
      item.episodeOffset > 0
        ? item.episodeOffset
        : item.tmdbSeason === 1 && anizipFirstAbs && anizipFirstAbs > priorInTmdbSeason + 1
          ? anizipFirstAbs - 1
          : priorInTmdbSeason;
    const startOffset = Math.max(0, inferredOffset);
    tmdbRunningCount.set(item.tmdbSeason, Math.max(priorInTmdbSeason + count, startOffset + count));

    const prevGroup = groups[groups.length - 1];
    const mergeIntoPrev =
      prevGroup != null &&
      shouldMergeWithPreviousDisplaySeason({
        prev: {
          tmdbSeason: prevGroup.tmdbSeason,
          year: prevGroup.year,
          tvdbSeason: prevGroup.tvdbSeason,
          name: prevGroup.name,
        },
        next: {
          tmdbSeason: item.tmdbSeason,
          year: item.entry.year,
          tvdbSeason: item.tvdbSeason,
          name: item.entry.name,
        },
      });

    let targetGroup = prevGroup;
    if (!mergeIntoPrev || !targetGroup) {
      targetGroup = {
        displaySeason: groups.length + 1,
        tmdbSeason: item.tmdbSeason,
        year: item.entry.year,
        tvdbSeason: item.tvdbSeason,
        name: item.entry.name,
        anilistId: item.entry.anilistId ?? null,
        episodes: [],
      };
      groups.push(targetGroup);
    }

    for (let localEp = 1; localEp <= count; localEp += 1) {
      const tmdbEpisode = startOffset + localEp;
      const tmdbKey = `${item.tmdbSeason}:${tmdbEpisode}`;
      if (coveredTmdbKeys.has(tmdbKey)) continue;
      if (hasHeiwaApiFilter && !heiwaApiMap.has(tmdbKey)) continue;

      coveredTmdbKeys.add(tmdbKey);
      const displayEpisode = targetGroup.episodes.length + 1;
      const anizipEp = item.anizipEps?.get(localEp);
      targetGroup.episodes.push(
        enrichEpisode(displayEpisode, item.tmdbSeason, tmdbEpisode, anizipEp),
      );
    }
  }

  const displaySeasons: DisplaySeason[] = groups
    .filter((g) => g.episodes.length > 0)
    .map((g, idx) => {
      const seasonNum = idx + 1;
      const firstThumb = g.episodes.find((e) => e.thumbnail)?.thumbnail ?? null;
      return {
        displaySeason: seasonNum,
        name: `Saison ${seasonNum}`,
        ...(g.year ? { year: g.year } : {}),
        episodeCount: g.episodes.length,
        thumbnail: firstThumb,
        anilistId: g.anilistId ?? null,
        episodes: g.episodes,
      };
    });

  // Append any extra seasons from HeiwaStream API v1 not covered by AniList (e.g. Season 0 Specials)
  if (heiwaApiSeasons && heiwaApiSeasons.length > 0) {
    for (const apiSeason of heiwaApiSeasons) {
      const uncovered = apiSeason.episodes
        .filter((ep) => !coveredTmdbKeys.has(`${apiSeason.season}:${ep.episode}`))
        .sort((a, b) => a.episode - b.episode);
      if (uncovered.length === 0) continue;

      if (apiSeason.season === 0) {
        const specials = uncovered.map((ep, idx) =>
          enrichEpisode(idx + 1, 0, ep.episode, undefined),
        );
        displaySeasons.push({
          displaySeason: 0,
          name: "Spéciaux",
          episodeCount: specials.length,
          thumbnail: specials.find((e) => e.thumbnail)?.thumbnail ?? null,
          anilistId: apiSeason.anilist ?? null,
          episodes: specials,
        });
      } else {
        const nextSeasonNum = displaySeasons.filter((s) => s.displaySeason >= 1).length + 1;
        const extraEps = uncovered.map((ep, idx) =>
          enrichEpisode(idx + 1, apiSeason.season, ep.episode, undefined),
        );
        displaySeasons.push({
          displaySeason: nextSeasonNum,
          name: `Saison ${nextSeasonNum}`,
          episodeCount: extraEps.length,
          thumbnail: extraEps.find((e) => e.thumbnail)?.thumbnail ?? null,
          anilistId: apiSeason.anilist ?? null,
          episodes: extraEps,
        });
      }
    }
  }

  return displaySeasons;
}

/**
 * Maps a raw TMDB player `(tmdbSeason, tmdbEpisode)` back to its user-facing
 * `(displaySeason, displayEpisode)` (e.g. Frieren TMDB S1E29 -> Display Saison 2 · Ép. 1).
 */
export function findDisplayTargetForTmdb(
  displaySeasons: readonly DisplaySeason[],
  tmdbSeason: number,
  tmdbEpisode: number,
): { displaySeason: number; displayEpisode: number; episode: DisplayEpisode } | null {
  for (const season of displaySeasons) {
    const match = season.episodes.find(
      (ep) => ep.tmdbSeason === tmdbSeason && ep.tmdbEpisode === tmdbEpisode,
    );
    if (match) {
      return {
        displaySeason: season.displaySeason,
        displayEpisode: match.displayEpisode,
        episode: match,
      };
    }
  }
  return null;
}

/**
 * Maps a user-facing `(displaySeason, displayEpisode)` to the exact TMDB coordinates
 * required by HeiwaStream (`/embed/tv/{tmdb}/{tmdbSeason}/{tmdbEpisode}`).
 */
export function findTmdbTargetForDisplay(
  displaySeasons: readonly DisplaySeason[],
  displaySeason: number,
  displayEpisode: number,
): { tmdbSeason: number; tmdbEpisode: number; episode: DisplayEpisode } | null {
  const season = displaySeasons.find((s) => s.displaySeason === displaySeason);
  if (!season) return null;
  const match = season.episodes.find((ep) => ep.displayEpisode === displayEpisode);
  if (!match) return null;
  return {
    tmdbSeason: match.tmdbSeason,
    tmdbEpisode: match.tmdbEpisode,
    episode: match,
  };
}
