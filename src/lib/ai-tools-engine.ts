/**
 * Nocturia IA — Orchestration pure des outils du site et délai d'attente inter-outils.
 *
 * Aucune dépendance réseau ni DOM : 100 % testable en isolation.
 */

/** Temps d'attente minimum (en ms) entre deux appels d'outils consécutifs par l'IA (0 ms sur NVIDIA Build : 40 req/min). */
export const AI_TOOL_COOLDOWN_MS = 0;

export interface AiSiteAction {
  id: string;
  label: string;
  description: string;
  href: string;
  category: "studio" | "exploration" | "jeux" | "personnel";
  examplePrompt: string;
  aiToolName: string;
}

export interface ToolCooldownGateOptions {
  cooldownMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface ToolCooldownGate {
  /** Attend le temps restant si au moins un outil a déjà été exécuté. Retourne la durée attendue (ms). */
  waitBeforeTool: (onWait?: (waitMs: number) => void, signal?: AbortSignal) => Promise<number>;
  /** Enregistre la fin d'exécution d'un outil (succès ou erreur) pour déclencher la pause avant le suivant. */
  markToolFinished: () => void;
  getCompletedCount: () => number;
}

export interface ComparableAnime {
  id: number;
  title: string;
  score?: number | null;
  episodes?: number | null;
  popularity?: number | null;
  seasonYear?: number | null;
  genres?: string[];
  studio?: string | null;
}

export interface AnimeComparisonResult {
  left: ComparableAnime;
  right: ComparableAnime;
  scoreWinner: string | null;
  popularityWinner: string | null;
  sharedGenres: string[];
  episodeDiff: number | null;
  verdict: string;
}

/**
 * Valide qu'une URL externe utilise uniquement http:// ou https:// (bloque javascript:, data:, etc.).
 */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Pause interruptible via AbortSignal pour annuler immédiatement le cooldown si le client coupe la requête.
 */
export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Requête interrompue", "AbortError"));
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Requête interrompue", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Barrière temporelle garantissant un temps d'attente minimum entre deux exécutions d'outils par l'IA.
 */
export function createToolCooldownGate(options: ToolCooldownGateOptions = {}): ToolCooldownGate {
  const cooldownMs = Math.max(0, Math.floor(options.cooldownMs ?? AI_TOOL_COOLDOWN_MS));
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? abortableSleep;

  let completedCount = 0;
  let lastToolFinishedAt: number | null = null;

  return {
    async waitBeforeTool(onWait?: (waitMs: number) => void, signal?: AbortSignal): Promise<number> {
      if (signal?.aborted) {
        throw new DOMException("Requête interrompue", "AbortError");
      }
      if (completedCount === 0 || lastToolFinishedAt === null || cooldownMs === 0) {
        return 0;
      }
      const elapsed = Math.max(0, now() - lastToolFinishedAt);
      const waitMs = Math.max(0, cooldownMs - elapsed);
      if (waitMs > 0) {
        onWait?.(waitMs);
        await sleep(waitMs, signal);
      }
      return waitMs;
    },
    markToolFinished(): void {
      completedCount += 1;
      lastToolFinishedAt = now();
    },
    getCompletedCount(): number {
      return completedCount;
    },
  };
}

/**
 * Catalogue complet des outils Nocturia connectés à l'assistant IA.
 * Chaque route est un chemin interne strictement validé.
 */
export const SITE_TOOL_CATALOG: readonly AiSiteAction[] = [
  {
    id: "scene_finder",
    label: "Retrouver une scène",
    description: "Identifiez un animé et le moment exact à partir d'une capture d'écran.",
    href: "/outils?tab=scene",
    category: "studio",
    examplePrompt: "Comment retrouver le nom d'un animé à partir d'une capture d'écran ?",
    aiToolName: "identify_anime_scene",
  },
  {
    id: "jukebox",
    label: "Génériques & OST",
    description: "Écoutez des extraits d'openings, d'endings et de bandes originales.",
    href: "/outils?tab=jukebox",
    category: "studio",
    examplePrompt: "Fais-moi écouter les musiques et génériques de Jujutsu Kaisen",
    aiToolName: "search_anime_themes",
  },
  {
    id: "encyclopedie",
    label: "Personnages",
    description: "Découvrez les fiches de personnages et les anniversaires du jour.",
    href: "/outils?tab=encyclopedie",
    category: "studio",
    examplePrompt: "Quels personnages d'animé fêtent leur anniversaire aujourd'hui ?",
    aiToolName: "search_characters",
  },
  {
    id: "studios",
    label: "Studios d'animation",
    description: "Parcourez les grandes œuvres d'un studio (MAPPA, ufotable, Madhouse…).",
    href: "/outils?tab=encyclopedie",
    category: "studio",
    examplePrompt: "Quels sont les meilleurs animés du studio ufotable ?",
    aiToolName: "search_studios",
  },
  {
    id: "actus",
    label: "Actualités animé",
    description: "Lisez les dernières nouvelles de l'animation japonaise en français.",
    href: "/outils?tab=actus",
    category: "exploration",
    examplePrompt: "Quelles sont les dernières actualités animé en ce moment ?",
    aiToolName: "latest_anime_news",
  },
  {
    id: "planificateur",
    label: "Calculer un marathon",
    description: "Estimez le nombre de jours et la date de fin pour terminer une série.",
    href: "/outils?tab=planificateur",
    category: "studio",
    examplePrompt: "Combien de temps pour voir Hunter x Hunter à 4 épisodes par jour ?",
    aiToolName: "plan_marathon",
  },
  {
    id: "comparateur",
    label: "Comparer deux animés",
    description: "Mettez deux séries côte à côte pour voir leurs points forts.",
    href: "/outils?tab=roue",
    category: "studio",
    examplePrompt: "Aide-moi à choisir entre Frieren et Vinland Saga",
    aiToolName: "compare_animes",
  },
  {
    id: "roue",
    label: "Tirer au sort",
    description: "Laissez le hasard choisir votre prochain animé selon vos envies.",
    href: "/outils?tab=roue",
    category: "studio",
    examplePrompt: "Choisis-moi un très bon animé de fantasy au hasard pour ce soir",
    aiToolName: "spin_anime_roulette",
  },
  {
    id: "tierlist",
    label: "Tier List",
    description: "Classez vos animés préférés de S à D et téléchargez votre tableau.",
    href: "/outils?tab=tierlist",
    category: "studio",
    examplePrompt: "Ouvre la Tier List pour classer mes animés préférés",
    aiToolName: "open_site_tool",
  },
  {
    id: "calendrier",
    label: "Agenda des sorties",
    description: "Ajoutez les prochains épisodes directement dans votre calendrier.",
    href: "/outils?tab=calendrier",
    category: "studio",
    examplePrompt: "Comment ajouter les sorties de la saison à mon agenda ?",
    aiToolName: "open_site_tool",
  },
  {
    id: "import_export",
    label: "Importer ma liste",
    description: "Récupérez votre liste depuis MyAnimeList ou AniList en un clic.",
    href: "/outils?tab=import",
    category: "personnel",
    examplePrompt: "Comment importer ma liste depuis MyAnimeList ou AniList ?",
    aiToolName: "open_site_tool",
  },
  {
    id: "arcade",
    label: "Mini-jeux",
    description: "Quiz, blind test, pendu et défi du jour autour de l'animation.",
    href: "/jeux",
    category: "jeux",
    examplePrompt: "Ouvre les mini-jeux pour tester ma culture animé",
    aiToolName: "open_site_tool",
  },
  {
    id: "catalogue",
    label: "Catalogue",
    description: "Explorez tous les animés par genre, année, format ou note.",
    href: "/catalogue",
    category: "exploration",
    examplePrompt: "Conseille-moi de très bons animés de science-fiction",
    aiToolName: "search_catalogue",
  },
  {
    id: "saison",
    label: "Saison en cours",
    description: "Suivez les séries diffusées cette saison et les coups de cœur.",
    href: "/saison",
    category: "exploration",
    examplePrompt: "Quels sont les animés les plus suivis cette saison ?",
    aiToolName: "trending",
  },
  {
    id: "profil",
    label: "Mon profil",
    description: "Consultez votre historique, vos badges et vos statistiques.",
    href: "/profil",
    category: "personnel",
    examplePrompt: "Fais le point sur mon historique et conseille-moi la suite",
    aiToolName: "my_account",
  },
] as const;

const TOOL_BY_ID = new Map<string, AiSiteAction>(SITE_TOOL_CATALOG.map((item) => [item.id, item]));

const ALIAS_TO_TOOL_ID: Record<string, string> = {
  scene: "scene_finder",
  tracemoe: "scene_finder",
  "trace.moe": "scene_finder",
  music: "jukebox",
  ost: "jukebox",
  opening: "jukebox",
  openings: "jukebox",
  personnages: "encyclopedie",
  characters: "encyclopedie",
  anniversaires: "encyclopedie",
  studio: "studios",
  news: "actus",
  actualites: "actus",
  marathon: "planificateur",
  planner: "planificateur",
  compare: "comparateur",
  duel: "comparateur",
  roulette: "roue",
  wrapped: "roue",
  tier: "tierlist",
  "tier-list": "tierlist",
  calendar: "calendrier",
  ics: "calendrier",
  import: "import_export",
  export: "import_export",
  jeux: "arcade",
  games: "arcade",
  quiz: "arcade",
  profile: "profil",
  compte: "profil",
};

/**
 * Résout un identifiant d'outil du site vers un bouton d'action interne sûr.
 */
export function resolveSiteToolAction(rawId: string): AiSiteAction | null {
  const normalized = rawId.trim().toLowerCase().replace(/\s+/g, "_");
  if (!normalized) return null;
  const direct = TOOL_BY_ID.get(normalized);
  if (direct) return direct;
  const aliased = ALIAS_TO_TOOL_ID[normalized];
  if (aliased) return TOOL_BY_ID.get(aliased) ?? null;
  return null;
}

/**
 * Vérifie qu'une route interne d'action est sûre (chemin relatif commençant par "/", jamais "//").
 */
export function isSafeInternalRoute(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//") && !href.includes("://");
}

/**
 * Génère un comparatif chiffré structuré entre deux animés pour l'outil `compare_animes`.
 */
export function computeAnimeComparison(
  left: ComparableAnime,
  right: ComparableAnime,
): AnimeComparisonResult {
  const leftScore = typeof left.score === "number" ? left.score : null;
  const rightScore = typeof right.score === "number" ? right.score : null;
  let scoreWinner: string | null = null;
  if (leftScore !== null && rightScore !== null && leftScore !== rightScore) {
    scoreWinner = leftScore > rightScore ? left.title : right.title;
  }

  const leftPop = typeof left.popularity === "number" ? left.popularity : null;
  const rightPop = typeof right.popularity === "number" ? right.popularity : null;
  let popularityWinner: string | null = null;
  if (leftPop !== null && rightPop !== null && leftPop !== rightPop) {
    popularityWinner = leftPop > rightPop ? left.title : right.title;
  }

  const leftGenres = new Set((left.genres ?? []).map((g) => g.trim()).filter(Boolean));
  const sharedGenres = (right.genres ?? []).filter((g) => leftGenres.has(g.trim()));

  const episodeDiff =
    typeof left.episodes === "number" && typeof right.episodes === "number"
      ? Math.abs(left.episodes - right.episodes)
      : null;

  const parts: string[] = [];
  if (scoreWinner) {
    parts.push(`${scoreWinner} mène sur la note (${leftScore ?? "?"}% vs ${rightScore ?? "?"}%)`);
  } else if (leftScore !== null && rightScore !== null) {
    parts.push(`Égalité parfaite sur la note (${leftScore}%)`);
  }

  if (popularityWinner) {
    parts.push(`${popularityWinner} est plus populaire sur AniList`);
  }

  if (sharedGenres.length > 0) {
    parts.push(`Genres en commun : ${sharedGenres.slice(0, 4).join(", ")}`);
  }

  const verdict =
    parts.length > 0
      ? `${parts.join(". ")}.`
      : `Duel entre ${left.title} et ${right.title} prêt à être analysé.`;

  return {
    left,
    right,
    scoreWinner,
    popularityWinner,
    sharedGenres,
    episodeDiff,
    verdict,
  };
}

/**
 * Sélectionne un animé dans un pool pour l'outil Roue de la Fortune (`spin_anime_roulette`).
 */
export function pickRouletteCandidate<T>(pool: readonly T[], seed?: number): T | null {
  if (pool.length === 0) return null;
  if (typeof seed === "number" && Number.isFinite(seed)) {
    const idx = Math.abs(Math.floor(seed)) % pool.length;
    return pool[idx] ?? null;
  }
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? null;
}

export type ColoredTextStyle = "text" | "badge" | "highlight" | "gradient";

export interface ColoredTextSegmentInput {
  text?: unknown;
  color?: unknown;
  style?: unknown;
  toColor?: unknown;
}

export interface FormatColoredTextInput {
  text?: unknown;
  color?: unknown;
  style?: unknown;
  toColor?: unknown;
  separator?: unknown;
  segments?: unknown;
}

export interface FormatColoredTextResult {
  formatted: string;
  segmentsCount: number;
  paletteUsed: string[];
  instruction: string;
}

const SAFE_NAMED_COLORS = new Set([
  "rouge",
  "red",
  "crimson",
  "danger",
  "error",
  "vert",
  "green",
  "emerald",
  "jade",
  "success",
  "ok",
  "bleu",
  "blue",
  "sky",
  "ocean",
  "info",
  "violet",
  "purple",
  "indigo",
  "primary",
  "accent",
  "jaune",
  "yellow",
  "gold",
  "or",
  "amber",
  "warning",
  "orange",
  "braise",
  "rose",
  "pink",
  "sakura",
  "magenta",
  "cyan",
  "teal",
  "turquoise",
  "aqua",
  "gris",
  "gray",
  "grey",
  "muted",
  "blanc",
  "white",
]);

const SAFE_GRADIENT_PRESETS = new Set([
  "rainbow",
  "arc-en-ciel",
  "gemini",
  "sunset",
  "ocean",
  "sakura",
  "cyber",
  "aurora",
  "fire",
  "feu",
]);

const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normalizeColorToken(raw: unknown, fallback = "violet"): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return fallback;
  if (SAFE_NAMED_COLORS.has(cleaned) || SAFE_GRADIENT_PRESETS.has(cleaned)) return cleaned;
  if (HEX_COLOR_PATTERN.test(cleaned)) return cleaned;
  return fallback;
}

