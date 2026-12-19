import { useCallback, useEffect, useState } from "react";

export const ANIME_TAG_OPTIONS = [
  "Chef-d'œuvre",
  "OST incroyable",
  "À revoir",
  "Animation 10/10",
  "Émotion",
  "Soirée chill",
  "Suspense",
  "Culte",
] as const;

export type AnimeTag = (typeof ANIME_TAG_OPTIONS)[number];

export interface RecentlyViewedAnime {
  id: number;
  title: string;
  coverImage: string | null;
  score: number | null;
  year: number | null;
  viewedAt: number;
}

export interface CompareAnimeItem {
  id: number;
  title: string;
  coverImage: string | null;
  score: number | null;
  episodes: number;
  year: number | null;
  format: string | null;
  popularity: number | null;
  studio: string | null;
  genres: string[];
}

export interface EpisodeMoment {
  id: string;
  episode: number;
  label: string;
  createdAt: number;
}

export interface CustomCollection {
  id: string;
  name: string;
  animeIds: number[];
  createdAt: number;
}

export interface GameRoundRecord {
  id: string;
  gameId: string;
  gameLabel: string;
  score: number;
  playedAt: number;
}

export interface GameStats {
  totalXp: number;
  gamesPlayed: number;
  bestStreak: number;
  bestScores: Record<string, number>;
  recentRounds: GameRoundRecord[];
}

export interface NocturiaExtrasState {
  recentlyViewed: RecentlyViewedAnime[];
  tagsByAnime: Record<string, string[]>;
  momentsByAnime: Record<string, EpisodeMoment[]>;
  collections: CustomCollection[];
  compareItems: CompareAnimeItem[];
  yearlyGoalEpisodes: number;
  streakDays: number;
  bestStreakDays: number;
  lastActiveDate: string | null;
  gameStats: GameStats;
  pollVotes: Record<string, string>;
  bingoChecked: number[];
  hiddenAnimeIds: number[];
  discoveredSecrets: string[];
}

const STORAGE_KEY = "nocturia.extras.v1";
const CHANGE_EVENT = "nocturia:extras-changed";
const EXTRAS_LOCAL_MUTATION_EVENT = "nocturia:extras-local-mutation";
export const COMPARE_OPEN_EVENT = "nocturia:open-comparator";
export const SLEEP_TIMER_EVENT = "nocturia:sleep-timer";
export const SECRET_BADGE_UNLOCKED_EVENT = "nocturia:secret-badge-unlocked";
export const GEMINI_THEME_UNLOCKED_EVENT = "nocturia:gemini-theme-unlocked";

export const ANIME_QUOTES: { text: string; author: string; anime: string }[] = [
  {
    text: "Ceux qui ne peuvent rien abandonner ne peuvent rien changer.",
    author: "Armin Arlert",
    anime: "L'Attaque des Titans",
  },
  {
    text: "Même si le voyage dure dix ans, chaque instant partagé reste gravé à jamais.",
    author: "Frieren",
    anime: "Frieren: Beyond Journey's End",
  },
  {
    text: "Si tu ne prends pas de risques, tu ne peux pas créer un avenir.",
    author: "Monkey D. Luffy",
    anime: "One Piece",
  },
  {
    text: "Une leçon sans douleur n'a aucune valeur. On ne peut rien gagner sans sacrifice.",
    author: "Edward Elric",
    anime: "Fullmetal Alchemist: Brotherhood",
  },
  {
    text: "Peu importe combien la nuit est profonde, l'aube finit toujours par se lever.",
    author: "Tanjiro Kamado",
    anime: "Demon Slayer",
  },
  {
    text: "La vraie force, ce n'est pas de ne jamais tomber, mais de se relever à chaque fois.",
    author: "Naruto Uzumaki",
    anime: "Naruto",
  },
  {
    text: "La peur n'est pas un mal : elle te montre simplement où se trouvent tes limites.",
    author: "Gildarts Clive",
    anime: "Fairy Tail",
  },
  {
    text: "Les rêves n'ont de fin que si l'on décide soi-même d'arrêter d'y croire.",
    author: "Marshall D. Teach",
    anime: "One Piece",
  },
  {
    text: "Mieux vaut être blessé que de blesser quelqu'un d'autre.",
    author: "Ken Kaneki",
    anime: "Tokyo Ghoul",
  },
  {
    text: "Savoir écouter le silence, c'est parfois comprendre ce que les mots ne disent pas.",
    author: "Violet Evergarden",
    anime: "Violet Evergarden",
  },
];

export const BINGO_SQUARES = [
  "Un opening qui donne des frissons",
  "Un épisode 1 de plus de 40 min",
  "Un combat animé en sakuga fou",
  "Un cliffhanger insupportable",
  "Une scène qui fait verser une larme",
  "Un personnage secondaire culte",
  "Un twist totalement imprévu",
  "Un épisode plage ou festival",
  "Un animé fini en une nuit",
] as const;

const DEFAULT_EXTRAS: NocturiaExtrasState = {
  recentlyViewed: [],
  tagsByAnime: {},
  momentsByAnime: {},
  collections: [],
  compareItems: [],
  yearlyGoalEpisodes: 100,
  streakDays: 1,
  bestStreakDays: 1,
  lastActiveDate: null,
  gameStats: {
    totalXp: 0,
    gamesPlayed: 0,
    bestStreak: 0,
    bestScores: {},
    recentRounds: [],
  },
  pollVotes: {},
  bingoChecked: [],
  hiddenAnimeIds: [],
  discoveredSecrets: [],
};

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function readExtras(): NocturiaExtrasState {
  if (typeof window === "undefined") return DEFAULT_EXTRAS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_EXTRAS;
    const parsed = JSON.parse(raw) as Partial<NocturiaExtrasState>;
    return {
      ...DEFAULT_EXTRAS,
      ...parsed,
      discoveredSecrets: Array.isArray(parsed.discoveredSecrets)
        ? parsed.discoveredSecrets.filter((s): s is string => typeof s === "string")
        : [],
      gameStats: {
        ...DEFAULT_EXTRAS.gameStats,
        ...(parsed.gameStats ?? {}),
      },
    };
  } catch {
    return DEFAULT_EXTRAS;
  }
}

