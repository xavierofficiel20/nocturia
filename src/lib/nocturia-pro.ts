import type { AniListRelationMedia, Media, MediaDetail } from "./anilist";
import type { WatchListEntry, HistoryItem } from "./profiles";
import type { AnimePersonalNote } from "./anime-notes";
import type { DecadeId } from "./nocturia-wave2";

/* ============================================================================
   1. Bouclier Anti-Pub / Anti-Popup pour le lecteur HeiwaStream
   ============================================================================ */

export type AdShieldLevel = "strict" | "balanced" | "off";

/**
 * Construit l'attribut HTML `sandbox` pour l'iframe HeiwaStream.
 * - "strict" (défaut) : autorise scripts, same-origin, forms, presentation.
 *   Interdit formellement `allow-popups`, `allow-popups-to-escape-sandbox`,
 *   `allow-top-navigation` et `allow-top-navigation-by-user-activation`.
 *   Bloque 100 % des pop-ups, pop-unders et redirections forcées de l'onglet parent.
 * - "balanced" : ajoute `allow-pointer-lock` / `allow-orientation-lock` pour certains lecteurs.
 * - "off" : désactive le sandbox si un lecteur vidéo externe refuse de démarrer en sandbox.
 */
export function buildHeiwaIframeSandbox(level: AdShieldLevel): string | undefined {
  if (level === "off") return undefined;
  const base = ["allow-scripts", "allow-same-origin", "allow-forms", "allow-presentation"];
  if (level === "balanced") {
    base.push("allow-pointer-lock", "allow-orientation-lock");
  }
  return base.join(" ");
}

const KNOWN_AD_URL_PATTERNS = [
  /doubleclick\.net/i,
  /googlesyndication/i,
  /popads\./i,
  /popcash\./i,
  /propellerads/i,
  /adsterra/i,
  /exoclick/i,
  /juicyads/i,
  /trafficjunky/i,
  /hilltopads/i,
  /monetag/i,
  /onclick/i,
  /bet365|1xbet|stake\.com/i,
  /\/ad[sx]?\//i,
];

export function isSuspiciousAdUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return KNOWN_AD_URL_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/* ============================================================================
   2. Ordre de visionnage (Watch Order) d'une franchise AniList
   ============================================================================ */

export interface WatchOrderStep {
  id: number;
  title: string;
  format: string;
  relationLabel: string;
  year: number | null;
  episodes: number | null;
  status: string | null;
  isCurrent: boolean;
  isMainline: boolean;
  userStatus: WatchListEntry["status"] | null;
  userEpisode: number;
}

const RELATION_FR: Record<string, string> = {
  PREQUEL: "Préquelle",
  SEQUEL: "Suite",
  SIDE_STORY: "Hors-série",
  SPIN_OFF: "Spin-off",
  ALTERNATIVE: "Version alternative",
  SUMMARY: "Film récapitulatif",
  PARENT: "Série principale",
};

const WATCHABLE_FORMATS = new Set(["TV", "TV_SHORT", "MOVIE", "OVA", "ONA", "SPECIAL"]);

