import type { Media, Season } from "@/lib/anilist";
import type { WatchListEntry, WatchStatus } from "@/lib/profiles";

export type DecadeId = "all" | "2020s" | "2010s" | "2000s" | "1990s" | "classic";

export interface DecadeOption {
  id: DecadeId;
  label: string;
  minYear: number;
  maxYear: number;
}

export const DECADE_OPTIONS: readonly DecadeOption[] = [
  { id: "all", label: "Toutes époques", minYear: 1900, maxYear: 2100 },
  { id: "2020s", label: "2020s", minYear: 2020, maxYear: 2029 },
  { id: "2010s", label: "2010s", minYear: 2010, maxYear: 2019 },
  { id: "2000s", label: "2000s", minYear: 2000, maxYear: 2009 },
  { id: "1990s", label: "90s", minYear: 1990, maxYear: 1999 },
  { id: "classic", label: "Classiques <90", minYear: 1900, maxYear: 1989 },
] as const;

export interface SavedCataloguePreset {
  id: string;
  name: string;
  createdAt: number;
  q?: string | undefined;
  genre?: string | undefined;
  year?: number | undefined;
  season?: Season | undefined;
  format?: string | undefined;
  sort?: string | undefined;
  minScore?: number | undefined;
  decade?: DecadeId | undefined;
}

const VALID_DECADES = new Set<string>(DECADE_OPTIONS.map((d) => d.id));

export function normalizeSavedPresets(raw: unknown): SavedCataloguePreset[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedCataloguePreset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec["name"] === "string" ? rec["name"].trim().slice(0, 32) : "";
    if (!name) continue;
    const id =
      typeof rec["id"] === "string" && rec["id"].trim()
        ? rec["id"].trim()
        : `preset-${out.length + 1}`;
    const createdAt = typeof rec["createdAt"] === "number" ? rec["createdAt"] : Date.now();
    const preset: SavedCataloguePreset = { id, name, createdAt };
    if (typeof rec["q"] === "string" && rec["q"].trim()) preset.q = rec["q"].trim();
    if (typeof rec["genre"] === "string" && rec["genre"].trim()) preset.genre = rec["genre"].trim();
    if (typeof rec["year"] === "number" && Number.isInteger(rec["year"])) preset.year = rec["year"];
    if (typeof rec["season"] === "string" && rec["season"].trim()) {
      preset.season = rec["season"].trim() as Season;
    }
    if (typeof rec["format"] === "string" && rec["format"].trim()) {
      preset.format = rec["format"].trim();
    }
    if (typeof rec["sort"] === "string" && rec["sort"].trim()) preset.sort = rec["sort"].trim();
    if (typeof rec["minScore"] === "number" && rec["minScore"] > 0) {
      preset.minScore = rec["minScore"];
    }
    if (typeof rec["decade"] === "string" && VALID_DECADES.has(rec["decade"])) {
      preset.decade = rec["decade"] as DecadeId;
    }
    out.push(preset);
    if (out.length >= 12) break;
  }
  return out;
}

export function addSavedPreset(
  existing: readonly SavedCataloguePreset[],
  input: Omit<SavedCataloguePreset, "id" | "createdAt"> & { id?: string; createdAt?: number },
): SavedCataloguePreset[] {
  const cleanName = input.name.trim().slice(0, 32);
  if (!cleanName) return [...existing];
  const next: SavedCataloguePreset = {
    ...input,
    id: input.id ?? `preset-${Date.now().toString(36)}`,
    name: cleanName,
    createdAt: input.createdAt ?? Date.now(),
  };
  const deduped = existing.filter((p) => p.name.toLowerCase() !== cleanName.toLowerCase());
  return [next, ...deduped].slice(0, 12);
}

export function removeSavedPreset(
  existing: readonly SavedCataloguePreset[],
  id: string,
): SavedCataloguePreset[] {
  return existing.filter((p) => p.id !== id);
}

export function matchesDecade(year: number | null | undefined, decade: DecadeId): boolean {
  if (decade === "all") return true;
  if (typeof year !== "number" || !Number.isFinite(year)) return false;
  const opt = DECADE_OPTIONS.find((d) => d.id === decade);
  if (!opt) return true;
  return year >= opt.minYear && year <= opt.maxYear;
}