function writeExtras(next: NocturiaExtrasState, emitMutation = true) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    if (emitMutation) {
      window.dispatchEvent(new CustomEvent(EXTRAS_LOCAL_MUTATION_EVENT, { detail: next }));
    }
  } catch {
    // ignore quota errors
  }
}

export function hydrateExtrasFromCloud(cloud: NocturiaExtrasState): void {
  const local = readExtras();
  const mergedSecrets = Array.from(
    new Set([
      ...(Array.isArray(local.discoveredSecrets) ? local.discoveredSecrets : []),
      ...(Array.isArray(cloud.discoveredSecrets) ? cloud.discoveredSecrets : []),
    ]),
  );
  writeExtras(
    {
      ...DEFAULT_EXTRAS,
      ...cloud,
      discoveredSecrets: mergedSecrets,
      gameStats: {
        ...DEFAULT_EXTRAS.gameStats,
        ...(cloud.gameStats ?? {}),
      },
    },
    false,
  );
}

export function hasLocalExtrasData(state: NocturiaExtrasState): boolean {
  return (
    state.recentlyViewed.length > 0 ||
    Object.keys(state.tagsByAnime).length > 0 ||
    Object.keys(state.momentsByAnime).length > 0 ||
    state.collections.length > 0 ||
    state.compareItems.length > 0 ||
    state.gameStats.gamesPlayed > 0 ||
    Object.keys(state.pollVotes).length > 0 ||
    state.bingoChecked.length > 0 ||
    state.discoveredSecrets.length > 0 ||
    state.yearlyGoalEpisodes !== DEFAULT_EXTRAS.yearlyGoalEpisodes
  );
}

export function updateExtras(updater: (prev: NocturiaExtrasState) => NocturiaExtrasState): void {
  const prev = readExtras();
  const next = updater(prev);
  writeExtras(next);
}

export const EPISODE_XP_REWARD = 20;
export const WEEKLY_STREAK_DAYS = 7;
export const WEEKLY_STREAK_XP_REWARD = 1000;

export function computeEffectiveRankXp(storedXp: number, episodesWatched: number): number {
  const baseXp = Number.isFinite(storedXp) ? Math.max(0, Math.round(storedXp)) : 0;
  const eps = Number.isFinite(episodesWatched) ? Math.max(0, Math.round(episodesWatched)) : 0;
  return baseXp + eps * EPISODE_XP_REWARD;
}

export interface DailyStreakResult {
  streakDays: number;
  bestStreakDays: number;
  awardedBonusXp: number;
}

export function touchDailyStreak(): DailyStreakResult {
  if (typeof window === "undefined") {
    return { streakDays: 1, bestStreakDays: 1, awardedBonusXp: 0 };
  }
  const today = todayKey();
  const prev = readExtras();
  if (prev.lastActiveDate === today) {
    return {
      streakDays: prev.streakDays,
      bestStreakDays: prev.bestStreakDays,
      awardedBonusXp: 0,
    };
  }
  const streakDays = prev.lastActiveDate === yesterdayKey() ? prev.streakDays + 1 : 1;
  const bestStreakDays = Math.max(prev.bestStreakDays, streakDays);
  const awardedBonusXp =
    streakDays > 0 && streakDays % WEEKLY_STREAK_DAYS === 0 ? WEEKLY_STREAK_XP_REWARD : 0;

  writeExtras({
    ...prev,
    streakDays,
    bestStreakDays,
    lastActiveDate: today,
    gameStats:
      awardedBonusXp > 0
        ? {
            ...prev.gameStats,
            totalXp: prev.gameStats.totalXp + awardedBonusXp,
          }
        : prev.gameStats,
  });

  return { streakDays, bestStreakDays, awardedBonusXp };
}

export function recordRecentlyViewed(item: Omit<RecentlyViewedAnime, "viewedAt">): void {
  updateExtras((prev) => {
    const filtered = prev.recentlyViewed.filter((entry) => entry.id !== item.id);
    return {
      ...prev,
      recentlyViewed: [{ ...item, viewedAt: Date.now() }, ...filtered].slice(0, 12),
    };
  });
  bumpQuestProgress({ dailyAnimeActivity: 1 });
}

export function clearRecentlyViewed(): void {
  updateExtras((prev) => ({ ...prev, recentlyViewed: [] }));
}

export function toggleAnimeTag(animeId: number, tag: string): void {
  const key = String(animeId);
  updateExtras((prev) => {
    const existing = prev.tagsByAnime[key] ?? [];
    const nextTags = existing.includes(tag)
      ? existing.filter((t) => t !== tag)
      : [...existing, tag];
    const nextMap = { ...prev.tagsByAnime };
    if (nextTags.length === 0) {
      delete nextMap[key];
    } else {
      nextMap[key] = nextTags;
    }
    return { ...prev, tagsByAnime: nextMap };
  });
  bumpQuestProgress({ dailyAnimeActivity: 1 });
}