export function buildFranchiseWatchOrder(
  media: Pick<
    MediaDetail,
    "id" | "title" | "format" | "seasonYear" | "startDate" | "episodes" | "status" | "relations"
  >,
  watchList: readonly WatchListEntry[] = [],
): WatchOrderStep[] {
  const watchMap = new Map<number, WatchListEntry>(watchList.map((e) => [e.animeId, e]));
  const collected = new Map<
    number,
    {
      node: Pick<
        AniListRelationMedia,
        "id" | "title" | "format" | "seasonYear" | "startDate" | "episodes" | "status"
      >;
      relationType: string;
      depth: number;
      isMainline: boolean;
    }
  >();

  const rootNode = {
    id: media.id,
    title: media.title,
    format: media.format,
    seasonYear: media.seasonYear,
    startDate: media.startDate ?? null,
    episodes: media.episodes,
    status: media.status,
  };
  collected.set(media.id, {
    node: rootNode,
    relationType: "CURRENT",
    depth: 0,
    isMainline: true,
  });

  const walk = (
    edges: { relationType: string; node: AniListRelationMedia }[] | undefined,
    parentDepth: number,
  ) => {
    if (!edges) return;
    for (const edge of edges) {
      const node = edge.node;
      if (!node || !WATCHABLE_FORMATS.has(node.format ?? "")) continue;
      if (
        !["PREQUEL", "SEQUEL", "SIDE_STORY", "SPIN_OFF", "PARENT", "SUMMARY"].includes(
          edge.relationType,
        )
      ) {
        continue;
      }
      const delta =
        edge.relationType === "PREQUEL"
          ? -1
          : edge.relationType === "SEQUEL"
            ? 1
            : edge.relationType === "PARENT"
              ? -0.5
              : 0.5;
      const nextDepth = parentDepth + delta;
      const isMainline =
        (edge.relationType === "PREQUEL" || edge.relationType === "SEQUEL") &&
        (node.format === "TV" || node.format === "TV_SHORT" || node.format === "MOVIE");

      if (!collected.has(node.id)) {
        collected.set(node.id, {
          node,
          relationType: edge.relationType,
          depth: nextDepth,
          isMainline,
        });
        if (node.relations?.edges) {
          walk(node.relations.edges, nextDepth);
        }
      }
    }
  };

  walk(media.relations?.edges, 0);

  if (collected.size <= 1) return [];

  return [...collected.values()]
    .sort((a, b) => {
      const yearA = a.node.seasonYear ?? a.node.startDate?.year ?? 9999;
      const yearB = b.node.seasonYear ?? b.node.startDate?.year ?? 9999;
      if (yearA !== yearB) return yearA - yearB;
      if (a.depth !== b.depth) return a.depth - b.depth;
      return a.node.id - b.node.id;
    })
    .slice(0, 14)
    .map(({ node, relationType, isMainline }) => {
      const entry = watchMap.get(node.id);
      const displayTitle =
        node.title.english ?? node.title.userPreferred ?? node.title.romaji ?? "Sans titre";
      return {
        id: node.id,
        title: displayTitle,
        format: node.format ?? "TV",
        relationLabel:
          node.id === media.id ? "Fiche actuelle" : (RELATION_FR[relationType] ?? "Lié"),
        year: node.seasonYear ?? node.startDate?.year ?? null,
        episodes: node.episodes ?? null,
        status: node.status ?? null,
        isCurrent: node.id === media.id,
        isMainline,
        userStatus: entry?.status ?? null,
        userEpisode: entry?.episode ?? 0,
      };
    });
}

/* ============================================================================
   3. Filtres serveur AniList pour le Catalogue
   ============================================================================ */

export interface AniListServerFilterInput {
  minScore?: number;
  decade?: DecadeId;
  shortOnly?: boolean;
  excludeGenres?: readonly string[];
}

export interface AniListServerFilterVars {
  averageScoreGreater?: number;
  genreNotIn?: string[];
  startDateGreater?: number;
  startDateLesser?: number;
  episodesLesser?: number;
}

export function buildAniListServerFilterVars(
  input: AniListServerFilterInput,
): AniListServerFilterVars {
  const vars: AniListServerFilterVars = {};

  if (typeof input.minScore === "number" && input.minScore > 0) {
    // AniList averageScore is 0-100; e.g. 8.0 => >= 80 => greater: 79
    vars.averageScoreGreater = Math.max(0, Math.round(input.minScore * 10) - 1);
  }

  if (input.excludeGenres && input.excludeGenres.length > 0) {
    vars.genreNotIn = [...new Set(input.excludeGenres.filter(Boolean))];
  }

  if (input.shortOnly) {
    vars.episodesLesser = 14;
  }

  // FuzzyDateInt format: YYYYMMDD
  switch (input.decade) {
    case "2020s":
      vars.startDateGreater = 20200000;
      break;
    case "2010s":
      vars.startDateGreater = 20100000;
      vars.startDateLesser = 20191231;
      break;
    case "2000s":
      vars.startDateGreater = 20000000;
      vars.startDateLesser = 20091231;
      break;
    case "1990s":
      vars.startDateGreater = 19900000;
      vars.startDateLesser = 19991231;
      break;
    case "classic":
      vars.startDateLesser = 19891231;
      break;
    default:
      break;
  }

  return vars;
}

/* ============================================================================
   4. Analytics Profil & Nocturia Wrapped (pour Recharts + Slides PNG)
   ============================================================================ */

export interface ProfileChartDatum {
  name: string;
  value: number;
  color: string;
}

export interface ProfileAnalytics {
  totalAnime: number;
  totalEpisodes: number;
  totalHours: number;
  completedCount: number;
  completionRate: number;
  averageRating: number | null;
  statusData: ProfileChartDatum[];
  ratingDistribution: { label: string; count: number }[];
  languageData: ProfileChartDatum[];
  topGenres: ProfileChartDatum[];
  topStudio: string | null;
  persona: {
    title: string;
    subtitle: string;
  };
}