export interface ClientCatalogueFilterOptions {
  minScore?: number | undefined;
  excludeGenres?: readonly string[] | undefined;
  hideIds?: ReadonlySet<number> | undefined;
  decade?: DecadeId | undefined;
  maxEpisodes?: number | undefined;
}

export function filterCatalogueMedia(
  media: readonly Media[],
  opts: ClientCatalogueFilterOptions,
): Media[] {
  const minScore = opts.minScore ?? 0;
  const excluded = new Set((opts.excludeGenres ?? []).map((g) => g.toLowerCase()));
  const hideIds = opts.hideIds;
  const decade = opts.decade ?? "all";
  const maxEpisodes = opts.maxEpisodes ?? 0;

  return media.filter((m) => {
    if (hideIds && hideIds.has(m.id)) return false;
    if (minScore > 0) {
      const scoreTen = m.averageScore ? m.averageScore / 10 : 0;
      if (scoreTen < minScore) return false;
    }
    if (excluded.size > 0) {
      if (m.genres.some((g) => excluded.has(g.toLowerCase()))) return false;
    }
    if (decade !== "all" && !matchesDecade(m.seasonYear, decade)) return false;
    if (maxEpisodes > 0 && typeof m.episodes === "number" && m.episodes > maxEpisodes) {
      return false;
    }
    return true;
  });
}

export function formatCatalogueExportList(media: readonly Media[]): string {
  return media
    .map((m, idx) => {
      const title = m.title.english ?? m.title.romaji ?? m.title.native ?? `Anime #${m.id}`;
      const score = m.averageScore ? ` — ${(m.averageScore / 10).toFixed(1)}/10` : "";
      const year = m.seasonYear ? ` (${m.seasonYear})` : "";
      return `${idx + 1}. ${title}${year}${score}`;
    })
    .join("\n");
}

export interface RankingProgressStats {
  total: number;
  watchedCount: number;
  unseenCount: number;
  completionPct: number;
  averageScore: number | null;
  scoreGapTop2: number | null;
}

export function computeRankingProgress(
  mediaList: readonly Media[],
  watchedIds: ReadonlySet<number>,
): RankingProgressStats {
  const total = mediaList.length;
  if (total === 0) {
    return {
      total: 0,
      watchedCount: 0,
      unseenCount: 0,
      completionPct: 0,
      averageScore: null,
      scoreGapTop2: null,
    };
  }
  let watchedCount = 0;
  let scoreSum = 0;
  let scoreCount = 0;
  for (const m of mediaList) {
    if (watchedIds.has(m.id)) watchedCount++;
    if (typeof m.averageScore === "number" && m.averageScore > 0) {
      scoreSum += m.averageScore / 10;
      scoreCount++;
    }
  }
  const firstScore = mediaList[0]?.averageScore ?? null;
  const secondScore = mediaList[1]?.averageScore ?? null;
  const scoreGapTop2 =
    firstScore !== null && secondScore !== null
      ? Number(Math.abs(firstScore - secondScore) / 10)
      : null;

  return {
    total,
    watchedCount,
    unseenCount: total - watchedCount,
    completionPct: Math.round((watchedCount / total) * 100),
    averageScore: scoreCount > 0 ? Number((scoreSum / scoreCount).toFixed(2)) : null,
    scoreGapTop2: scoreGapTop2 !== null ? Number(scoreGapTop2.toFixed(1)) : null,
  };
}

export type CommandCategory = "studio" | "navigation" | "confort" | "minuteur";

export interface CommandAction {
  id: string;
  slash: string;
  label: string;
  description: string;
  category: CommandCategory;
  keywords: readonly string[];
  routeTo?: string | undefined;
  routeTab?: "scene" | "jukebox" | "encyclopedie" | "tierlist" | "roue" | undefined;
  actionId?:
    | "surprise"
    | "compare"
    | "cinema"
    | "warm"
    | "privacy"
    | "spoiler"
    | "grain"
    | "sleep-15"
    | "sleep-30"
    | "sleep-60"
    | "sleep-off"
    | undefined;
}

