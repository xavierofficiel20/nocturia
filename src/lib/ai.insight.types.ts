/**
 * Nocturia — types partagés entre le serveur et l'interface.
 *
 * Module volontairement pur (aucun import serveur) : il peut être importé
 * depuis un composant React sans embarquer les clés ni la logique réseau.
 */
import type { DirectProviderId } from "./ai.catalog";

export type InsightSource = "ai" | "local";

export interface AnimeInsightInput {
  animeId: number;
  title: string;
  genres?: string[];
  synopsis?: string | null;
  episodes?: number | null;
  year?: number | null;
  score?: number | null;
  studio?: string | null;
  format?: string | null;
  status?: string | null;
}

export interface AnimeInsight {
  animeId: number;
  title: string;
  /** 2 à 3 phrases de résumé éditorial. */
  summary: string;
  /** Une phrase d'accroche. */
  hook: string;
  strengths: string[];
  caveats: string[];
  mood: string[];
  audience: string;
  similar: string[];
  source: InsightSource;
  provider: DirectProviderId | null;
  model: string | null;
  generatedAt: string;
  cached: boolean;
}

export interface TasteItem {
  id: number;
  title: string;
  favorite?: boolean;
  status?: string | null;
  score?: number | null;
  episode?: number | null;
  totalEpisodes?: number | null;
}

export interface RecommendationItem {
  animeId: number;
  title: string;
  coverImage: string | null;
  bannerImage: string | null;
  reason: string;
  genres: string[];
  averageScore: number | null;
  format: string | null;
  seasonYear: number | null;
  episodes: number | null;
}

export interface RecommendationResult {
  items: RecommendationItem[];
  /** Genres dominants déduits du compte. */
  tasteGenres: string[];
  /** Titres déjà vus, utilisés pour expliquer les choix. */
  anchors: string[];
  /** false quand aucune donnée de compte n'a pu être exploitée. */
  personalized: boolean;
  source: InsightSource;
  provider: DirectProviderId | null;
  model: string | null;
}

export interface ClientUserContext {
  profileName?: string | null;
  lastVisitAt?: number | null;
  daysSinceLastVisit?: number | null;
  currentPath?: string | null;
  timeOfDay?: "matin" | "après-midi" | "soir" | "nuit";
  preferredLanguage?: string | null;
  theme?: string | null;
  streakDays?: number;
  bestStreakDays?: number;
  yearlyGoalEpisodes?: number;
  arcade?: {
    totalXp: number;
    gamesPlayed: number;
    bestStreak: number;
  };
  collections?: {
    name: string;
    count: number;
  }[];
  recentlyViewed?: {
    id: number;
    title: string;
    score?: number | null;
    year?: number | null;
  }[];
  watchList?: {
    animeId: number;
    title: string;
    status: string;
    isFavorite: boolean;
    episode: number;
    totalEpisodes: number;
  }[];
  watchHistory?: {
    animeId: number;
    title: string;
    season: number;
    episode: number;
    totalEpisodes: number;
    updatedAt: number;
  }[];
  notes?: {
    animeId: number;
    rating: number | null;
    note: string;
  }[];
  tagsByAnime?: Record<string, string[]>;
}

export type ProactiveKind = "comeback" | "recommendation" | "resume" | "milestone" | "discovery";

export interface ProactiveAnimeSummary {
  id: number;
  title: string;
  coverImage: string | null;
  averageScore: number | null;
  genres: string[];
  seasonYear: number | null;
  episodes: number | null;
}

export interface ProactiveAiMessage {
  id: string;
  kind: ProactiveKind;
  headline: string;
  message: string;
  anime: ProactiveAnimeSummary | null;
  ctaLabel: string;
  ctaTo: string;
  followUpPrompt: string;
  source: InsightSource;
  generatedAt: string;
}
