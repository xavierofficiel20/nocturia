import { useCallback, useEffect, useState } from "react";

export interface AnimePersonalNote {
  rating: number | null; // 1 à 10
  note: string;
  updatedAt: number;
}

const STORAGE_KEY = "nocturia.anime_notes.v1";
const CHANGE_EVENT = "nocturia:anime-notes-changed";
export const NOTES_LOCAL_MUTATION_EVENT = "nocturia:anime-notes-local-mutation";

let notesCache: Record<string, AnimePersonalNote> | null = null;
let storageListenerBound = false;

function ensureStorageInvalidation() {
  if (storageListenerBound || typeof window === "undefined") return;
  storageListenerBound = true;
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      notesCache = null;
    }
  });
}

function readAllNotes(): Record<string, AnimePersonalNote> {
  if (typeof window === "undefined") return {};
  ensureStorageInvalidation();
  if (notesCache !== null) return notesCache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      notesCache = {};
      return notesCache;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      notesCache = {};
      return notesCache;
    }
    notesCache = parsed as Record<string, AnimePersonalNote>;
    return notesCache;
  } catch {
    notesCache = {};
    return notesCache;
  }
}

function writeAllNotes(
  map: Record<string, AnimePersonalNote>,
  mutation?: { animeId: number; rating: number | null; note: string } | { cleared: true },
) {
  if (typeof window === "undefined") return;
  notesCache = map;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    if (mutation) {
      window.dispatchEvent(new CustomEvent(NOTES_LOCAL_MUTATION_EVENT, { detail: mutation }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function hydrateNotesFromCloud(cloudNotes: Record<string, AnimePersonalNote>): void {
  writeAllNotes(cloudNotes);
}

export function getAllAnimeNotes(): Record<string, AnimePersonalNote> {
  return readAllNotes();
}

export function getAnimeNoteCount(): number {
  return Object.keys(readAllNotes()).length;
}

export function clearAllAnimeNotes(): void {
  if (typeof window === "undefined") return;
  notesCache = {};
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    window.dispatchEvent(
      new CustomEvent(NOTES_LOCAL_MUTATION_EVENT, { detail: { cleared: true } }),
    );
  } catch {
    // ignore
  }
}

export function useAllAnimeNotes(): Record<string, AnimePersonalNote> {
  const [notes, setNotes] = useState<Record<string, AnimePersonalNote>>({});

  useEffect(() => {
    const sync = () => setNotes(readAllNotes());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return notes;
}

export function useAnimeNote(animeId: number) {
  const key = String(animeId);
  const [entry, setEntry] = useState<AnimePersonalNote | null>(null);

  useEffect(() => {
    const sync = () => setEntry(readAllNotes()[key] ?? null);
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, [key]);

  const setRating = useCallback(
    (rating: number | null) => {
      const all = readAllNotes();
      const current = all[key];
      const nextNote = current?.note ?? "";
      if (rating === null && !nextNote.trim()) {
        delete all[key];
      } else {
        all[key] = { rating, note: nextNote, updatedAt: Date.now() };
      }
      writeAllNotes(all, { animeId, rating, note: nextNote });
    },
    [animeId, key],
  );

  const setNote = useCallback(
    (note: string) => {
      const all = readAllNotes();
      const current = all[key];
      const rating = current?.rating ?? null;
      const trimmedNote = note.slice(0, 500);
      if (rating === null && !trimmedNote.trim()) {
        delete all[key];
      } else {
        all[key] = { rating, note: trimmedNote, updatedAt: Date.now() };
      }
      writeAllNotes(all, { animeId, rating, note: trimmedNote });
    },
    [animeId, key],
  );

  return {
    rating: entry?.rating ?? null,
    note: entry?.note ?? "",
    setRating,
    setNote,
  };
}