export const COMMAND_ACTIONS: readonly CommandAction[] = [
  {
    id: "cmd-outils",
    slash: "/outils",
    label: "Atelier & Outils",
    description: "Retrouver une scène, musiques, Tier List, roue et bilan",
    category: "studio",
    keywords: ["studio", "outils", "tools", "hub", "atelier"],
    routeTo: "/outils",
  },
  {
    id: "cmd-scene",
    slash: "/scene",
    label: "Retrouver une scène",
    description: "Identifier un animé à partir d'une capture d'écran",
    category: "studio",
    keywords: ["scene", "image", "capture", "trace", "retrouver"],
    routeTo: "/outils",
    routeTab: "scene",
  },
  {
    id: "cmd-jukebox",
    slash: "/jukebox",
    label: "Génériques & OST",
    description: "Écouter les openings, endings et bandes originales",
    category: "studio",
    keywords: ["musique", "opening", "ending", "ost", "jukebox", "yoasobi"],
    routeTo: "/outils",
    routeTab: "jukebox",
  },
  {
    id: "cmd-tierlist",
    slash: "/tierlist",
    label: "Classement Tier List",
    description: "Classer vos animés de S à D et partager l'image",
    category: "studio",
    keywords: ["tier", "rang", "classement", "liste"],
    routeTo: "/outils",
    routeTab: "tierlist",
  },
  {
    id: "cmd-roue",
    slash: "/roue",
    label: "Roue & Bilan animé",
    description: "Tirer un animé au sort ou créer votre carte bilan",
    category: "studio",
    keywords: ["roue", "hasard", "wrapped", "marathon", "planner", "bilan"],
    routeTo: "/outils",
    routeTab: "roue",
  },
  {
    id: "cmd-encyclopedie",
    slash: "/encyclopedie",
    label: "Personnages, Studios & Actus",
    description: "Explorer personnages, doubleurs, studios et actualités",
    category: "studio",
    keywords: ["personnage", "studio", "seiyuu", "wiki", "mappa", "ufotable", "actus"],
    routeTo: "/outils",
    routeTab: "encyclopedie",
  },
  {
    id: "cmd-jeux",
    slash: "/jeux",
    label: "Jeux animé",
    description: "Blind test, défi du jour, quiz et duel de notes",
    category: "navigation",
    keywords: ["jeux", "arcade", "quiz", "blindtest", "defi", "xp"],
    routeTo: "/jeux",
  },
  {
    id: "cmd-catalogue",
    slash: "/catalogue",
    label: "Catalogue complet",
    description: "Filtrer des milliers d'animés par genre et époque",
    category: "navigation",
    keywords: ["catalogue", "archives", "rechercher", "filtrer"],
    routeTo: "/catalogue",
  },
  {
    id: "cmd-populaires",
    slash: "/populaires",
    label: "Classements & Palmarès",
    description: "Top populaires, mieux notés, tendances et films",
    category: "navigation",
    keywords: ["top", "populaires", "classement", "podium", "films"],
    routeTo: "/populaires",
  },
  {
    id: "cmd-saison",
    slash: "/saison",
    label: "Calendrier de saison",
    description: "Sorties hebdomadaires et export calendrier .ics",
    category: "navigation",
    keywords: ["saison", "calendrier", "simulcast", "planning", "ics"],
    routeTo: "/saison",
  },
  {
    id: "cmd-communaute",
    slash: "/actus",
    label: "Communauté & Actus Animé",
    description: "Actualités françaises en direct, sondages et bingo",
    category: "navigation",
    keywords: ["communaute", "actus", "news", "sondage", "bingo"],
    routeTo: "/communaute",
  },
  {
    id: "cmd-maliste",
    slash: "/ma-liste",
    label: "Ma Liste & Collections",
    description: "Gérer ta progression, tes favoris et exports CSV",
    category: "navigation",
    keywords: ["liste", "watchlist", "favoris", "progression"],
    routeTo: "/ma-liste",
  },
  {
    id: "cmd-profil",
    slash: "/profil",
    label: "Mon Profil & Passeport",
    description: "Statistiques, badges, série quotidienne et avatar",
    category: "navigation",
    keywords: ["profil", "compte", "badges", "stats", "avatar"],
    routeTo: "/profil",
  },
  {
    id: "cmd-ia",
    slash: "/ia",
    label: "Assistant Cinéma Nocturia",
    description: "Recommandations personnalisées selon ton humeur",
    category: "navigation",
    keywords: ["ia", "assistant", "conseil", "recommandation"],
    routeTo: "/ia",
  },
  {
    id: "cmd-parametres",
    slash: "/parametres",
    label: "Paramètres & Thèmes",
    description: "Couleurs, polices, lecteur cinéma et confort",
    category: "navigation",
    keywords: ["parametres", "theme", "reglages", "apparence"],
    routeTo: "/parametres",
  },
  {
    id: "cmd-surprise",
    slash: "/surprise",
    label: "Animé surprise aléatoire",
    description: "Ouvrir immédiatement un animé choisi au hasard",
    category: "confort",
    keywords: ["surprise", "random", "hasard", "aleatoire"],
    actionId: "surprise",
  },
  {
    id: "cmd-compare",
    slash: "/comparer",
    label: "Comparateur 1v1",
    description: "Afficher le duel statistique entre deux animés",
    category: "confort",
    keywords: ["comparer", "duel", "versus", "vs"],
    actionId: "compare",
  },
  {
    id: "cmd-cinema",
    slash: "/cinema",
    label: "Basculer Mode Cinéma",
    description: "Assombrir l'interface pour le visionnage nocturne",
    category: "confort",
    keywords: ["cinema", "sombre", "nuit", "ambiance"],
    actionId: "cinema",
  },
  {
    id: "cmd-warm",
    slash: "/nuit",
    label: "Basculer Filtre Nuit Chaude",
    description: "Réduire la lumière bleue le soir",
    category: "confort",
    keywords: ["nuit", "chaud", "lumiere", "bleue", "yeux"],
    actionId: "warm",
  },
  {
    id: "cmd-privacy",
    slash: "/discret",
    label: "Basculer Mode Discret",
    description: "Flouter les affiches en lieu public",
    category: "confort",
    keywords: ["discret", "flou", "prive", "privacy"],
    actionId: "privacy",
  },
  {
    id: "cmd-spoiler",
    slash: "/spoiler",
    label: "Basculer Anti-Spoiler",
    description: "Masquer les synopsis et notes détaillées",
    category: "confort",
    keywords: ["spoiler", "anti-spoiler", "masquer", "synopsis"],
    actionId: "spoiler",
  },
  {
    id: "cmd-grain",
    slash: "/grain",
    label: "Basculer Grain Pellicule 35mm",
    description: "Texture argentique subtile en arrière-plan",
    category: "confort",
    keywords: ["grain", "film", "pellicule", "cinema"],
    actionId: "grain",
  },
  {
    id: "cmd-sleep-15",
    slash: "/sommeil-15",
    label: "Minuteur sommeil : 15 min",
    description: "Afficher un rappel repos dans 15 minutes",
    category: "minuteur",
    keywords: ["sommeil", "timer", "minuteur", "15", "dormir"],
    actionId: "sleep-15",
  },
  {
    id: "cmd-sleep-30",
    slash: "/sommeil-30",
    label: "Minuteur sommeil : 30 min",
    description: "Afficher un rappel repos dans 30 minutes",
    category: "minuteur",
    keywords: ["sommeil", "timer", "minuteur", "30", "dormir"],
    actionId: "sleep-30",
  },
  {
    id: "cmd-sleep-60",
    slash: "/sommeil-60",
    label: "Minuteur sommeil : 60 min",
    description: "Afficher un rappel repos dans 1 heure",
    category: "minuteur",
    keywords: ["sommeil", "timer", "minuteur", "60", "heure"],
    actionId: "sleep-60",
  },
] as const;

