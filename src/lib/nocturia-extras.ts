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
}

const STORAGE_KEY = "nocturia.extras.v1";
const CHANGE_EVENT = "nocturia:extras-changed";
const EXTRAS_LOCAL_MUTATION_EVENT = "nocturia:extras-local-mutation";
const COMPARE_OPEN_EVENT = "nocturia:open-comparator";
const SLEEP_TIMER_EVENT = "nocturia:sleep-timer";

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
  writeExtras(
    {
      ...DEFAULT_EXTRAS,
      ...cloud,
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
    state.yearlyGoalEpisodes !== DEFAULT_EXTRAS.yearlyGoalEpisodes
  );
}

export function updateExtras(updater: (prev: NocturiaExtrasState) => NocturiaExtrasState): void {
  const prev = readExtras();
  const next = updater(prev);
  writeExtras(next);
}

export function touchDailyStreak(): void {
  if (typeof window === "undefined") return;
  const today = todayKey();
  const prev = readExtras();
  if (prev.lastActiveDate === today) return;
  const streakDays = prev.lastActiveDate === yesterdayKey() ? prev.streakDays + 1 : 1;
  const bestStreakDays = Math.max(prev.bestStreakDays, streakDays);
  writeExtras({ ...prev, streakDays, bestStreakDays, lastActiveDate: today });
}