const STATUS_COLORS: Record<WatchListEntry["status"], string> = {
  "En cours": "#8b5cf6",
  Terminés: "#22c55e",
  "À voir": "#38bdf8",
  Favoris: "#f43f5e",
};

const GENRE_PALETTE = ["#8b5cf6", "#38bdf8", "#22c55e", "#f59e0b", "#ec4899", "#14b8a6"];

export function computeProfileAnalytics(
  watchList: readonly WatchListEntry[],
  notesMap: Record<string, AnimePersonalNote>,
  mediaMetadataById: ReadonlyMap<number, Pick<Media, "genres" | "studios">> = new Map(),
): ProfileAnalytics {
  const totalAnime = watchList.length;
  const totalEpisodes = watchList.reduce((acc, item) => acc + Math.max(0, item.episode), 0);
  const totalHours = Math.round((totalEpisodes * 24) / 60);
  const completedCount = watchList.filter((item) => item.status === "Terminés").length;
  const completionRate = totalAnime > 0 ? Math.round((completedCount / totalAnime) * 100) : 0;

  const statusCounts: Record<WatchListEntry["status"], number> = {
    "En cours": 0,
    Terminés: 0,
    "À voir": 0,
    Favoris: 0,
  };
  const langCounts: Record<"VOSTFR" | "VF" | "VO", number> = { VOSTFR: 0, VF: 0, VO: 0 };
  const genreCounts = new Map<string, number>();
  const studioCounts = new Map<string, number>();

  for (const item of watchList) {
    statusCounts[item.status] = (statusCounts[item.status] ?? 0) + 1;
    langCounts[item.language] = (langCounts[item.language] ?? 0) + 1;
    const meta = mediaMetadataById.get(item.animeId);
    if (meta) {
      for (const g of meta.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
      const studio = meta.studios?.nodes[0]?.name;
      if (studio) {
        studioCounts.set(studio, (studioCounts.get(studio) ?? 0) + 1);
      }
    }
  }

  const ratings = Object.values(notesMap)
    .map((n) => n.rating)
    .filter((r): r is number => typeof r === "number" && r >= 1 && r <= 10);
  const averageRating =
    ratings.length > 0
      ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
      : null;

  const ratingBuckets = [
    { label: "1–4", min: 1, max: 4, count: 0 },
    { label: "5–6", min: 5, max: 6, count: 0 },
    { label: "7–8", min: 7, max: 8, count: 0 },
    { label: "9–10", min: 9, max: 10, count: 0 },
  ];
  for (const r of ratings) {
    const bucket = ratingBuckets.find((b) => r >= b.min && r <= b.max);
    if (bucket) bucket.count += 1;
  }

  const topGenres: ProfileChartDatum[] = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, value], idx) => ({
      name,
      value,
      color: GENRE_PALETTE[idx % GENRE_PALETTE.length]!,
    }));

  const topStudio = [...studioCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  let persona = {
    title: "Explorateur Nocturne",
    subtitle: "Tu découvres tranquillement le catalogue à ton rythme.",
  };
  if (totalEpisodes >= 500) {
    persona = {
      title: "Archiviste Légendaire",
      subtitle: "Des centaines d'épisodes au compteur — rien ne t'échappe.",
    };
  } else if (completionRate >= 65 && completedCount >= 5) {
    persona = {
      title: "Finisseur Implacable",
      subtitle: "Quand tu commences une série, tu vas toujours jusqu'au générique final.",
    };
  } else if (statusCounts["En cours"] >= 6) {
    persona = {
      title: "Jongleur de Saisons",
      subtitle: "Tu suis plusieurs séries en parallèle comme un habitué du simulcast.",
    };
  } else if (averageRating !== null && averageRating >= 8.5) {
    persona = {
      title: "Chasseur de Chefs-d'Œuvre",
      subtitle: "Tu sélectionnes uniquement la crème de l'animation.",
    };
  } else if (totalHours >= 40) {
    persona = {
      title: "Cinéphile de Minuit",
      subtitle: "Tes soirées animés s'enchaînent avec une régularité remarquable.",
    };
  }

  return {
    totalAnime,
    totalEpisodes,
    totalHours,
    completedCount,
    completionRate,
    averageRating,
    statusData: (Object.keys(statusCounts) as WatchListEntry["status"][])
      .map((name) => ({
        name,
        value: statusCounts[name],
        color: STATUS_COLORS[name],
      }))
      .filter((d) => d.value > 0),
    ratingDistribution: ratingBuckets.map(({ label, count }) => ({ label, count })),
    languageData: [
      { name: "VOSTFR", value: langCounts.VOSTFR, color: "#8b5cf6" },
      { name: "VF", value: langCounts.VF, color: "#38bdf8" },
      { name: "VO", value: langCounts.VO, color: "#f59e0b" },
    ].filter((d) => d.value > 0),
    topGenres,
    topStudio,
    persona,
  };
}