export function addEpisodeMoment(animeId: number, episode: number, label: string): void {
  const trimmed = label.trim();
  if (!trimmed) return;
  const key = String(animeId);
  updateExtras((prev) => {
    const list = prev.momentsByAnime[key] ?? [];
    const entry: EpisodeMoment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      episode: Math.max(1, episode),
      label: trimmed.slice(0, 120),
      createdAt: Date.now(),
    };
    return {
      ...prev,
      momentsByAnime: {
        ...prev.momentsByAnime,
        [key]: [entry, ...list].slice(0, 20),
      },
    };
  });
  bumpQuestProgress({ dailyAnimeActivity: 1, weeklyCommunityActions: 1 });
}

export function removeEpisodeMoment(animeId: number, momentId: string): void {
  const key = String(animeId);
  updateExtras((prev) => {
    const list = (prev.momentsByAnime[key] ?? []).filter((m) => m.id !== momentId);
    const nextMap = { ...prev.momentsByAnime };
    if (list.length === 0) delete nextMap[key];
    else nextMap[key] = list;
    return { ...prev, momentsByAnime: nextMap };
  });
}

export function createCollection(
  name: string,
  initialAnimeIds: readonly number[] = [],
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const cleanIds = Array.from(
    new Set(initialAnimeIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 40);
  const id = `col_${Date.now().toString(36)}`;
  updateExtras((prev) => ({
    ...prev,
    collections: [
      { id, name: trimmed.slice(0, 40), animeIds: cleanIds, createdAt: Date.now() },
      ...prev.collections,
    ].slice(0, 12),
  }));
  bumpQuestProgress({ weeklyCommunityActions: 1 });
  return id;
}

export function deleteCollection(collectionId: string): void {
  updateExtras((prev) => ({
    ...prev,
    collections: prev.collections.filter((c) => c.id !== collectionId),
  }));
}

export function toggleAnimeInCollection(collectionId: string, animeId: number): void {
  updateExtras((prev) => ({
    ...prev,
    collections: prev.collections.map((c) => {
      if (c.id !== collectionId) return c;
      const exists = c.animeIds.includes(animeId);
      return {
        ...c,
        animeIds: exists ? c.animeIds.filter((id) => id !== animeId) : [animeId, ...c.animeIds],
      };
    }),
  }));
}

export function toggleCompareAnime(item: CompareAnimeItem): boolean {
  let added = false;
  updateExtras((prev) => {
    const exists = prev.compareItems.some((c) => c.id === item.id);
    if (exists) {
      return { ...prev, compareItems: prev.compareItems.filter((c) => c.id !== item.id) };
    }
    added = true;
    const next = [...prev.compareItems, item].slice(-2);
    return { ...prev, compareItems: next };
  });
  return added;
}

export function clearCompareAnime(): void {
  updateExtras((prev) => ({ ...prev, compareItems: [] }));
}

export function openComparatorModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(COMPARE_OPEN_EVENT));
  }
}

export function setYearlyGoalEpisodes(goal: number): void {
  const safe = Math.max(10, Math.min(2000, Math.round(goal)));
  updateExtras((prev) => ({ ...prev, yearlyGoalEpisodes: safe }));
}

export const MAX_PLAYER_RANK = 100;

export type BadgeRarity = "common" | "rare" | "epic" | "legendary" | "mythic" | "ultra_mythic";

export type BadgeCategory = "library" | "arcade" | "community" | "mastery" | "secret";

export interface BadgeRarityMeta {
  id: BadgeRarity;
  label: string;
  order: number;
  textClass: string;
  borderClass: string;
  bgClass: string;
  iconBgClass: string;
  glowClass: string;
}

export const BADGE_RARITY_ORDER: readonly BadgeRarity[] = [
  "common",
  "rare",
  "epic",
  "legendary",
  "mythic",
  "ultra_mythic",
] as const;

export const BADGE_RARITY_META: Record<BadgeRarity, BadgeRarityMeta> = {
  common: {
    id: "common",
    label: "Commun",
    order: 1,
    textClass: "text-zinc-300",
    borderClass: "border-zinc-400/25",
    bgClass: "bg-zinc-400/8",
    iconBgClass: "bg-zinc-300/20 text-zinc-100",
    glowClass: "",
  },
  rare: {
    id: "rare",
    label: "Rare",
    order: 2,
    textClass: "text-sky-300",
    borderClass: "border-sky-400/35",
    bgClass: "bg-sky-500/10",
    iconBgClass: "bg-sky-400/25 text-sky-100",
    glowClass: "shadow-[0_12px_28px_-18px_rgba(56,189,248,0.55)]",
  },
  epic: {
    id: "epic",
    label: "Épique",
    order: 3,
    textClass: "text-violet-300",
    borderClass: "border-violet-400/45",
    bgClass: "bg-violet-500/12",
    iconBgClass: "bg-violet-500 text-white",
    glowClass: "shadow-[0_14px_32px_-16px_rgba(139,92,246,0.6)]",
  },
  legendary: {
    id: "legendary",
    label: "Légendaire",
    order: 4,
    textClass: "text-amber-300",
    borderClass: "border-amber-400/50",
    bgClass: "bg-amber-500/12",
    iconBgClass: "bg-amber-400 text-amber-950",
    glowClass: "shadow-[0_16px_36px_-14px_rgba(251,191,36,0.5)]",
  },
  mythic: {
    id: "mythic",
    label: "Mythique",
    order: 5,
    textClass: "text-rose-300",
    borderClass: "border-rose-400/55",
    bgClass: "bg-gradient-to-br from-rose-500/16 via-fuchsia-500/12 to-amber-500/10",
    iconBgClass: "bg-gradient-to-br from-rose-400 via-fuchsia-500 to-amber-400 text-white",
    glowClass: "shadow-[0_18px_42px_-14px_rgba(244,63,94,0.6)]",
  },
  ultra_mythic: {
    id: "ultra_mythic",
    label: "Ultra Mythique",
    order: 6,
    textClass: "text-amber-200",
    borderClass: "border-amber-300/65",
    bgClass: "nx-ultra-mythic-card",
    iconBgClass: "nx-ultra-mythic-icon text-zinc-950",
    glowClass:
      "shadow-[0_20px_48px_-14px_rgba(250,204,21,0.55),0_0_24px_-8px_rgba(56,189,248,0.45)]",
  },
};

