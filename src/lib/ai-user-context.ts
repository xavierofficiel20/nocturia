import type { ClientUserContext } from "./ai.insight.types";
import { getAllAnimeNotes } from "./anime-notes";
import { readExtras } from "./nocturia-extras";
import type { HistoryItem, NocturiaProfile, WatchListEntry } from "./profiles";

const LAST_VISIT_KEY = "nocturia.lastVisitAt.v1";
const SESSION_PREV_VISIT_KEY = "nocturia.sessionPrevVisitAt.v1";
export const AI_STARTER_PROMPT_KEY = "nocturia.ai.starter_prompt";

export function getTimeOfDay(): "matin" | "après-midi" | "soir" | "nuit" {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "matin";
  if (hour >= 12 && hour < 18) return "après-midi";
  if (hour >= 18 && hour < 23) return "soir";
  return "nuit";
}

/**
 * Enregistre la visite actuelle tout en conservant le timestamp de la visite précédente
 * pour la durée de la session afin que l'IA sache depuis combien de temps l'utilisateur
 * ne s'était pas connecté.
 */
export function trackAndReadLastVisit(): {
  previousVisitAt: number | null;
  daysSinceLastVisit: number | null;
} {
  if (typeof window === "undefined") {
    return { previousVisitAt: null, daysSinceLastVisit: null };
  }
  const now = Date.now();
  let previousVisitAt: number | null = null;

  try {
    const sessionCached = window.sessionStorage.getItem(SESSION_PREV_VISIT_KEY);
    if (sessionCached !== null) {
      const parsed = Number(sessionCached);
      previousVisitAt = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } else {
      const stored = window.localStorage.getItem(LAST_VISIT_KEY);
      const parsed = stored ? Number(stored) : NaN;
      if (Number.isFinite(parsed) && parsed > 0) {
        previousVisitAt = parsed;
        window.sessionStorage.setItem(SESSION_PREV_VISIT_KEY, String(parsed));
      } else {
        window.sessionStorage.setItem(SESSION_PREV_VISIT_KEY, "0");
      }
      window.localStorage.setItem(LAST_VISIT_KEY, String(now));
    }
  } catch {
    return { previousVisitAt: null, daysSinceLastVisit: null };
  }

  if (!previousVisitAt) {
    return { previousVisitAt: null, daysSinceLastVisit: null };
  }

  const diffMs = Math.max(0, now - previousVisitAt);
  const daysSinceLastVisit = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return { previousVisitAt, daysSinceLastVisit };
}

export function buildClientUserContext(options: {
  activeProfile?: NocturiaProfile | null;
  fallbackName?: string | null;
  watchList?: WatchListEntry[];
  watchHistory?: HistoryItem[];
  preferredLanguage?: string | null;
  theme?: string | null;
  currentPath?: string | null;
}): ClientUserContext {
  const { previousVisitAt, daysSinceLastVisit } = trackAndReadLastVisit();
  const extras = readExtras();
  const notesMap = getAllAnimeNotes();

  const notes = Object.entries(notesMap)
    .map(([animeId, entry]) => ({
      animeId: Number(animeId),
      rating: entry.rating,
      note: entry.note.slice(0, 240),
    }))
    .filter((entry) => Number.isFinite(entry.animeId) && entry.animeId > 0)
    .slice(0, 40);

  return {
    profileName: options.activeProfile?.name ?? options.fallbackName ?? null,
    lastVisitAt: previousVisitAt,
    daysSinceLastVisit,
    currentPath: options.currentPath ?? null,
    timeOfDay: getTimeOfDay(),
    preferredLanguage: options.preferredLanguage ?? null,
    theme: options.theme ?? null,
    streakDays: extras.streakDays,
    bestStreakDays: extras.bestStreakDays,
    yearlyGoalEpisodes: extras.yearlyGoalEpisodes,
    arcade: {
      totalXp: extras.gameStats.totalXp,
      gamesPlayed: extras.gameStats.gamesPlayed,
      bestStreak: extras.gameStats.bestStreak,
    },
    collections: extras.collections.slice(0, 12).map((c) => ({
      name: c.name,
      count: c.animeIds.length,
    })),
    recentlyViewed: extras.recentlyViewed.slice(0, 12).map((item) => ({
      id: item.id,
      title: item.title,
      score: item.score,
      year: item.year,
    })),
    watchList: (options.watchList ?? []).slice(0, 80).map((item) => ({
      animeId: item.animeId,
      title: item.title,
      status: item.status,
      isFavorite: item.isFavorite,
      episode: item.episode,
      totalEpisodes: item.totalEpisodes,
    })),
    watchHistory: (options.watchHistory ?? []).slice(0, 40).map((item) => ({
      animeId: item.animeId,
      title: item.title,
      season: item.season,
      episode: item.episode,
      totalEpisodes: item.totalEpisodes,
      updatedAt: item.updatedAt,
    })),
    notes,
    tagsByAnime: extras.tagsByAnime,
  };
}