export function recordRecentlyViewed(item: Omit<RecentlyViewedAnime, "viewedAt">): void {
  updateExtras((prev) => {
    const filtered = prev.recentlyViewed.filter((entry) => entry.id !== item.id);
    return {
      ...prev,
      recentlyViewed: [{ ...item, viewedAt: Date.now() }, ...filtered].slice(0, 12),
    };
  });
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

export function createCollection(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const id = `col_${Date.now().toString(36)}`;
  updateExtras((prev) => ({
    ...prev,
    collections: [
      { id, name: trimmed.slice(0, 40), animeIds: [], createdAt: Date.now() },
      ...prev.collections,
    ].slice(0, 12),
  }));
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

export function addXp(amount: number): void {
  const safe = Math.max(0, Math.round(amount));
  if (safe <= 0) return;
  updateExtras((prev) => ({
    ...prev,
    gameStats: {
      ...prev.gameStats,
      totalXp: prev.gameStats.totalXp + safe,
      gamesPlayed: prev.gameStats.gamesPlayed + 1,
    },
  }));
}

export function recordGameRound(
  gameId: string,
  gameLabel: string,
  score: number,
  streak: number,
): void {
  const xpGain = Math.max(10, score);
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
}

export function voteInPoll(pollId: string, optionId: string): void {
  updateExtras((prev) => ({
    ...prev,
    pollVotes: { ...prev.pollVotes, [pollId]: optionId },
  }));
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
}

export function resetBingo(): void {
  updateExtras((prev) => ({ ...prev, bingoChecked: [] }));
}

export function setGlobalSleepTimer(minutes: number): void {
  if (typeof window === "undefined") return;
  const endsAt = minutes > 0 ? Date.now() + minutes * 60 * 1000 : null;
  window.dispatchEvent(new CustomEvent(SLEEP_TIMER_EVENT, { detail: { endsAt, minutes } }));
}

export function getPlayerRank(xp: number): { label: string; nextXp: number; level: number } {
  const rawLevel = Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
  const level = Math.min(1000, Math.max(1, rawLevel));
  const nextXp = level >= 1000 ? 10000000 : level * level * 100;

  let label = "Novice";
  if (level >= 950) label = "Divinité Suprême du Cosmos";
  else if (level >= 850) label = "Souverain Éternel";
  else if (level >= 700) label = "Empereur Légendaire";
  else if (level >= 500) label = "Seigneur des Mondes Animés";
  else if (level >= 350) label = "Titan de l'Animation";
  else if (level >= 200) label = "Maître Otaku Suprême";
  else if (level >= 100) label = "Expert Connaisseur Elite";
  else if (level >= 50) label = "Explorateur Aguerri";
  else if (level >= 20) label = "Otaku Confirmé";
  else if (level >= 5) label = "Aventurier";

  return { label, nextXp, level };
}

export type BadgeRarity = "commun" | "rare" | "epique" | "legendaire" | "mythique" | "divin";

export interface NocturiaBadge {
  id: string;
  title: string;
  desc: string;
  rarity: BadgeRarity;
  category: "streaming" | "arcade" | "rpg" | "community" | "ai" | "profile" | "secret" | "global";
  unlocked: boolean;
}

export function computeNocturiaBadges(input: {
  watchListCount: number;
  episodesWatched: number;
  notesCount: number;
  extras: NocturiaExtrasState;
}): NocturiaBadge[] {
  const { watchListCount, episodesWatched, notesCount, extras } = input;
  const taggedCount = Object.keys(extras.tagsByAnime).length;
  const xp = extras.gameStats.totalXp;
  const gamesPlayed = extras.gameStats.gamesPlayed;

  const rarities: BadgeRarity[] = ["commun", "rare", "epique", "legendaire", "mythique", "divin"];
  const categories: (
    "streaming" | "arcade" | "rpg" | "community" | "ai" | "profile" | "secret" | "global"
  )[] = ["streaming", "arcade", "rpg", "community", "ai", "profile", "secret", "global"];

  const badges: NocturiaBadge[] = [
    {
      id: "first-step",
      title: "Premier Pas",
      desc: "Avoir au moins 1 animé dans Ma Liste",
      rarity: "commun",
      category: "streaming",
      unlocked: watchListCount >= 1,
    },
    {
      id: "collector",
      title: "Collectionneur",
      desc: "Suivre 10 animés ou plus",
      rarity: "rare",
      category: "streaming",
      unlocked: watchListCount >= 10,
    },
    {
      id: "binge-watcher",
      title: "Marathonien",
      desc: "Regarder 25 épisodes au total",
      rarity: "rare",
      category: "streaming",
      unlocked: episodesWatched >= 25,
    },
    {
      id: "veteran",
      title: "Cinéphile Nocturne",
      desc: "Regarder 100 épisodes au total",
      rarity: "epique",
      category: "streaming",
      unlocked: episodesWatched >= 100,
    },
    {
      id: "critic",
      title: "Critique Éclairé",
      desc: "Noter ou commenter un animé",
      rarity: "commun",
      category: "community",
      unlocked: notesCount >= 1,
    },
    {
      id: "curator",
      title: "Archiviste",
      desc: "Créer une collection personnalisée",
      rarity: "rare",
      category: "profile",
      unlocked: extras.collections.length >= 1,
    },
    {
      id: "tagger",
      title: "Étiqueteur Pro",
      desc: "Ajouter des tags personnels à un animé",
      rarity: "commun",
      category: "profile",
      unlocked: taggedCount >= 1,
    },
    {
      id: "gamer",
      title: "Joueur d'Arcade",
      desc: "Terminer une partie dans les Mini-Jeux",
      rarity: "commun",
      category: "arcade",
      unlocked: gamesPlayed >= 1,
    },
    {
      id: "quiz-master",
      title: "Maître du Quiz",
      desc: "Atteindre 500 XP aux Mini-Jeux",
      rarity: "epique",
      category: "arcade",
      unlocked: xp >= 500,
    },
    {
      id: "rpg-hero",
      title: "Héros du Solstice",
      desc: "Explorer l'aventure RPG 2D de fin d'année",
      rarity: "legendaire",
      category: "rpg",
      unlocked: xp >= 200,
    },
    {
      id: "streak-3",
      title: "Habitué de la Salle",
      desc: "Visiter Nocturia 3 jours de suite",
      rarity: "rare",
      category: "global",
      unlocked: extras.bestStreakDays >= 3,
    },
    {
      id: "community",
      title: "Voix du Public",
      desc: "Voter dans un sondage communautaire",
      rarity: "commun",
      category: "community",
      unlocked: Object.keys(extras.pollVotes).length >= 1,
    },
    {
      id: "bingo",
      title: "Chasseur de Bingo",
      desc: "Cocher 3 cases du Bingo saisonnier",
      rarity: "rare",
      category: "global",
      unlocked: extras.bingoChecked.length >= 3,
    },
  ];

  // Generate over 2,000 unlockable badges across categories and rarities
  for (let i = 1; i <= 2050; i++) {
    const rarityIndex = Math.floor(i / 350) % rarities.length;
    const rarity = rarities[rarityIndex] ?? "commun";
    const category = categories[i % categories.length] ?? "global";
    const requiredXp = i * 20;
    const unlocked = xp >= requiredXp || (i <= 40 && episodesWatched >= i);

    badges.push({
      id: `badge-proc-${i}`,
      title: `Badge Gloire #${i}`,
      desc: `Atteindre le rang de maîtrise #${i} sur Nocturia (${requiredXp} XP requis).`,
      rarity,
      category,
      unlocked,
    });
  }

  return badges;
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

export { COMPARE_OPEN_EVENT, EXTRAS_LOCAL_MUTATION_EVENT, SLEEP_TIMER_EVENT };
