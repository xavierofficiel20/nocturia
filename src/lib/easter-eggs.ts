export const KONAMI_SEQUENCE = [
  "arrowup",
  "arrowup",
  "arrowdown",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "arrowleft",
  "arrowright",
  "b",
  "a",
] as const;

export const MANGA_SEQUENCE = ["m", "a", "n", "g", "a"] as const;
export const AKIRA_SEQUENCE = ["a", "k", "i", "r", "a"] as const;
export const ARCADE_SEQUENCE = ["a", "r", "c", "a", "d", "e"] as const;
export const PIXEL_SEQUENCE = ["p", "i", "x", "e", "l"] as const;

export const LOGO_ECLIPSE_TARGET_CLICKS = 7;
export const LOGO_ECLIPSE_WINDOW_MS = 2800;

export const FOOTER_KAZE_TARGET_CLICKS = 5;
export const FOOTER_KAZE_WINDOW_MS = 3200;

export const ASTRAL_UNLOCK_THRESHOLD = 5;

export type UniverseThemeId = "neotokyo" | "kaze" | "torii" | "arcade" | "astral";

export const UNIVERSE_THEME_IDS: readonly UniverseThemeId[] = [
  "neotokyo",
  "kaze",
  "torii",
  "arcade",
  "astral",
] as const;

export function isUniverseTheme(theme: string): theme is UniverseThemeId {
  return (UNIVERSE_THEME_IDS as readonly string[]).includes(theme);
}

export type EasterEggEventType =
  | "eclipse"
  | "vhs"
  | "sakura"
  | "domain"
  | "bankai"
  | "over9000"
  | "manga"
  | "night-owl"
  | UniverseThemeId;

export const EASTER_EGG_TRIGGER_EVENT = "nocturia:easter-egg-trigger";

export interface EasterEggTriggerDetail {
  type: EasterEggEventType;
  source?: string;
  replayOnly?: boolean;
}

export interface SecretSlashCommand {
  id: string;
  slash: string;
  aliases: readonly string[];
  label: string;
  description: string;
  effect: Extract<
    EasterEggEventType,
    "sakura" | "domain" | "bankai" | "over9000" | UniverseThemeId
  >;
  badgeHint: string;
  ultraMythic?: boolean;
}

export const SECRET_SLASH_COMMANDS: readonly SecretSlashCommand[] = [
  {
    id: "secret-sakura",
    slash: "/sakura",
    aliases: ["sakura", "cerisier", "petales"],
    label: "Pluie de Sakura",
    description: "Déclenche une averse poétique de pétales de cerisier à l'écran",
    effect: "sakura",
    badgeHint: "Commande secrète",
  },
  {
    id: "secret-domain",
    slash: "/domain",
    aliases: ["domain", "territoire", "ryoiki"],
    label: "Expansion de Territoire",
    description: "Déploie une sphère d'énergie cinématique — RYŌIKI TENKAI",
    effect: "domain",
    badgeHint: "Commande secrète",
  },
  {
    id: "secret-bankai",
    slash: "/bankai",
    aliases: ["bankai", "zanpakuto"],
    label: "Libération Bankai",
    description: "Libère une onde spirituelle plein écran — BANKAI",
    effect: "bankai",
    badgeHint: "Commande secrète",
  },
  {
    id: "secret-over9000",
    slash: "/over9000",
    aliases: ["over9000", "9000", "scouter"],
    label: "Analyse Scouter > 9000",
    description: "Mesure ta puissance d'otaku jusqu'à faire céder le capteur",
    effect: "over9000",
    badgeHint: "Commande secrète",
  },
  {
    id: "secret-neotokyo",
    slash: "/neotokyo",
    aliases: ["neotokyo", "akira", "cyberpunk", "mecha"],
    label: "Neo-Tokyo 2088",
    description: "Bascule Nocturia en interface cockpit Mecha sous la pluie néon",
    effect: "neotokyo",
    badgeHint: "Univers Ultra Mythique",
    ultraMythic: true,
  },
  {
    id: "secret-kaze",
    slash: "/kaze",
    aliases: ["kaze", "ghibli", "aquarelle", "carnet"],
    label: "Carnet Aquarelle",
    description: "Transforme tout le site en thème clair papier crème & vent d'été",
    effect: "kaze",
    badgeHint: "Univers Ultra Mythique",
    ultraMythic: true,
  },
  {
    id: "secret-torii",
    slash: "/torii",
    aliases: ["torii", "kitsune", "sanctuaire", "shinto"],
    label: "Sanctuaire du Torii",
    description: "Ouvre le portail d'or et d'encre avec lanternes flottantes",
    effect: "torii",
    badgeHint: "Univers Ultra Mythique",
    ultraMythic: true,
  },
  {
    id: "secret-arcade",
    slash: "/arcade",
    aliases: ["arcade", "pixel", "16bit", "retro"],
    label: "Nocturia Arcade 16-Bit",
    description: "Métamorphose l'interface en console rétro pixel-art 1996",
    effect: "arcade",
    badgeHint: "Univers Ultra Mythique",
    ultraMythic: true,
  },
  {
    id: "secret-astral",
    slash: "/astral",
    aliases: ["astral", "eveil", "constellation", "galaxie"],
    label: "L'Éveil Astral",
    description: "Invoque l'observatoire céleste réservé aux explorateurs de 5 secrets",
    effect: "astral",
    badgeHint: "Méta-Secret Ultra Mythique",
    ultraMythic: true,
  },
] as const;