/* ============================================================================
   5. Centre de notifications (épisodes sortis + rappels + serveur)
   ============================================================================ */

export interface NotificationItem {
  id: string;
  kind: "episode" | "upcoming" | "review" | "watch_party" | "system";
  title: string;
  body: string;
  linkPath: string;
  animeId?: number;
  coverImage?: string | null;
  createdAt: number;
  read: boolean;
}

export function buildEpisodeNotifications(
  watchList: readonly WatchListEntry[],
  airingMedia: readonly Media[],
  readIds: ReadonlySet<string>,
  nowMs = Date.now(),
): NotificationItem[] {
  const mediaMap = new Map<number, Media>(airingMedia.map((m) => [m.id, m]));
  const items: NotificationItem[] = [];

  for (const entry of watchList) {
    if (entry.status !== "En cours") continue;
    const media = mediaMap.get(entry.animeId);
    if (!media) continue;

    const next = media.nextAiringEpisode;
    const latestAired =
      next && next.episode > 1
        ? next.episode - 1
        : media.status === "FINISHED" && typeof media.episodes === "number"
          ? media.episodes
          : entry.episode;

    const behind = Math.max(0, latestAired - entry.episode);
    const cover = media.coverImage.large ?? media.coverImage.extraLarge ?? entry.coverImage;
    const displayTitle = media.title.english ?? media.title.romaji ?? entry.title;

    if (behind > 0) {
      const id = `ep-behind-${entry.animeId}-${latestAired}`;
      items.push({
        id,
        kind: "episode",
        title: `${displayTitle} — Ép. ${latestAired} dispo`,
        body:
          behind === 1
            ? `Un nouvel épisode est sorti (tu en es à l'ép. ${entry.episode}).`
            : `${behind} nouveaux épisodes à rattraper (dernier sorti : ép. ${latestAired}).`,
        linkPath: `/anime/${entry.animeId}?episode=${entry.episode + 1}`,
        animeId: entry.animeId,
        coverImage: cover,
        createdAt: nowMs - behind * 60_000,
        read: readIds.has(id),
      });
    } else if (
      next &&
      typeof next.timeUntilAiring === "number" &&
      next.timeUntilAiring > 0 &&
      next.timeUntilAiring <= 48 * 3600
    ) {
      const hours = Math.max(1, Math.round(next.timeUntilAiring / 3600));
      const id = `ep-soon-${entry.animeId}-${next.episode}`;
      items.push({
        id,
        kind: "upcoming",
        title: `${displayTitle} — Ép. ${next.episode} bientôt`,
        body: `Diffusion prévue dans ~${hours}h.`,
        linkPath: `/anime/${entry.animeId}`,
        animeId: entry.animeId,
        coverImage: cover,
        createdAt: nowMs - next.timeUntilAiring * 1000,
        read: readIds.has(id),
      });
    }
  }

  return items.sort((a, b) => Number(a.read) - Number(b.read) || b.createdAt - a.createdAt);
}

/* ============================================================================
   6. Helpers Watch Party (codes de salle, chrono synchronisé, messages)
   ============================================================================ */

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)]!;
  }
  return out;
}

export function normalizeRoomCode(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (clean.length < 6 || clean.length > 10) return null;
  return clean;
}

export function computeSyncedPlaybackTime(
  baseSeconds: number,
  isPlaying: boolean,
  syncedAtMs: number,
  nowMs = Date.now(),
): number {
  const safeBase = Number.isFinite(baseSeconds) && baseSeconds > 0 ? baseSeconds : 0;
  if (!isPlaying) return safeBase;
  const elapsed = Math.max(0, (nowMs - syncedAtMs) / 1000);
  return Math.round((safeBase + elapsed) * 10) / 10;
}

export function formatPlaybackClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function sanitizeChatMessage(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 400);
}

export function computeRecentHistoryStreakHours(history: readonly HistoryItem[]): number {
  return Math.round((history.length * 24) / 60);
}
