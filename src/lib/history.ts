/* ============================================================================
  Historique « Reprendre la lecture » — localStorage, isolé par profil actif
============================================================================ */

const MAX_HISTORY = 50;

export interface HistoryItem {
  animeId: number;
  title: string;
  coverImage: string | null;
  season: number;
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF";
  updatedAt: number;
}

const STORAGE_KEY = (profileId: string) => `nocturia-history-${profileId}`;

function readHistory(profileId: string): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryItem =>
        item != null &&
        typeof item === "object" &&
        typeof (item as HistoryItem).animeId === "number" &&
        typeof (item as HistoryItem).title === "string" &&
        typeof (item as HistoryItem).season === "number" &&
        typeof (item as HistoryItem).episode === "number" &&
        typeof (item as HistoryItem).totalEpisodes === "number" &&
        typeof (item as HistoryItem).language === "string" &&
        typeof (item as HistoryItem).updatedAt === "number",
    );
  } catch {
    return [];
  }
}

function writeHistory(profileId: string, items: HistoryItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = items.slice(0, MAX_HISTORY);
    window.localStorage.setItem(STORAGE_KEY(profileId), JSON.stringify(trimmed));
  } catch {
    /* localStorage peut être indisponible (mode privé) */
  }
}

/** Ajoute ou met à jour une entrée d'historique quand un épisode est lancé. */
export function saveHistoryEntry(profileId: string, entry: Omit<HistoryItem, "updatedAt">): void {
  const items = readHistory(profileId);
  const now = Date.now();
  const existing = items.findIndex(
    (i) => i.animeId === entry.animeId && i.season === entry.season && i.episode === entry.episode,
  );
  const updated: HistoryItem = { ...entry, updatedAt: now };
  if (existing >= 0) {
    items[existing] = updated;
  } else {
    items.unshift(updated);
  }
  writeHistory(
    profileId,
    items.sort((a, b) => b.updatedAt - a.updatedAt),
  );
}

/** Retire un animé de l'historique d'un profil. */
export function removeHistoryEntry(profileId: string, animeId: number): void {
  const items = readHistory(profileId).filter((i) => i.animeId !== animeId);
  writeHistory(profileId, items);
}

/** Vide tout l'historique d'un profil. */
export function clearHistory(profileId: string): void {
  writeHistory(profileId, []);
}

/** Retourne l'historique trié par date de mise à jour (plus récent d'abord). */
export function getHistory(profileId: string): HistoryItem[] {
  return readHistory(profileId).sort((a, b) => b.updatedAt - a.updatedAt);
}