export function getRankStepXp(level: number): number {
  const safe = Math.max(1, Math.min(MAX_PLAYER_RANK - 1, Math.floor(level)));
  const n = safe - 1;
  return Math.round((100 + 30 * n + 2.2 * n * n + 0.015 * n * n * n) / 10) * 10;
}

const RANK_THRESHOLDS: readonly number[] = (() => {
  const arr: number[] = [0]; // index 0 -> level 1 starts at 0 XP
  let acc = 0;
  for (let lvl = 1; lvl < MAX_PLAYER_RANK; lvl += 1) {
    acc += getRankStepXp(lvl);
    arr.push(acc);
  }
  return arr;
})();

export function getRankMinXp(level: number): number {
  const idx = Math.max(1, Math.min(MAX_PLAYER_RANK, Math.floor(level))) - 1;
  return RANK_THRESHOLDS[idx] ?? 0;
}

const RANK_TIERS: readonly { minLevel: number; label: string; tierColor: string }[] = [
  { minLevel: 100, label: "Divinité Nocturia", tierColor: "text-rose-300" },
  { minLevel: 90, label: "Empereur Nocturia", tierColor: "text-amber-300" },
  { minLevel: 80, label: "Souverain d'Obsidienne", tierColor: "text-fuchsia-300" },
  { minLevel: 70, label: "Archiviste Céleste", tierColor: "text-amber-200" },
  { minLevel: 60, label: "Maître Sakuga", tierColor: "text-rose-300" },
  { minLevel: 50, label: "Sensei Cinéma", tierColor: "text-violet-300" },
  { minLevel: 40, label: "Érudit d'Animation", tierColor: "text-indigo-300" },
  { minLevel: 30, label: "Cinéphile Nocturne", tierColor: "text-emerald-300" },
  { minLevel: 20, label: "Otaku Confirmé", tierColor: "text-sky-300" },
  { minLevel: 10, label: "Explorateur", tierColor: "text-amber-300/90" },
  { minLevel: 1, label: "Novice", tierColor: "text-zinc-300" },
];

export interface PlayerRankInfo {
  level: number;
  maxLevel: number;
  isMaxRank: boolean;
  label: string;
  tierColor: string;
  currentLevelXp: number;
  nextXp: number;
  xpInLevel: number;
  xpForNextLevel: number;
  xpRemaining: number;
  progressPct: number;
}

export function getPlayerRank(rawXp: number): PlayerRankInfo {
  const xp = Math.max(0, Number.isFinite(rawXp) ? Math.floor(rawXp) : 0);
  let level = 1;
  for (let i = RANK_THRESHOLDS.length - 1; i >= 0; i -= 1) {
    if (xp >= (RANK_THRESHOLDS[i] ?? 0)) {
      level = i + 1;
      break;
    }
  }
  const isMaxRank = level >= MAX_PLAYER_RANK;
  const currentLevelXp = getRankMinXp(level);
  const nextXp = isMaxRank ? currentLevelXp : getRankMinXp(level + 1);
  const xpForNextLevel = isMaxRank ? 0 : Math.max(1, nextXp - currentLevelXp);
  const xpInLevel = isMaxRank ? 0 : Math.max(0, xp - currentLevelXp);
  const xpRemaining = isMaxRank ? 0 : Math.max(0, nextXp - xp);
  const progressPct = isMaxRank
    ? 100
    : Math.min(100, Math.max(0, Math.round((xpInLevel / xpForNextLevel) * 100)));

  const tier = RANK_TIERS.find((t) => level >= t.minLevel) ?? RANK_TIERS[RANK_TIERS.length - 1]!;

  return {
    level,
    maxLevel: MAX_PLAYER_RANK,
    isMaxRank,
    label: tier.label,
    tierColor: tier.tierColor,
    currentLevelXp,
    nextXp,
    xpInLevel,
    xpForNextLevel,
    xpRemaining,
    progressPct,
  };
}

export interface GameRoundOutcome {
  xpGain: number;
  prevRank: PlayerRankInfo;
  nextRank: PlayerRankInfo;
  rankedUp: boolean;
  totalXp: number;
}

export function recordGameRound(
  gameId: string,
  gameLabel: string,
  score: number,
  streak: number,
  xpMultiplier = 1,
): GameRoundOutcome {
  const safeMult = Number.isFinite(xpMultiplier) && xpMultiplier > 0 ? xpMultiplier : 1;
  const xpGain = Math.max(10, Math.round(Math.max(10, score) * safeMult));
  const current = readExtras();
  const prevRank = getPlayerRank(current.gameStats.totalXp);
  const nextTotalXp = current.gameStats.totalXp + xpGain;
  const nextRank = getPlayerRank(nextTotalXp);

  updateExtras((prev) => {
    const prevBest = prev.gameStats.bestScores[gameId] ?? 0;
    const round: GameRoundRecord = {
      id: `${Date.now()}`,
      gameId,
      gameLabel,
      score,
      playedAt: Date.now(),
    };
    return {
      ...prev,
      gameStats: {
        totalXp: prev.gameStats.totalXp + xpGain,
        gamesPlayed: prev.gameStats.gamesPlayed + 1,
        bestStreak: Math.max(prev.gameStats.bestStreak, streak),
        bestScores: {
          ...prev.gameStats.bestScores,
          [gameId]: Math.max(prevBest, score),
        },
        recentRounds: [round, ...prev.gameStats.recentRounds].slice(0, 6),
      },
    };
  });

  bumpQuestProgress({
    dailyGamesPlayed: 1,
    dailyChronoGames: safeMult > 1 ? 1 : 0,
    dailyStreak: streak,
    weeklyGameId: gameId,
    weeklyScore: Math.max(0, Math.round(score)),
  });

  return {
    xpGain,
    prevRank,
    nextRank,
    rankedUp: nextRank.level > prevRank.level,
    totalXp: nextTotalXp,
  };
}

