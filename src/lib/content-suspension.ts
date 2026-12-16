import { useSyncExternalStore } from "react";
import type { ContentSuspensionRecord } from "./content-safety";

const STORAGE_KEY = "nocturia.content_suspension.v1";

export interface ContentSuspensionSnapshot {
  pendingTriggerAtMs: number | null;
  pendingQuery: string | null;
  pendingAnimeId: number | null;
  activeSuspension: ContentSuspensionRecord | null;
}

const EMPTY_SNAPSHOT: ContentSuspensionSnapshot = {
  pendingTriggerAtMs: null,
  pendingQuery: null,
  pendingAnimeId: null,
  activeSuspension: null,
};

let cleanedLegacyStorage = false;

function purgeLegacyLocalSuspension(): void {
  if (cleanedLegacyStorage || typeof window === "undefined") return;
  cleanedLegacyStorage = true;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore private mode / storage errors
  }
}

/**
 * La suspension automatique suite à une recherche de contenu adulte a été supprimée :
 * le filtre masque simplement les résultats non répertoriés sans jamais bannir l'utilisateur.
 */
export function scheduleContentViolationSuspension(_opts: {
  query?: string | null;
  animeId?: number | null;
}): number {
  purgeLegacyLocalSuspension();
  return 0;
}

export function clearLocalContentSuspension(_options?: { onlyIfSynced?: boolean }): void {
  purgeLegacyLocalSuspension();
}

export function getContentSuspensionSnapshot(): ContentSuspensionSnapshot {
  purgeLegacyLocalSuspension();
  return EMPTY_SNAPSHOT;
}

export function subscribeContentSuspension(_listener: () => void): () => void {
  purgeLegacyLocalSuspension();
  return () => {};
}

export function useContentSuspension(): ContentSuspensionSnapshot & {
  remainingPendingSeconds: number;
} {
  const current = useSyncExternalStore(
    subscribeContentSuspension,
    getContentSuspensionSnapshot,
    () => EMPTY_SNAPSHOT,
  );
  return {
    ...current,
    remainingPendingSeconds: 0,
  };
}
