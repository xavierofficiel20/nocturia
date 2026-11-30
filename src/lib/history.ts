/* ============================================================================
  Historique « Reprendre la lecture » — localStorage + Supabase
  Table Supabase : watch_history
============================================================================ */

import { supabase, isSupabaseConfigured } from "@/lib/supabase";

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

interface DbWatchHistory {
  id: string;
  profile_id: string;
  anime_id: number;
  title: string;
  cover_image: string | null;
  season: number;
  episode: number;
  total_episodes: number;
  language: "VOSTFR" | "VF";
  updated_at: string;
}

function itemToDbWatchHistory(
  profileId: string,
  item: HistoryItem,
): Partial<DbWatchHistory> {
  return {
    profile_id: profileId,
    anime_id: item.animeId,
    title: item.title,
    cover_image: item.coverImage,
    season: item.season,
    episode: item.episode,
    total_episodes: item.totalEpisodes,
    language: item.language,
    updated_at: new Date(item.updatedAt).toISOString(),
  };
}

function dbWatchHistoryToItem(db: DbWatchHistory): HistoryItem {
  return {
    animeId: db.anime_id,
    title: db.title,
    coverImage: db.cover_image,
    season: db.season,
    episode: db.episode,
    totalEpisodes: db.total_episodes,
    language: db.language,
    updatedAt: new Date(db.updated_at).getTime(),
  };
}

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
export function saveHistoryEntry(
  profileId: string,
  entry: Omit<HistoryItem, "updatedAt">,
): void {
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
  writeHistory(profileId, items.sort((a, b) => b.updatedAt - a.updatedAt));

  if (isSupabaseConfigured && supabase) {
    Promise.resolve(
      supabase
        .from("watch_history")
        .upsert(itemToDbWatchHistory(profileId, updated), {
          onConflict: "profile_id,anime_id",
        }),
    ).catch((err: unknown) => {
      console.error("[History] Erreur upsert Supabase:", err);
    });
  }
}

/** Retire un animé de l'historique d'un profil. */
export function removeHistoryEntry(profileId: string, animeId: number): void {
  const items = readHistory(profileId).filter((i) => i.animeId !== animeId);
  writeHistory(profileId, items);

  if (isSupabaseConfigured && supabase) {
    Promise.resolve(
      supabase
        .from("watch_history")
        .delete()
        .eq("profile_id", profileId)
        .eq("anime_id", animeId),
    ).catch((err: unknown) => {
      console.error("[History] Erreur suppression Supabase:", err);
    });
  }
}

/** Vide tout l'historique d'un profil. */
export function clearHistory(profileId: string): void {
  writeHistory(profileId, []);

  if (isSupabaseConfigured && supabase) {
    Promise.resolve(
      supabase.from("watch_history").delete().eq("profile_id", profileId),
    ).catch((err: unknown) => {
      console.error("[History] Erreur effacement Supabase:", err);
    });
  }
}

/** Retourne l'historique trié par date de mise à jour (plus récent d'abord). */
export function getHistory(profileId: string): HistoryItem[] {
  return readHistory(profileId).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Charge l'historique depuis Supabase via l'API serveur (avec auth Discord). */
export async function loadHistoryFromCloud(
  profileId: string,
): Promise<HistoryItem[]> {
  try {
    const response = await fetch("/api/watch/history", {
      credentials: "include",
    });
    
    if (!response.ok) {
      if (response.status === 401) {
        // Non authentifié, retourner l'historique local
        return readHistory(profileId);
      }
      throw new Error(`HTTP ${response.status}`);
    }
    
    const data = await response.json();
    const items = data.history ?? [];
    writeHistory(profileId, items);
    return items;
  } catch (err) {
    console.error("[History] Erreur chargement via API:", err);
    return readHistory(profileId);
  }
}