export function voteInPoll(pollId: string, optionId: string): void {
  updateExtras((prev) => ({
    ...prev,
    pollVotes: { ...prev.pollVotes, [pollId]: optionId },
  }));
  bumpQuestProgress({ weeklyCommunityActions: 1 });
}

export function toggleBingoSquare(index: number): void {
  updateExtras((prev) => {
    const exists = prev.bingoChecked.includes(index);
    return {
      ...prev,
      bingoChecked: exists
        ? prev.bingoChecked.filter((i) => i !== index)
        : [...prev.bingoChecked, index],
    };
  });
  bumpQuestProgress({ weeklyCommunityActions: 1 });
}

export function resetBingo(): void {
  updateExtras((prev) => ({ ...prev, bingoChecked: [] }));
}

export function setGlobalSleepTimer(minutes: number): void {
  if (typeof window === "undefined") return;
  const endsAt = minutes > 0 ? Date.now() + minutes * 60 * 1000 : null;
  window.dispatchEvent(new CustomEvent(SLEEP_TIMER_EVENT, { detail: { endsAt, minutes } }));
}

export const FOOTER_GEMINI_SECRET_ID = "footer_gemini";
export const GEMINI_THEME_SECRET_ID = "gemini_theme";
export const ECLIPSE_SECRET_ID = "blood_moon_eclipse";
export const VHS_SECRET_ID = "konami_vhs";
export const SAKURA_SECRET_ID = "cmd_sakura";
export const DOMAIN_SECRET_ID = "cmd_domain";
export const OVER9000_SECRET_ID = "cmd_over9000";
export const MANGA_SECRET_ID = "word_manga";
export const NIGHT_OWL_SECRET_ID = "club_3am";
export const NEOTOKYO_SECRET_ID = "universe_neotokyo";
export const KAZE_SECRET_ID = "universe_kaze";
export const TORII_SECRET_ID = "universe_torii";
export const ARCADE_SECRET_ID = "universe_arcade";
export const ASTRAL_SECRET_ID = "universe_astral";

export const UNIVERSE_SECRET_MAP = {
  neotokyo: NEOTOKYO_SECRET_ID,
  kaze: KAZE_SECRET_ID,
  torii: TORII_SECRET_ID,
  arcade: ARCADE_SECRET_ID,
  astral: ASTRAL_SECRET_ID,
} as const;

export const SECRET_BADGE_TITLES: Record<string, string> = {
  [FOOTER_GEMINI_SECRET_ID]: "Double Étoile Gemini",
  [ECLIPSE_SECRET_ID]: "Enfant de l'Éclipse",
  [VHS_SECRET_ID]: "Nostalgie 90s",
  [SAKURA_SECRET_ID]: "Pluie de Cerisiers",
  [DOMAIN_SECRET_ID]: "Maître du Territoire",
  [OVER9000_SECRET_ID]: "Au-delà de 9000",
  [MANGA_SECRET_ID]: "Lecteur de Mangas",
  [NIGHT_OWL_SECRET_ID]: "Veilleur de Minuit",
  [NEOTOKYO_SECRET_ID]: "Fantôme de Neo-Tokyo",
  [KAZE_SECRET_ID]: "Voyageur du Vent",
  [TORII_SECRET_ID]: "Gardien du Torii",
  [ARCADE_SECRET_ID]: "Légende 16-Bit",
  [ASTRAL_SECRET_ID]: "Architecte de la Nuit",
};

export function hasUnlockedGeminiTheme(extras: NocturiaExtrasState): boolean {
  return (extras.discoveredSecrets ?? []).includes(GEMINI_THEME_SECRET_ID);
}

export function hasUnlockedEclipseTheme(extras: NocturiaExtrasState): boolean {
  return (extras.discoveredSecrets ?? []).includes(ECLIPSE_SECRET_ID);
}

export function hasUnlockedVhsMode(extras: NocturiaExtrasState): boolean {
  return (extras.discoveredSecrets ?? []).includes(VHS_SECRET_ID);
}

export function hasUnlockedSakuraPetals(extras: NocturiaExtrasState): boolean {
  return (extras.discoveredSecrets ?? []).includes(SAKURA_SECRET_ID);
}

export function hasUnlockedMangaMode(extras: NocturiaExtrasState): boolean {
  return (extras.discoveredSecrets ?? []).includes(MANGA_SECRET_ID);
}

export function hasUnlockedUniverseTheme(
  extras: NocturiaExtrasState,
  universeId: keyof typeof UNIVERSE_SECRET_MAP,
): boolean {
  return (extras.discoveredSecrets ?? []).includes(UNIVERSE_SECRET_MAP[universeId]);
}

export function unlockSecretBadge(secretId: string): boolean {
  const cleanId = secretId.trim();
  if (!cleanId) return false;
  const current = readExtras();
  const existing = Array.isArray(current.discoveredSecrets) ? current.discoveredSecrets : [];
  if (existing.includes(cleanId)) return false;

  writeExtras({
    ...current,
    discoveredSecrets: [...existing, cleanId].slice(0, 20),
  });

  if (typeof window !== "undefined") {
    const title = SECRET_BADGE_TITLES[cleanId] ?? "Badge Secret";
    window.dispatchEvent(
      new CustomEvent(SECRET_BADGE_UNLOCKED_EVENT, {
        detail: { secretId: cleanId, title },
      }),
    );
  }
  return true;
}