function sanitizeSegmentText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // Neutralise uniquement les séquences susceptibles de fermer prématurément une balise.
  return raw.replace(/\{\/(?:color|c|bg|badge|gradient|grad)\}/gi, "").slice(0, 600);
}

function normalizeStyle(raw: unknown): ColoredTextStyle {
  if (raw === "badge" || raw === "highlight" || raw === "gradient" || raw === "text") {
    return raw;
  }
  return "text";
}

/**
 * Formate un ou plusieurs segments en balises de couleur sûres compatibles avec AiRichMarkdown.
 */
export function formatColoredTextTool(input: FormatColoredTextInput): FormatColoredTextResult {
  const rawSegments: ColoredTextSegmentInput[] = Array.isArray(input.segments)
    ? (input.segments as ColoredTextSegmentInput[]).slice(0, 24)
    : typeof input.text === "string"
      ? [
          {
            text: input.text,
            color: input.color,
            style: input.style,
            toColor: input.toColor,
          },
        ]
      : [];

  const cleanedSegments = rawSegments
    .map((seg) => ({
      text: sanitizeSegmentText(seg?.text),
      color: normalizeColorToken(seg?.color ?? input.color, "violet"),
      style: normalizeStyle(seg?.style ?? input.style),
      toColor: seg?.toColor ?? input.toColor,
    }))
    .filter((seg) => seg.text.trim().length > 0);

  if (cleanedSegments.length === 0) {
    throw new Error("Indique au moins un texte ou un segment à colorer.");
  }

  const paletteUsed = new Set<string>();
  const renderedParts: string[] = [];

  for (const seg of cleanedSegments) {
    let style = seg.style;
    if (SAFE_GRADIENT_PRESETS.has(seg.color) && style === "text") {
      style = "gradient";
    }

    if (style === "badge") {
      const badgeColor =
        SAFE_GRADIENT_PRESETS.has(seg.color) || seg.color.startsWith("#") ? "violet" : seg.color;
      paletteUsed.add(badgeColor);
      renderedParts.push(`{badge:${badgeColor}}${seg.text}{/badge}`);
    } else if (style === "highlight") {
      const bgColor =
        SAFE_GRADIENT_PRESETS.has(seg.color) || seg.color.startsWith("#") ? "jaune" : seg.color;
      paletteUsed.add(bgColor);
      renderedParts.push(`{bg:${bgColor}}${seg.text}{/bg}`);
    } else if (style === "gradient") {
      if (SAFE_GRADIENT_PRESETS.has(seg.color)) {
        paletteUsed.add(seg.color);
        renderedParts.push(`{gradient:${seg.color}}${seg.text}{/gradient}`);
      } else {
        const secondColor = normalizeColorToken(
          seg.toColor,
          seg.color === "bleu" || seg.color === "blue" ? "violet" : "cyan",
        );
        paletteUsed.add(seg.color);
        paletteUsed.add(secondColor);
        renderedParts.push(`{gradient:${seg.color}-${secondColor}}${seg.text}{/gradient}`);
      }
    } else {
      paletteUsed.add(seg.color);
      renderedParts.push(`{color:${seg.color}}${seg.text}{/color}`);
    }
  }

  let separator: string;
  if (typeof input.separator === "string") {
    separator = input.separator.slice(0, 16);
  } else {
    const hasExplicitSpaces = cleanedSegments.some((s) => /^\s|\s$/.test(s.text));
    separator = hasExplicitSpaces ? "" : " ";
  }

  return {
    formatted: renderedParts.join(separator),
    segmentsCount: cleanedSegments.length,
    paletteUsed: [...paletteUsed],
    instruction:
      "Copie exactement le champ `formatted` dans ta réponse finale (hors bloc de code) pour afficher le texte coloré.",
  };
}