export function isSlashCommandQuery(query: string): boolean {
  return query.trim().startsWith("/");
}

export function filterCommandActions(
  query: string,
  commands: readonly CommandAction[] = COMMAND_ACTIONS,
): CommandAction[] {
  const clean = query.trim().toLowerCase().replace(/^\/+/, "");
  if (!clean) return [...commands];
  return commands.filter((cmd) => {
    const slashCore = cmd.slash.replace(/^\//, "").toLowerCase();
    if (slashCore.includes(clean)) return true;
    if (cmd.label.toLowerCase().includes(clean)) return true;
    if (cmd.description.toLowerCase().includes(clean)) return true;
    return cmd.keywords.some((k) => k.toLowerCase().includes(clean));
  });
}

export type PlayerVideoFilterId = "standard" | "cinema" | "vibrant" | "soft-night" | "noir";

export interface PlayerVideoFilter {
  id: PlayerVideoFilterId;
  label: string;
  desc: string;
  cssFilter: string;
}

export const PLAYER_VIDEO_FILTERS: readonly PlayerVideoFilter[] = [
  { id: "standard", label: "Standard", desc: "Rendu original sans retouche", cssFilter: "none" },
  {
    id: "cinema",
    label: "Cinéma 35mm",
    desc: "Contraste profond et noirs soutenus",
    cssFilter: "contrast(1.12) saturate(1.08) brightness(0.97)",
  },
  {
    id: "vibrant",
    label: "Vif HDR",
    desc: "Couleurs éclatantes pour l'animation",
    cssFilter: "saturate(1.28) contrast(1.06)",
  },
  {
    id: "soft-night",
    label: "Nuit Douce",
    desc: "Luminosité adoucie et teinte chaude",
    cssFilter: "brightness(0.88) sepia(0.14) saturate(0.95)",
  },
  {
    id: "noir",
    label: "Noir & Blanc",
    desc: "Projection monochrome artistique",
    cssFilter: "grayscale(1) contrast(1.18)",
  },
] as const;

export function getPlayerVideoFilterCss(id: PlayerVideoFilterId): string {
  return PLAYER_VIDEO_FILTERS.find((f) => f.id === id)?.cssFilter ?? "none";
}

export type AmbientGlowPresetId = "auto" | "violet" | "gold" | "cyan" | "ruby";

export interface AmbientGlowPreset {
  id: AmbientGlowPresetId;
  label: string;
  hex: string | null;
  swatchHex: string;
}

export const AMBIENT_GLOW_PRESETS: readonly AmbientGlowPreset[] = [
  { id: "auto", label: "Auto Thème", hex: null, swatchHex: "#8b5cf6" },
  { id: "violet", label: "Violet Nocturia", hex: "#8b5cf6", swatchHex: "#8b5cf6" },
  { id: "gold", label: "Or Cinéma", hex: "#e5a93c", swatchHex: "#e5a93c" },
  { id: "cyan", label: "Cyan Nuit", hex: "#38bdf8", swatchHex: "#38bdf8" },
  { id: "ruby", label: "Rubis Salle", hex: "#f43f5e", swatchHex: "#f43f5e" },
] as const;

export function getAmbientGlowHex(id: AmbientGlowPresetId): string | null {
  return AMBIENT_GLOW_PRESETS.find((p) => p.id === id)?.hex ?? null;
}

export const PLAYER_SHORTCUTS = [
  { key: "G", label: "Éclairage cinéma ambiant" },
  { key: "L", label: "Éteindre / rallumer les lumières" },
  { key: "F", label: "Mode Focus sans distraction" },
  { key: "W", label: "Largeur Cinéma / Standard" },
] as const;

export interface StatusSegment {
  status: WatchStatus;
  count: number;
  pct: number;
  colorClass: string;
}

const STATUS_META: readonly { status: WatchStatus; colorClass: string }[] = [
  { status: "En cours", colorClass: "bg-primary" },
  { status: "Terminés", colorClass: "bg-emerald-400" },
  { status: "À voir", colorClass: "bg-sky-400" },
  { status: "Favoris", colorClass: "bg-amber-400" },
] as const;

export function computeStatusBreakdown(watchList: readonly Pick<WatchListEntry, "status">[]): {
  total: number;
  segments: StatusSegment[];
} {
  const total = watchList.length;
  const counts = new Map<WatchStatus, number>();
  for (const item of watchList) {
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }
  const segments = STATUS_META.map(({ status, colorClass }) => {
    const count = counts.get(status) ?? 0;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return { status, count, pct, colorClass };
  });
  return { total, segments };
}

export interface ActivityDayCell {
  dateKey: string;
  label: string;
  count: number;
  level: 0 | 1 | 2 | 3;
}

function toIsoDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function buildActivityHeatmap(
  timestamps: readonly number[],
  days = 28,
  nowMs: number = Date.now(),
): ActivityDayCell[] {
  const safeDays = Math.max(7, Math.min(56, Math.round(days)));
  const countsByKey = new Map<string, number>();
  for (const ts of timestamps) {
    if (typeof ts !== "number" || !Number.isFinite(ts) || ts <= 0) continue;
    const key = toIsoDateKey(ts);
    countsByKey.set(key, (countsByKey.get(key) ?? 0) + 1);
  }

  const cells: ActivityDayCell[] = [];
  const dayMs = 24 * 60 * 60 * 1000;
  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const targetMs = nowMs - offset * dayMs;
    const dateKey = toIsoDateKey(targetMs);
    const count = countsByKey.get(dateKey) ?? 0;
    const level: 0 | 1 | 2 | 3 = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3;
    const [, m, d] = dateKey.split("-");
    cells.push({
      dateKey,
      label: `${d}/${m}`,
      count,
      level,
    });
  }
  return cells;
}

