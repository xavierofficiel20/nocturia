import type { Media } from "@/lib/anilist";

export type CoreNavId = "accueil" | "catalogue" | "ma-liste";

export interface CoreNavItem {
  id: CoreNavId;
  label: string;
  to: "/" | "/catalogue" | "/ma-liste";
  exact: boolean;
}

export const CORE_PRIMARY_NAV: readonly CoreNavItem[] = [
  { id: "accueil", label: "Accueil", to: "/", exact: true },
  { id: "catalogue", label: "Catalogue", to: "/catalogue", exact: false },
  { id: "ma-liste", label: "Ma Liste", to: "/ma-liste", exact: false },
] as const;

export interface PausedFeatureInfo {
  path: string;
  title: string;
  description: string;
}

export const PAUSED_FEATURES: readonly PausedFeatureInfo[] = [
  {
    path: "/communaute",
    title: "Communauté",
    description:
      "L'espace communauté et actualités est mis en pause temporairement pour alléger Nocturia.",
  },
  {
    path: "/populaires",
    title: "Classements populaires",
    description:
      "Les classements dédiés sont temporairement regroupés dans l'Accueil et le Catalogue.",
  },
  {
    path: "/saison",
    title: "Saison & Calendrier",
    description:
      "La page saison est en pause temporaire. Retrouve les diffusions en cours directement sur l'Accueil et le Catalogue.",
  },
  {
    path: "/jeux",
    title: "Mini-Jeux",
    description: "L'espace mini-jeux est temporairement mis en pause pour garder le site fluide.",
  },
  {
    path: "/ia",
    title: "Assistant IA",
    description:
      "L'assistant IA est temporairement désactivé afin de concentrer Nocturia sur le visionnage et le catalogue.",
  },
  {
    path: "/outils",
    title: "Atelier & Outils",
    description:
      "L'atelier et ses outils annexes sont mis en pause temporairement dans cette version allégée.",
  },
] as const;

export const PAUSED_FEATURE_PATHS = new Set<string>(PAUSED_FEATURES.map((f) => f.path));

export function isPausedFeatureRoute(pathname: string): boolean {
  const normalized = pathname.trim().replace(/\/+$/, "") || "/";
  for (const paused of PAUSED_FEATURE_PATHS) {
    if (normalized === paused || normalized.startsWith(`${paused}/`)) {
      return true;
    }
  }
  return false;
}

export function getPausedFeatureInfo(pathname: string): PausedFeatureInfo | null {
  const normalized = pathname.trim().replace(/\/+$/, "") || "/";
  return (
    PAUSED_FEATURES.find(
      (item) => normalized === item.path || normalized.startsWith(`${item.path}/`),
    ) ?? null
  );
}

export type HomeFeedTab = "trending" | "airing" | "top" | "movies";

export interface HomeMediaPools {
  trending: readonly Media[];
  season: readonly Media[];
  popular: readonly Media[];
  top: readonly Media[];
}

function dedupeById(items: readonly Media[]): Media[] {
  const seen = new Set<number>();
  const out: Media[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/**
 * Pure feed selector powering the blended Aniraku/Watanuki home showcase grid.
 */
export function selectHomeFeedItems(tab: HomeFeedTab, pools: HomeMediaPools, limit = 12): Media[] {
  const safeLimit = Math.max(1, limit);
  switch (tab) {
    case "airing": {
      const primary = pools.season.length > 0 ? pools.season : pools.trending;
      return dedupeById(primary).slice(0, safeLimit);
    }
    case "top": {
      const primary = pools.top.length > 0 ? pools.top : pools.popular;
      return dedupeById(primary).slice(0, safeLimit);
    }
    case "movies": {
      const combined = dedupeById([
        ...pools.trending,
        ...pools.popular,
        ...pools.top,
        ...pools.season,
      ]);
      const movies = combined.filter((m) => m.format === "MOVIE");
      return (movies.length > 0 ? movies : combined).slice(0, safeLimit);
    }
    case "trending":
    default: {
      const combined = dedupeById([...pools.trending, ...pools.popular]);
      return combined.slice(0, safeLimit);
    }
  }
}

export type TopTenTab = "week" | "alltime";

/**
 * Pure selector powering the Watanuki-inspired Top 10 right rail on Home.
 */
export function selectTopTenList(tab: TopTenTab, pools: HomeMediaPools, limit = 10): Media[] {
  const safeLimit = Math.max(1, limit);
  if (tab === "alltime") {
    const ordered = dedupeById([...pools.top, ...pools.popular]);
    return ordered.slice(0, safeLimit);
  }
  const ordered = dedupeById([...pools.trending, ...pools.season, ...pools.popular]);
  return ordered.slice(0, safeLimit);
}

/**
 * Filters out slash command entries targeting temporarily paused routes.
 */
export function filterActiveRouteItems<T extends { routeTo?: string | undefined }>(
  items: readonly T[],
): T[] {
  return items.filter((item) => !item.routeTo || !isPausedFeatureRoute(item.routeTo));
}