export function unlockGeminiThemeSecret(): boolean {
  const current = readExtras();
  const existing = Array.isArray(current.discoveredSecrets) ? current.discoveredSecrets : [];
  const alreadyHasTheme = existing.includes(GEMINI_THEME_SECRET_ID);
  if (alreadyHasTheme && existing.includes(FOOTER_GEMINI_SECRET_ID)) {
    return false;
  }

  const nextSecrets = Array.from(
    new Set([...existing, FOOTER_GEMINI_SECRET_ID, GEMINI_THEME_SECRET_ID]),
  ).slice(0, 20);

  writeExtras({
    ...current,
    discoveredSecrets: nextSecrets,
  });

  if (!alreadyHasTheme && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GEMINI_THEME_UNLOCKED_EVENT));
  }
  return !alreadyHasTheme;
}

export interface NocturiaBadge {
  id: string;
  title: string;
  desc: string;
  rarity: BadgeRarity;
  category: BadgeCategory;
  unlocked: boolean;
  secret?: boolean;
  progress?: { current: number; target: number };
}

export function computeNocturiaBadges(input: {
  watchListCount: number;
  episodesWatched: number;
  notesCount: number;
  favoritesCount?: number;
  completedCount?: number;
  extras: NocturiaExtrasState;
}): NocturiaBadge[] {
  const {
    watchListCount,
    episodesWatched,
    notesCount,
    favoritesCount = 0,
    completedCount = 0,
    extras,
  } = input;
  const effectiveXp = computeEffectiveRankXp(extras.gameStats.totalXp, episodesWatched);
  const rank = getPlayerRank(effectiveXp);
  const viewedCount = extras.recentlyViewed.length;
  const collectionsCount = extras.collections.length;
  const bestStreak = Math.max(0, extras.bestStreakDays);

  return [
    // ─── Commun (5) ───
    {
      id: "first-watch",
      title: "Première Séance",
      desc: "Regarder ton tout premier épisode sur Nocturia",
      rarity: "common",
      category: "library",
      unlocked: episodesWatched >= 1,
      progress: { current: Math.min(1, episodesWatched), target: 1 },
    },
    {
      id: "watchlist-starter",
      title: "Carnet Ouvert",
      desc: "Ajouter 1 animé dans Ma Liste",
      rarity: "common",
      category: "library",
      unlocked: watchListCount >= 1,
      progress: { current: Math.min(1, watchListCount), target: 1 },
    },
    {
      id: "night-explorer",
      title: "Explorateur Nocturne",
      desc: "Consulter 5 fiches d'animés différentes",
      rarity: "common",
      category: "community",
      unlocked: viewedCount >= 5,
      progress: { current: Math.min(5, viewedCount), target: 5 },
    },
    {
      id: "favorite-pick",
      title: "Coup de Cœur",
      desc: "Marquer au moins 1 animé en favori",
      rarity: "common",
      category: "library",
      unlocked: favoritesCount >= 1,
      progress: { current: Math.min(1, favoritesCount), target: 1 },
    },
    {
      id: "critic-note",
      title: "Avis Éclairé",
      desc: "Enregistrer une note personnelle sur un animé",
      rarity: "common",
      category: "community",
      unlocked: notesCount >= 1,
      progress: { current: Math.min(1, notesCount), target: 1 },
    },

    // ─── Rare (5) ───
    {
      id: "weekly-regular",
      title: "Habitué 7 Jours",
      desc: "Se connecter 7 jours consécutifs (+1 000 XP bonus)",
      rarity: "rare",
      category: "community",
      unlocked: bestStreak >= 7,
      progress: { current: Math.min(7, bestStreak), target: 7 },
    },
    {
      id: "marathon-25",
      title: "Marathonien",
      desc: "Regarder 25 épisodes au total",
      rarity: "rare",
      category: "library",
      unlocked: episodesWatched >= 25,
      progress: { current: Math.min(25, episodesWatched), target: 25 },
    },
    {
      id: "collector-10",
      title: "Collectionneur",
      desc: "Suivre 10 animés dans Ma Liste",
      rarity: "rare",
      category: "library",
      unlocked: watchListCount >= 10,
      progress: { current: Math.min(10, watchListCount), target: 10 },
    },
    {
      id: "finisher-5",
      title: "Finisseur",
      desc: "Terminer intégralement 5 animés",
      rarity: "rare",
      category: "library",
      unlocked: completedCount >= 5,
      progress: { current: Math.min(5, completedCount), target: 5 },
    },
    {
      id: "custom-curator",
      title: "Archiviste",
      desc: "Créer au moins 1 collection personnalisée",
      rarity: "rare",
      category: "library",
      unlocked: collectionsCount >= 1,
      progress: { current: Math.min(1, collectionsCount), target: 1 },
    },

    // ─── Épique (4) ───
    {
      id: "cinephile-100",
      title: "Cinéphile Nocturne",
      desc: "Regarder 100 épisodes sur Nocturia",
      rarity: "epic",
      category: "library",
      unlocked: episodesWatched >= 100,
      progress: { current: Math.min(100, episodesWatched), target: 100 },
    },
    {
      id: "collector-25",
      title: "Bibliothécaire",
      desc: "Suivre 25 animés ou plus dans Ma Liste",
      rarity: "epic",
      category: "library",
      unlocked: watchListCount >= 25,
      progress: { current: Math.min(25, watchListCount), target: 25 },
    },
    {
      id: "streak-14",
      title: "Veilleur Assidu",
      desc: "Maintenir une série de 14 jours consécutifs",
      rarity: "epic",
      category: "community",
      unlocked: bestStreak >= 14,
      progress: { current: Math.min(14, bestStreak), target: 14 },
    },
    {
      id: "rank-10",
      title: "Initié Nocturia",
      desc: "Atteindre le Rang 10",
      rarity: "epic",
      category: "mastery",
      unlocked: rank.level >= 10,
      progress: { current: Math.min(10, rank.level), target: 10 },
    },

    // ─── Légendaire (2) ───
    {
      id: "legend-300",
      title: "Légende du Visionnage",
      desc: "Regarder 300 épisodes au total",
      rarity: "legendary",
      category: "library",
      unlocked: episodesWatched >= 300,
      progress: { current: Math.min(300, episodesWatched), target: 300 },
    },
    {
      id: "streak-30",
      title: "Présence d'Or",
      desc: "Se connecter 30 jours consécutifs",
      rarity: "legendary",
      category: "community",
      unlocked: bestStreak >= 30,
      progress: { current: Math.min(30, bestStreak), target: 30 },
    },

    // ─── Mythique (1) ───
    {
      id: "rank-25",
      title: "Maître Sakuga",
      desc: "Atteindre le Rang 25",
      rarity: "mythic",
      category: "mastery",
      unlocked: rank.level >= 25,
      progress: { current: Math.min(25, rank.level), target: 25 },
    },

    // ─── Ultra Mythique (1) ───
    {
      id: "rank-50",
      title: "Souverain Nocturia",
      desc: "Atteindre le Rang 50",
      rarity: "ultra_mythic",
      category: "mastery",
      unlocked: rank.level >= 50,
      progress: { current: Math.min(50, rank.level), target: 50 },
    },
  ];
}