export const NOCTURNAL_QUOTES: readonly { text: string; author: string; anime: string }[] = [
  {
    text: "La nuit appartient à ceux qui refusent de fermer les yeux avant le prochain épisode.",
    author: "Club de 3h du matin",
    anime: "Nocturia — Séance Nocturne",
  },
  {
    text: "Sous la lune silencieuse, les histoires prennent une tout autre profondeur.",
    author: "Spike Spiegel",
    anime: "Cowboy Bebop",
  },
  {
    text: "Quand le monde entier dort, l'écran reste la dernière fenêtre ouverte sur l'infini.",
    author: "Ko Yamori",
    anime: "Call of the Night",
  },
  {
    text: "Peu importe combien la nuit est profonde, l'aube finit toujours par se lever.",
    author: "Tanjiro Kamado",
    anime: "Demon Slayer",
  },
] as const;

export function normalizeKeyForSequence(key: string): string {
  return key.trim().toLowerCase();
}

/**
 * Pure rolling sequence matcher for keyboard easter eggs (Konami code, "manga", "akira", "arcade", etc.).
 */
export function advanceKeySequence(
  buffer: readonly string[],
  rawKey: string,
  target: readonly string[],
): { nextBuffer: string[]; matched: boolean } {
  const key = normalizeKeyForSequence(rawKey);
  if (!key || target.length === 0) {
    return { nextBuffer: [...buffer], matched: false };
  }

  const next = [...buffer, key].slice(-target.length);
  if (next.length === target.length && target.every((expected, idx) => next[idx] === expected)) {
    return { nextBuffer: [], matched: true };
  }
  return { nextBuffer: next, matched: false };
}

/**
 * Rolling rapid-click counter for multi-click Easter egg triggers (Logo Eclipse, Footer Quote Kaze).
 */
export function advanceLogoClickWindow(
  timestamps: readonly number[],
  now: number,
  windowMs = LOGO_ECLIPSE_WINDOW_MS,
  targetCount = LOGO_ECLIPSE_TARGET_CLICKS,
): { nextTimestamps: number[]; count: number; triggered: boolean } {
  const recent = timestamps.filter((ts) => now - ts <= windowMs);
  recent.push(now);
  if (recent.length >= targetCount) {
    return { nextTimestamps: [], count: targetCount, triggered: true };
  }
  return { nextTimestamps: recent, count: recent.length, triggered: false };
}

/**
 * Matches hidden slash commands ONLY when the user explicitly types at least 3 characters
 * after "/" that closely match a secret command, keeping them invisible on bare "/".
 */
export function matchSecretSlashCommands(query: string): SecretSlashCommand[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed.startsWith("/")) return [];
  const core = trimmed.replace(/^\/+/, "");
  if (core.length < 3) return [];

  return SECRET_SLASH_COMMANDS.filter((cmd) => {
    const slashCore = cmd.slash.replace(/^\//, "").toLowerCase();
    if (slashCore.startsWith(core) || core === slashCore) return true;
    return cmd.aliases.some((alias) => alias.startsWith(core) || core === alias);
  });
}

/**
 * Checks whether the user has discovered enough distinct secrets (excluding Astral itself
 * and internal theme-only flags) to awaken the L'Éveil Astral meta-secret.
 */
export function hasEnoughSecretsForAstral(
  discoveredSecrets: readonly string[],
  astralSecretId = "universe_astral",
  threshold = ASTRAL_UNLOCK_THRESHOLD,
): boolean {
  const unique = new Set(
    discoveredSecrets
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== astralSecretId && s !== "gemini_theme"),
  );
  return unique.size >= threshold;
}

/**
 * Returns true during the 3 AM Night Owl window (02:00 <= local hour < 04:00).
 */
export function isNightOwlWindow(date: Date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= 2 && hour < 4;
}

export function getNightOwlQuote(date: Date = new Date()): {
  text: string;
  author: string;
  anime: string;
} {
  const idx = (date.getDate() + date.getHours()) % NOCTURNAL_QUOTES.length;
  return NOCTURNAL_QUOTES[idx] ?? NOCTURNAL_QUOTES[0]!;
}

export function dispatchEasterEggTrigger(
  type: EasterEggEventType,
  source = "interaction",
  replayOnly = false,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<EasterEggTriggerDetail>(EASTER_EGG_TRIGGER_EVENT, {
      detail: { type, source, replayOnly },
    }),
  );
}