export interface ProfileHonorTitle {
  id: string;
  label: string;
  requirement: string;
  unlocked: boolean;
}

export function getUnlockedProfileTitles(input: {
  episodesWatched: number;
  watchListCount: number;
  xp: number;
  streakDays: number;
  unlockedBadges: number;
}): ProfileHonorTitle[] {
  return [
    {
      id: "spectateur",
      label: "Spectateur Nocturne",
      requirement: "Disponible dès l'arrivée",
      unlocked: true,
    },
    {
      id: "explorateur",
      label: "Explorateur de Saisons",
      requirement: "Suivre au moins 5 animés",
      unlocked: input.watchListCount >= 5,
    },
    {
      id: "marathonien",
      label: "Marathonien 24 FPS",
      requirement: "Regarder 25 épisodes",
      unlocked: input.episodesWatched >= 25,
    },
    {
      id: "gardien-arcade",
      label: "Champion d'Arcade",
      requirement: "Atteindre 300 XP aux Mini-Jeux",
      unlocked: input.xp >= 300,
    },
    {
      id: "fidele",
      label: "Habitué du Salon",
      requirement: "Série quotidienne de 3 jours",
      unlocked: input.streakDays >= 3,
    },
    {
      id: "projectionniste",
      label: "Maître Projectionniste",
      requirement: "Débloquer 6 trophées Nocturia",
      unlocked: input.unlockedBadges >= 6,
    },
    {
      id: "legende",
      label: "Légende Nocturia",
      requirement: "Regarder 100 épisodes ou 1 200 XP",
      unlocked: input.episodesWatched >= 100 || input.xp >= 1200,
    },
  ];
}

