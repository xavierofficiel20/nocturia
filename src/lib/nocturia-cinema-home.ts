import type { Media } from "./anilist";
import { extractFranchiseKeys, isSequelSeasonEntry } from "./catalog-dedup";
import type { HomeMediaPools } from "./nocturia-simplified";

export interface CinemaHomeSections {
  heroSlides: Media[];
  trendingRow: Media[];
  spotlight: Media | null;
  airingRow: Media[];
  classicsRow: Media[];
  moviesRow: Media[];
}

interface UsedFranchiseTracker {
  ids: Set<number>;
  keys: Set<string>;
}

const FRANCHISE_LINK_TYPES = new Set(["PREQUEL", "SEQUEL", "PARENT", "SUMMARY", "COMPILATION"]);

function hasUsedFranchise(item: Media, used: UsedFranchiseTracker): boolean {
  if (used.ids.has(item.id)) return true;

  for (const edge of item.catalogRelations?.edges ?? []) {
    if (FRANCHISE_LINK_TYPES.has(edge.relationType) && used.ids.has(edge.node.id)) {
      return true;
    }
  }

  for (const key of extractFranchiseKeys(item)) {
    if (used.keys.has(key)) return true;
  }

  return false;
}

function markUsedFranchise(item: Media, used: UsedFranchiseTracker): void {
  used.ids.add(item.id);
  for (const edge of item.catalogRelations?.edges ?? []) {
    if (FRANCHISE_LINK_TYPES.has(edge.relationType)) {
      used.ids.add(edge.node.id);
    }
  }
  for (const key of extractFranchiseKeys(item)) {
    used.keys.add(key);
  }
}

function takeUnique(
  candidates: readonly Media[],
  used: UsedFranchiseTracker,
  limit: number,
  predicate?: (m: Media) => boolean,
): Media[] {
  const out: Media[] = [];
  for (const item of candidates) {
    if (out.length >= limit) break;
    if (isSequelSeasonEntry(item)) continue;
    if (hasUsedFranchise(item, used)) continue;
    if (predicate && !predicate(item)) continue;
    markUsedFranchise(item, used);
    out.push(item);
  }
  return out;
}

function hasEpisodeStill(media: Media): boolean {
  return Boolean(media.streamingEpisodes?.some((ep) => Boolean(ep?.thumbnail)));
}

/**
 * Curates the cinema Home page into distinct, non-repeating editorial sections.
 * Guarantees zero duplicate anime IDs, zero duplicate franchises, and zero Season 2/3
 * sequel entries across Hero, Spotlight, and discovery rails.
 */
export function buildCinemaHomeSections(pools: HomeMediaPools): CinemaHomeSections {
  const used: UsedFranchiseTracker = {
    ids: new Set<number>(),
    keys: new Set<string>(),
  };

  // 1. Full-bleed Cinema Hero (prefer trending root entries with episode stills/trailers/banners)
  const heroPool = [...pools.trending, ...pools.season, ...pools.popular];
  const heroWithTrailerAndScene = takeUnique(
    heroPool,
    used,
    5,
    (m) => Boolean(m.trailer?.id) && (hasEpisodeStill(m) || Boolean(m.bannerImage)),
  );
  const heroWithScene =
    heroWithTrailerAndScene.length >= 5
      ? heroWithTrailerAndScene
      : [
          ...heroWithTrailerAndScene,
          ...takeUnique(
            heroPool,
            used,
            5 - heroWithTrailerAndScene.length,
            (m) => hasEpisodeStill(m) || Boolean(m.bannerImage),
          ),
        ];
  const heroSlides =
    heroWithScene.length >= 5
      ? heroWithScene
      : [...heroWithScene, ...takeUnique(heroPool, used, 5 - heroWithScene.length)];

  // 2. Mid-page asymmetric Cinema Spotlight (high-score acclaim with wide art, distinct from Hero)
  const spotlightCandidates = [...pools.top, ...pools.popular, ...pools.season, ...pools.trending];
  const spotlightWithBanner = takeUnique(
    spotlightCandidates,
    used,
    1,
    (m) => (hasEpisodeStill(m) || Boolean(m.bannerImage)) && (m.averageScore ?? 0) >= 75,
  );
  const spotlight = spotlightWithBanner[0] ?? takeUnique(spotlightCandidates, used, 1)[0] ?? null;

  // 3. "À la une cette semaine" (trending + popular not already featured)
  const trendingRow = takeUnique([...pools.trending, ...pools.popular], used, 12);

  // 4. "En diffusion cette saison" (seasonal releases not already shown)
  const airingRow = takeUnique([...pools.season, ...pools.trending], used, 12);

  // 5. "Films d'animation" (16:9 cinema movie rail)
  const allCombined = [...pools.top, ...pools.popular, ...pools.trending, ...pools.season];
  const moviesRow = takeUnique(allCombined, used, 8, (m) => m.format === "MOVIE");

  // 6. "Incontournables & mieux notés" (acclaimed top-rated shows not already shown)
  const classicsRow = takeUnique([...pools.top, ...pools.popular], used, 12);

  return {
    heroSlides,
    trendingRow,
    spotlight,
    airingRow,
    classicsRow,
    moviesRow,
  };
}
