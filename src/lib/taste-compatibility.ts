export const MAX_PINNED_FAVORITES = 5;

export interface TasteEntry {
  animeId: number;
  title: string;
  coverImage: string | null;
  status: string;
  isFavorite: boolean;
  episode?: number;
}

export interface TasteMatchTier {
  id: "soulmates" | "close" | "compatible" | "emerging" | "complementary" | "insufficient";
  label: string;
  tone: "emerald" | "violet" | "sky" | "amber" | "neutral";
}

export interface TasteCompatibilityResult {
  /** Pourcentage 0..100, ou null si une des deux listes est vide */
  score: number | null;
  tier: TasteMatchTier;
  sharedCount: number;
  sharedFavoritesCount: number;
  viewerCount: number;
  memberCount: number;
  sharedAnimes: TasteEntry[];
  /** Animés appréciés par le membre que le visiteur n'a pas encore dans sa liste */
  uniqueMemberPicks: TasteEntry[];
  summary: string;
}

function deduplicateByAnimeId(entries: readonly TasteEntry[]): TasteEntry[] {
  const map = new Map<number, TasteEntry>();
  for (const item of entries) {
    if (!Number.isSafeInteger(item.animeId) || item.animeId <= 0) continue;
    const existing = map.get(item.animeId);
    if (!existing || (!existing.isFavorite && item.isFavorite)) {
      map.set(item.animeId, item);
    }
  }
  return Array.from(map.values());
}

export function resolveTasteMatchTier(score: number | null): TasteMatchTier {
  if (score === null) {
    return {
      id: "insufficient",
      label: "Comparaison indisponible",
      tone: "neutral",
    };
  }
  if (score >= 80) {
    return {
      id: "soulmates",
      label: "Âmes sœurs animé",
      tone: "emerald",
    };
  }
  if (score >= 60) {
    return {
      id: "close",
      label: "Goûts très proches",
      tone: "violet",
    };
  }
  if (score >= 35) {
    return {
      id: "compatible",
      label: "Bons atomes crochus",
      tone: "sky",
    };
  }
  if (score >= 1) {
    return {
      id: "emerging",
      label: "Quelques classiques partagés",
      tone: "amber",
    };
  }
  return {
    id: "complementary",
    label: "Univers complémentaires",
    tone: "neutral",
  };
}

/**
 * Calcule un score de compatibilité de goûts entre la liste du visiteur et celle d'un membre.
 * Combine le coefficient de chevauchement (Szymkiewicz–Simpson) et Dice pour rester juste
 * même lorsque les deux listes ont des tailles différentes, puis ajoute un léger bonus
 * pour les favoris communs et les statuts identiques.
 */