export interface ProfileBackupValidation {
  valid: boolean;
  summary: string;
  exportedAt?: string | undefined;
  watchListCount?: number | undefined;
}

export function validateProfileBackupJson(raw: string): ProfileBackupValidation {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { valid: false, summary: "Format JSON non reconnu." };
    }
    const rec = parsed as Record<string, unknown>;
    if (rec["app"] !== "nocturia") {
      return { valid: false, summary: "Ce fichier ne provient pas d'un export Nocturia." };
    }
    const exportedAt = typeof rec["exportedAt"] === "string" ? rec["exportedAt"] : undefined;
    const list = Array.isArray(rec["watchList"]) ? rec["watchList"] : [];
    return {
      valid: true,
      summary: `Sauvegarde valide (${list.length} animés).`,
      exportedAt,
      watchListCount: list.length,
    };
  } catch {
    return { valid: false, summary: "JSON invalide ou corrompu." };
  }
}

export function formatSessionClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function computeGoalProgress(
  watchedInSession: number,
  goalEpisodes: number,
): { pct: number; remaining: number; completed: boolean } {
  const safeGoal = Math.max(1, Math.round(goalEpisodes));
  const safeWatched = Math.max(0, Math.round(watchedInSession));
  const pct = Math.min(100, Math.round((safeWatched / safeGoal) * 100));
  const remaining = Math.max(0, safeGoal - safeWatched);
  return {
    pct,
    remaining,
    completed: safeWatched >= safeGoal,
  };
}