export function exportAllExtrasJson(): string {
  return JSON.stringify(readExtras(), null, 2);
}

export function importAllExtrasJson(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Partial<NocturiaExtrasState>;
    if (!parsed || typeof parsed !== "object") return false;
    writeExtras({
      ...DEFAULT_EXTRAS,
      ...parsed,
      gameStats: {
        ...DEFAULT_EXTRAS.gameStats,
        ...(parsed.gameStats ?? {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}

export function useNocturiaExtras() {
  const [extras, setExtras] = useState<NocturiaExtrasState>(DEFAULT_EXTRAS);

  const refresh = useCallback(() => {
    setExtras(readExtras());
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(CHANGE_EVENT, refresh);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  return extras;
}

/* ============================================================================
   Quêtes Quotidiennes & Hebdomadaires d'XP
============================================================================ */

const QUEST_STORAGE_KEY = "nocturia.quests.v1";
const QUEST_CHANGE_EVENT = "nocturia:quests-changed";

export type QuestPeriod = "daily" | "weekly";

export interface QuestTrackingState {
  dayKey: string;
  weekKey: string;
  daily: {
    gamesPlayed: number;
    chronoGames: number;
    bestStreak: number;
    animeActivity: number;
    claimedIds: string[];
  };
  weekly: {
    distinctGames: string[];
    scoreSum: number;
    communityActions: number;
    claimedIds: string[];
  };
}

export interface NocturiaQuest {
  id: string;
  period: QuestPeriod;
  title: string;
  desc: string;
  xpReward: number;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
}

function getIsoWeekKey(d = new Date()): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function defaultQuestState(): QuestTrackingState {
  return {
    dayKey: todayKey(),
    weekKey: getIsoWeekKey(),
    daily: {
      gamesPlayed: 0,
      chronoGames: 0,
      bestStreak: 0,
      animeActivity: 0,
      claimedIds: [],
    },
    weekly: {
      distinctGames: [],
      scoreSum: 0,
      communityActions: 0,
      claimedIds: [],
    },
  };
}

function normalizeQuestState(raw: Partial<QuestTrackingState> | null): QuestTrackingState {
  const base = defaultQuestState();
  if (!raw || typeof raw !== "object") return base;
  const sameDay = raw.dayKey === base.dayKey;
  const sameWeek = raw.weekKey === base.weekKey;
  return {
    dayKey: base.dayKey,
    weekKey: base.weekKey,
    daily:
      sameDay && raw.daily
        ? {
            gamesPlayed: Number(raw.daily.gamesPlayed) || 0,
            chronoGames: Number(raw.daily.chronoGames) || 0,
            bestStreak: Number(raw.daily.bestStreak) || 0,
            animeActivity: Number(raw.daily.animeActivity) || 0,
            claimedIds: Array.isArray(raw.daily.claimedIds) ? raw.daily.claimedIds : [],
          }
        : base.daily,
    weekly:
      sameWeek && raw.weekly
        ? {
            distinctGames: Array.isArray(raw.weekly.distinctGames) ? raw.weekly.distinctGames : [],
            scoreSum: Number(raw.weekly.scoreSum) || 0,
            communityActions: Number(raw.weekly.communityActions) || 0,
            claimedIds: Array.isArray(raw.weekly.claimedIds) ? raw.weekly.claimedIds : [],
          }
        : base.weekly,
  };
}

export function readQuestState(): QuestTrackingState {
  if (typeof window === "undefined") return defaultQuestState();
  try {
    const raw = window.localStorage.getItem(QUEST_STORAGE_KEY);
    if (!raw) return defaultQuestState();
    return normalizeQuestState(JSON.parse(raw) as Partial<QuestTrackingState>);
  } catch {
    return defaultQuestState();
  }
}

function writeQuestState(next: QuestTrackingState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(QUEST_CHANGE_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

function bumpQuestProgress(delta: {
  dailyGamesPlayed?: number;
  dailyChronoGames?: number;
  dailyStreak?: number;
  dailyAnimeActivity?: number;
  weeklyGameId?: string;
  weeklyScore?: number;
  weeklyCommunityActions?: number;
}): void {
  if (typeof window === "undefined") return;
  const prev = readQuestState();
  const distinct = new Set(prev.weekly.distinctGames);
  if (delta.weeklyGameId) distinct.add(delta.weeklyGameId);

  writeQuestState({
    ...prev,
    daily: {
      ...prev.daily,
      gamesPlayed: prev.daily.gamesPlayed + (delta.dailyGamesPlayed ?? 0),
      chronoGames: prev.daily.chronoGames + (delta.dailyChronoGames ?? 0),
      bestStreak: Math.max(prev.daily.bestStreak, delta.dailyStreak ?? 0),
      animeActivity: prev.daily.animeActivity + (delta.dailyAnimeActivity ?? 0),
    },
    weekly: {
      ...prev.weekly,
      distinctGames: Array.from(distinct),
      scoreSum: prev.weekly.scoreSum + (delta.weeklyScore ?? 0),
      communityActions: prev.weekly.communityActions + (delta.weeklyCommunityActions ?? 0),
    },
  });
}

export function trackQuestAnimeActivity(count = 1): void {
  bumpQuestProgress({ dailyAnimeActivity: count });
}

export function computeNocturiaQuests(state: QuestTrackingState): NocturiaQuest[] {
  return [
    {
      id: "daily-warmup",
      period: "daily",
      title: "Échauffement du Soir",
      desc: "Terminer 1 partie de mini-jeu aujourd'hui",
      xpReward: 250,
      current: Math.min(1, state.daily.gamesPlayed),
      target: 1,
      completed: state.daily.gamesPlayed >= 1,
      claimed: state.daily.claimedIds.includes("daily-warmup"),
    },
    {
      id: "daily-chrono",
      period: "daily",
      title: "Sprint Chrono 15s",
      desc: "Terminer 1 partie avec le Chrono 15s activé",
      xpReward: 450,
      current: Math.min(1, state.daily.chronoGames),
      target: 1,
      completed: state.daily.chronoGames >= 1,
      claimed: state.daily.claimedIds.includes("daily-chrono"),
    },
    {
      id: "daily-explorer",
      period: "daily",
      title: "Cinéphile du Jour",
      desc: "Consulter ou tagger 2 animés aujourd'hui",
      xpReward: 300,
      current: Math.min(2, state.daily.animeActivity),
      target: 2,
      completed: state.daily.animeActivity >= 2,
      claimed: state.daily.claimedIds.includes("daily-explorer"),
    },
    {
      id: "weekly-poly",
      period: "weekly",
      title: "Touche-à-Tout",
      desc: "Jouer à 3 modes de jeu différents cette semaine",
      xpReward: 1500,
      current: Math.min(3, state.weekly.distinctGames.length),
      target: 3,
      completed: state.weekly.distinctGames.length >= 3,
      claimed: state.weekly.claimedIds.includes("weekly-poly"),
    },
    {
      id: "weekly-scorer",
      period: "weekly",
      title: "Scoreur de la Semaine",
      desc: "Cumuler 1 500 points en mini-jeux cette semaine",
      xpReward: 2500,
      current: Math.min(1500, state.weekly.scoreSum),
      target: 1500,
      completed: state.weekly.scoreSum >= 1500,
      claimed: state.weekly.claimedIds.includes("weekly-scorer"),
    },
    {
      id: "weekly-community",
      period: "weekly",
      title: "Membre Actif",
      desc: "Participer à 3 actions (sondage, bingo, collection ou moment)",
      xpReward: 1200,
      current: Math.min(3, state.weekly.communityActions),
      target: 3,
      completed: state.weekly.communityActions >= 3,
      claimed: state.weekly.claimedIds.includes("weekly-community"),
    },
  ];
}

export function claimQuestReward(questId: string): GameRoundOutcome | null {
  const state = readQuestState();
  const quests = computeNocturiaQuests(state);
  const quest = quests.find((q) => q.id === questId);
  if (!quest || !quest.completed || quest.claimed) return null;

  if (quest.period === "daily") {
    writeQuestState({
      ...state,
      daily: { ...state.daily, claimedIds: [...state.daily.claimedIds, quest.id] },
    });
  } else {
    writeQuestState({
      ...state,
      weekly: { ...state.weekly, claimedIds: [...state.weekly.claimedIds, quest.id] },
    });
  }

  const currentExtras = readExtras();
  const prevRank = getPlayerRank(currentExtras.gameStats.totalXp);
  const nextTotalXp = currentExtras.gameStats.totalXp + quest.xpReward;
  const nextRank = getPlayerRank(nextTotalXp);

  updateExtras((prev) => ({
    ...prev,
    gameStats: {
      ...prev.gameStats,
      totalXp: prev.gameStats.totalXp + quest.xpReward,
    },
  }));

  return {
    xpGain: quest.xpReward,
    prevRank,
    nextRank,
    rankedUp: nextRank.level > prevRank.level,
    totalXp: nextTotalXp,
  };
}

export function useNocturiaQuests(): NocturiaQuest[] {
  const [state, setState] = useState<QuestTrackingState>(defaultQuestState);

  const refresh = useCallback(() => {
    setState(readQuestState());
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(QUEST_CHANGE_EVENT, refresh);
    const onStorage = (event: StorageEvent) => {
      if (event.key === QUEST_STORAGE_KEY) refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(QUEST_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  return computeNocturiaQuests(state);
}

export { EXTRAS_LOCAL_MUTATION_EVENT };