export function computeTasteCompatibility(
  viewerList: readonly TasteEntry[],
  memberList: readonly TasteEntry[],
): TasteCompatibilityResult {
  const viewer = deduplicateByAnimeId(viewerList);
  const member = deduplicateByAnimeId(memberList);

  const memberSorted = [...member].sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      (b.episode ?? 0) - (a.episode ?? 0) ||
      a.title.localeCompare(b.title, "fr"),
  );

  if (viewer.length === 0 || member.length === 0) {
    return {
      score: null,
      tier: resolveTasteMatchTier(null),
      sharedCount: 0,
      sharedFavoritesCount: 0,
      viewerCount: viewer.length,
      memberCount: member.length,
      sharedAnimes: [],
      uniqueMemberPicks: memberSorted.slice(0, 4),
      summary:
        viewer.length === 0
          ? "Ajoute quelques animés dans Ma Liste pour découvrir votre compatibilité."
          : "Ce membre n'a pas encore ajouté d'animés publics à sa liste.",
    };
  }

  const viewerById = new Map<number, TasteEntry>();
  for (const item of viewer) {
    viewerById.set(item.animeId, item);
  }

  const sharedPairs: Array<{ viewer: TasteEntry; member: TasteEntry }> = [];
  const uniqueMember: TasteEntry[] = [];

  for (const item of memberSorted) {
    const match = viewerById.get(item.animeId);
    if (match) {
      sharedPairs.push({ viewer: match, member: item });
    } else {
      uniqueMember.push(item);
    }
  }

  const sharedCount = sharedPairs.length;
  const sharedFavoritesCount = sharedPairs.filter(
    (pair) => pair.viewer.isFavorite && pair.member.isFavorite,
  ).length;
  const sharedStatusCount = sharedPairs.filter(
    (pair) => pair.viewer.status && pair.viewer.status === pair.member.status,
  ).length;

  const sharedAnimes = sharedPairs
    .sort((a, b) => {
      const aBothFav = Number(a.viewer.isFavorite && a.member.isFavorite);
      const bBothFav = Number(b.viewer.isFavorite && b.member.isFavorite);
      if (bBothFav !== aBothFav) return bBothFav - aBothFav;
      const aAnyFav = Number(a.viewer.isFavorite || a.member.isFavorite);
      const bAnyFav = Number(b.viewer.isFavorite || b.member.isFavorite);
      if (bAnyFav !== aAnyFav) return bAnyFav - aAnyFav;
      return (b.member.episode ?? 0) - (a.member.episode ?? 0);
    })
    .map((pair) => ({
      ...pair.member,
      isFavorite: pair.viewer.isFavorite && pair.member.isFavorite,
    }));

  if (sharedCount === 0) {
    return {
      score: 0,
      tier: resolveTasteMatchTier(0),
      sharedCount: 0,
      sharedFavoritesCount: 0,
      viewerCount: viewer.length,
      memberCount: member.length,
      sharedAnimes: [],
      uniqueMemberPicks: uniqueMember.slice(0, 4),
      summary: "Aucun animé en commun pour l'instant — idéal pour découvrir de nouvelles pépites.",
    };
  }

  const minSize = Math.min(viewer.length, member.length);
  const overlapCoeff = sharedCount / minSize;
  const diceCoeff = (2 * sharedCount) / (viewer.length + member.length);

  // Pondération 65 % chevauchement + 35 % Dice : évite de pénaliser injustement un membre
  // qui possède une très grande liste face à un visiteur plus récent.
  const baseRatio = overlapCoeff * 0.65 + diceCoeff * 0.35;
  const favoriteBonus = (sharedFavoritesCount / sharedCount) * 10;
  const statusBonus = (sharedStatusCount / sharedCount) * 4;

  const score = Math.max(
    1,
    Math.min(100, Math.round(baseRatio * 90 + favoriteBonus + statusBonus)),
  );
  const tier = resolveTasteMatchTier(score);

  const sharedLabel = sharedCount === 1 ? "1 animé en commun" : `${sharedCount} animés en commun`;
  const favSuffix =
    sharedFavoritesCount > 0
      ? ` dont ${sharedFavoritesCount} coup${sharedFavoritesCount > 1 ? "s" : ""} de cœur partagé${sharedFavoritesCount > 1 ? "s" : ""}`
      : "";

  return {
    score,
    tier,
    sharedCount,
    sharedFavoritesCount,
    viewerCount: viewer.length,
    memberCount: member.length,
    sharedAnimes,
    uniqueMemberPicks: uniqueMember.slice(0, 4),
    summary: `${sharedLabel}${favSuffix}.`,
  };
}

/**
 * Résout le Top 5 favoris épinglés d'un profil en conservant l'ordre choisi par le membre.
 * Si le membre n'a pas encore épinglé manuellement, complète optionnellement avec ses favoris.
 */
export function resolvePinnedTopFive<T extends TasteEntry>(
  pinnedIds: readonly number[],
  watchList: readonly T[],
  options?: { fallbackToFavorites?: boolean },
): T[] {
  const byId = new Map<number, T>();
  for (const item of watchList) {
    if (!byId.has(item.animeId)) {
      byId.set(item.animeId, item);
    }
  }

  const resolved: T[] = [];
  const used = new Set<number>();

  for (const rawId of pinnedIds) {
    if (resolved.length >= MAX_PINNED_FAVORITES) break;
    if (!Number.isSafeInteger(rawId) || rawId <= 0 || used.has(rawId)) continue;
    const found = byId.get(rawId);
    if (found) {
      resolved.push(found);
      used.add(rawId);
    }
  }

  if (options?.fallbackToFavorites && resolved.length < MAX_PINNED_FAVORITES) {
    const favorites = watchList
      .filter((item) => item.isFavorite && !used.has(item.animeId))
      .sort((a, b) => (b.episode ?? 0) - (a.episode ?? 0));
    for (const fav of favorites) {
      if (resolved.length >= MAX_PINNED_FAVORITES) break;
      resolved.push(fav);
      used.add(fav.animeId);
    }
  }

  return resolved;
}
