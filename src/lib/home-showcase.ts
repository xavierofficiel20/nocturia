import type { Media } from "./anilist";

export interface CoverflowSlot {
  offset: number;
  visible: boolean;
  translateX: number;
  scale: number;
  rotateY: number;
  opacity: number;
  zIndex: number;
}

export interface TiltPointerState {
  rotateX: number;
  rotateY: number;
  pointerX: number;
  pointerY: number;
  angleDeg: number;
}

/**
 * Safely wraps an integer index into [0, length - 1].
 */
export function wrapIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

/**
 * Computes shortest signed cyclic distance from activeIndex to itemIndex.
 */
export function signedCyclicOffset(itemIndex: number, activeIndex: number, total: number): number {
  if (total <= 0) return 0;
  const raw = wrapIndex(itemIndex - activeIndex, total);
  return raw > total / 2 ? raw - total : raw;
}

/**
 * Computes 3D Coverflow positioning for an item relative to the active centered card.
 */
export function computeCoverflowSlot(
  itemIndex: number,
  activeIndex: number,
  total: number,
  maxVisibleSide = 3,
): CoverflowSlot {
  const offset = signedCyclicOffset(itemIndex, activeIndex, total);
  const abs = Math.abs(offset);
  const visible = abs <= maxVisibleSide;

  if (offset === 0) {
    return {
      offset: 0,
      visible: true,
      translateX: 0,
      scale: 1,
      rotateY: 0,
      opacity: 1,
      zIndex: 30,
    };
  }

  const sign = offset > 0 ? 1 : -1;
  // Tight horizontal packing with gentle perspective falloff
  const translateX = sign * (175 + (abs - 1) * 128);
  const scale = Math.max(0.68, 0.86 - (abs - 1) * 0.08);
  const rotateY = -sign * Math.min(34, 22 + (abs - 1) * 6);
  const opacity = visible ? Math.max(0.28, 0.9 - (abs - 1) * 0.24) : 0;
  const zIndex = Math.max(1, 25 - abs * 5);

  return {
    offset,
    visible,
    translateX,
    scale,
    rotateY,
    opacity,
    zIndex,
  };
}

/**
 * Computes clamped 3D tilt angles, normalized spotlight percentages (0..100),
 * and conic foil angle from pointer position inside an element rect.
 */
export function computeTiltTransform(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxDeg = 10,
): TiltPointerState {
  const safeW = rect.width > 0 ? rect.width : 1;
  const safeH = rect.height > 0 ? rect.height : 1;
  const nx = Math.min(1, Math.max(0, (clientX - rect.left) / safeW));
  const ny = Math.min(1, Math.max(0, (clientY - rect.top) / safeH));

  const dx = nx - 0.5;
  const dy = ny - 0.5;

  const rotateY = Number((dx * maxDeg * 2).toFixed(2));
  const rotateX = Number((-dy * maxDeg * 2).toFixed(2));
  const angleDeg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);

  return {
    rotateX,
    rotateY,
    pointerX: Number((nx * 100).toFixed(1)),
    pointerY: Number((ny * 100).toFixed(1)),
    angleDeg,
  };
}

export interface AiringSlotItem {
  id: number;
  title: string;
  episode: number;
  timeUntilAiring: number;
  airingAt: number;
  score: number | null;
  genre: string;
  coverImage: string | null;
}

/**
 * Picks upcoming simulcast airing slots sorted soonest-first.
 */
export function selectUpcomingAiringSlots(pools: Media[], max = 6): AiringSlotItem[] {
  const seen = new Set<number>();
  const raw: AiringSlotItem[] = [];
  for (const media of pools) {
    if (!media || seen.has(media.id)) continue;
    const next = media.nextAiringEpisode;
    if (!next || next.timeUntilAiring == null || next.timeUntilAiring <= 0) continue;
    seen.add(media.id);
    raw.push({
      id: media.id,
      title: media.title.userPreferred || media.title.english || media.title.romaji || "Animé",
      episode: next.episode,
      timeUntilAiring: next.timeUntilAiring,
      airingAt: (next as { airingAt?: number | null }).airingAt ?? 0,
      score: media.averageScore,
      genre: media.genres[0] ?? "Anime",
      coverImage: media.coverImage.large ?? media.coverImage.extraLarge ?? null,
    });
  }
  raw.sort((a, b) => a.timeUntilAiring - b.timeUntilAiring);
  return raw.slice(0, max);
}

/**
 * Picks balanced, non-overlapping showcase slices for the redesigned Home sections.
 */
export function selectShowcaseSlices(input: {
  trending: Media[];
  season: Media[];
  popular: Media[];
  top: Media[];
}) {
  const heroReel = input.trending.slice(0, 5);
  const trendingFocus = input.trending.slice(0, 12);

  // Season Bento: deck takes 5 items, holo card takes highest-scored season pick (or top[0])
  const seasonSorted = [...input.season].sort(
    (a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0),
  );
  const holoFeature = seasonSorted[0] ?? input.top[0] ?? input.trending[0] ?? null;
  const deckPool = input.season.filter((m) => m.id !== holoFeature?.id).slice(0, 5);
  const deckItems = deckPool.length >= 3 ? deckPool : input.season.slice(0, 5);

  const popularShowcase = input.popular.slice(0, 8);
  const coverflowItems = (input.top.length >= 5 ? input.top : input.popular).slice(0, 9);

  // Additional Focus-Blur rows (Photo 2) for Season Simulcasts & Cult Classics
  const seasonFocus = input.season.slice(0, 12);
  const airingSlots = selectUpcomingAiringSlots([...input.season, ...input.trending], 6);

  return {
    heroReel,
    trendingFocus,
    seasonFocus,
    holoFeature,
    deckItems,
    popularShowcase,
    coverflowItems,
    airingSlots,
  };
}
