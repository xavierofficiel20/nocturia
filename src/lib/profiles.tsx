/* ============================================================================
  Profils Nocturia — contexte centralisé, prêt pour Supabase
  Stockage local : localStorage (nocturia-profiles / nocturia-active-profile-id /
  nocturia-watch-list-<profileId>) en attendant la synchronisation Supabase.
============================================================================ */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type AvatarSource = "discord" | "anilist" | "initial";
export type BannerSource = "discord" | "anilist" | "gradient";
export type WatchStatus = "En cours" | "À voir" | "Terminés" | "Favoris";

export interface NocturiaProfile {
  id: string;
  name: string;
  bio: string;
  isPrimary: boolean;
  avatarSource: AvatarSource;
  avatarUrl: string | null;
  avatarCharacterName: string | null;
  bannerSource: BannerSource;
  bannerUrl: string | null;
  bannerAnimeTitle: string | null;
  accentGradient: string;
  createdAt: string;
}

export interface WatchListEntry {
  animeId: number;
  title: string;
  coverImage: string | null;
  status: WatchStatus;
  episode: number;
  totalEpisodes: number;
  language: "VOSTFR" | "VF";
  updatedAt: number;
}

const PROFILES_KEY = "nocturia-profiles";
const ACTIVE_PROFILE_ID_KEY = "nocturia-active-profile-id";
const WATCH_LIST_KEY = (profileId: string) => `nocturia-watch-list-${profileId}`;
const MAX_PROFILES = 4;

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

const FALLBACK_AVATAR_GRADIENT = "bg-gradient-to-br from-primary via-chart-4 to-chart-5";
const FALLBACK_BANNER_GRADIENT = "bg-gradient-to-br from-[#16171d] via-primary/25 to-[#16171d]";

const DEFAULT_GRADIENTS = [
  "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
  "bg-gradient-to-br from-chart-5 to-chart-4",
  "bg-gradient-to-br from-destructive to-chart-3",
  "bg-gradient-to-br from-chart-2 to-chart-5",
  "bg-gradient-to-tr from-chart-3 to-primary",
  "bg-gradient-to-br from-chart-4 to-chart-2",
];

const BANNER_GRADIENTS = [
  "bg-gradient-to-br from-[#16171d] via-primary/25 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-4/20 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-3/20 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-5/20 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-destructive/25 to-[#16171d]",
  "bg-gradient-to-br from-[#16171d] via-chart-2/20 to-[#16171d]",
];

function isAvatarSource(value: unknown): value is AvatarSource {
  return value === "discord" || value === "anilist" || value === "initial";
}

function isBannerSource(value: unknown): value is BannerSource {
  return value === "discord" || value === "anilist" || value === "gradient";
}

function normalizeProfile(value: unknown): NocturiaProfile {
  if (!value || typeof value !== "object") {
    throw new Error("Profil invalide");
  }
  const p = value as Partial<Record<keyof NocturiaProfile, unknown>>;
  return {
    id: typeof p.id === "string" && p.id ? p.id : crypto.randomUUID(),
    name: typeof p.name === "string" && p.name ? String(p.name).slice(0, 30) : "Nouveau profil",
    bio: typeof p.bio === "string" ? String(p.bio).slice(0, 300) : "",
    isPrimary: Boolean(p.isPrimary),
    avatarSource: isAvatarSource(p.avatarSource) ? p.avatarSource : "initial",
    avatarUrl: typeof p.avatarUrl === "string" && p.avatarUrl ? p.avatarUrl : null,
    avatarCharacterName:
      typeof p.avatarCharacterName === "string" && p.avatarCharacterName
        ? p.avatarCharacterName
        : null,
    bannerSource: isBannerSource(p.bannerSource) ? p.bannerSource : "gradient",
    bannerUrl: typeof p.bannerUrl === "string" && p.bannerUrl ? p.bannerUrl : null,
    bannerAnimeTitle:
      typeof p.bannerAnimeTitle === "string" && p.bannerAnimeTitle ? p.bannerAnimeTitle : null,
    accentGradient:
      typeof p.accentGradient === "string" && p.accentGradient
        ? String(p.accentGradient)
        : FALLBACK_AVATAR_GRADIENT,
    createdAt:
      typeof p.createdAt === "string" && p.createdAt
        ? String(p.createdAt)
        : new Date().toISOString(),
  };
}

function readProfiles(): NocturiaProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeProfile);
  } catch {
    return [];
  }
}

function writeProfiles(profiles: NocturiaProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles.slice(0, MAX_PROFILES)));
  } catch (err) {
    console.warn("[Nocturia] Échec de l'écriture dans localStorage (nocturia-profiles):", err);
  }
}

interface ProfileContextValue {
  profiles: NocturiaProfile[];
  activeProfile: NocturiaProfile | null;
  activeProfileId: string | null;
  watchList: WatchListEntry[];
  canCreate: boolean;
  freeSlots: number;
  createProfile: (
    input: Omit<Partial<NocturiaProfile>, "id" | "createdAt"> & { id?: string },
  ) => string | undefined;
  updateProfile: (id: string, patch: Partial<NocturiaProfile>) => void;
  deleteProfile: (id: string) => void;
  selectProfile: (id: string | null) => void;
  addToWatchList: (entry: Omit<WatchListEntry, "updatedAt">) => void;
  removeFromWatchList: (animeId: number) => void;
  updateWatchEntry: (animeId: number, patch: Partial<WatchListEntry>) => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile doit être utilisé dans un ProfileProvider");
  return ctx;
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<NocturiaProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [watchList, setWatchList] = useState<WatchListEntry[]>([]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId],
  );

  const canCreate = profiles.length < MAX_PROFILES;
  const freeSlots = MAX_PROFILES - profiles.length;

  /* ---------- Chargement initial ---------- */
  useEffect(() => {
    let next: NocturiaProfile[] = [];
    try {
      const raw = window.localStorage.getItem(PROFILES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) next = parsed.map(normalizeProfile).slice(0, MAX_PROFILES);
      }
    } catch {
      /* ignore les données corrompues */
    }
    setProfiles(next);

    let id: string | null = null;
    try {
      id = window.localStorage.getItem(ACTIVE_PROFILE_ID_KEY) || null;
    } catch {
      /* ignore */
    }
    const primary = next.find((p) => p.isPrimary) ?? next[0] ?? null;
    if (id && next.some((p) => p.id === id)) {
      setActiveProfileId(id);
    } else if (primary) {
      setActiveProfileId(primary.id);
    }
  }, []);

  /* ---------- Persistance des profils ---------- */
  useEffect(() => {
    if (profiles.length > 0) writeProfiles(profiles);
  }, [profiles]);

  /* ---------- Persistance de l'identifiant actif ---------- */
  useEffect(() => {
    try {
      if (activeProfileId) window.localStorage.setItem(ACTIVE_PROFILE_ID_KEY, activeProfileId);
      else window.localStorage.removeItem(ACTIVE_PROFILE_ID_KEY);
    } catch {
      /* ignore */
    }
  }, [activeProfileId]);

  /* ---------- Liste de lecture du profil actif ---------- */
  useEffect(() => {
    if (!activeProfileId) {
      setWatchList([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(WATCH_LIST_KEY(activeProfileId));
      setWatchList(raw ? (JSON.parse(raw) as WatchListEntry[]) : []);
    } catch {
      setWatchList([]);
    }
  }, [activeProfileId]);

  const persistWatchList = useCallback(
    (next: WatchListEntry[] | ((prev: WatchListEntry[]) => WatchListEntry[])) => {
      setWatchList((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        if (activeProfileId) {
          try {
            window.localStorage.setItem(WATCH_LIST_KEY(activeProfileId), JSON.stringify(resolved));
          } catch {
            /* ignore */
          }
        }
        return resolved;
      });
    },
    [activeProfileId],
  );

  /* ---------- Profils ---------- */
  const createProfile = useCallback(
    (input: Omit<Partial<NocturiaProfile>, "id" | "createdAt"> & { id?: string }): string | undefined => {
      const newId = input.id ?? generateId();
      setProfiles((current) => {
        if (current.length >= MAX_PROFILES) return current;
        const now = new Date().toISOString();
        const profile: NocturiaProfile = {
          id: newId,
          name: input.name || "Nouveau profil",
          bio: input.bio || "",
          isPrimary: current.length === 0 || Boolean(input.isPrimary),
          avatarSource: input.avatarSource ?? "initial",
          avatarUrl: input.avatarUrl ?? null,
          avatarCharacterName: input.avatarCharacterName ?? null,
          bannerSource: input.bannerSource ?? "gradient",
          bannerUrl: input.bannerUrl ?? null,
          bannerAnimeTitle: input.bannerAnimeTitle ?? null,
          accentGradient: input.accentGradient ?? FALLBACK_AVATAR_GRADIENT,
          createdAt: now,
        };
        const next = [profile, ...current].map((p, i) =>
          profile.isPrimary || (i === 0 && !current.some((c) => c.isPrimary))
            ? { ...p, isPrimary: p.id === profile.id }
            : p,
        );
        return next.slice(0, MAX_PROFILES);
      });
      return newId;
    },
    [],
  );

  const updateProfile = useCallback((id: string, patch: Partial<NocturiaProfile>) => {
    setProfiles((current) => {
      const next = current.map((p) => (p.id !== id ? p : { ...p, ...patch }));
      if (patch.isPrimary === true) {
        return next.map((p) =>
          p.id === id ? { ...p, isPrimary: true } : p.isPrimary ? { ...p, isPrimary: false } : p,
        );
      }
      return next;
    });
  }, []);

  const deleteProfile = useCallback(
    (id: string) => {
      setProfiles((current) => {
        const next = current.filter((p) => p.id !== id);
        if (next.length === 0) {
          setActiveProfileId(null);
          return next;
        }
        if (activeProfileId === id) {
          const primary = next.find((p) => p.isPrimary) ?? next[0] ?? null;
          if (primary) setActiveProfileId(primary.id);
        }
        return next;
      });
    },
    [activeProfileId],
  );

  const selectProfile = useCallback((id: string | null) => {
    setActiveProfileId(id);
  }, []);

  /* ---------- Liste de lecture ---------- */
  const addToWatchList = useCallback(
    (entry: Omit<WatchListEntry, "updatedAt">) => {
      persistWatchList((current) => {
        const existing = current.findIndex((i) => i.animeId === entry.animeId);
        const updated: WatchListEntry = { ...entry, updatedAt: Date.now() };
        if (existing >= 0) {
          const next = [...current];
          next[existing] = updated;
          return next;
        }
        return [updated, ...current];
      });
    },
    [persistWatchList],
  );

  const removeFromWatchList = useCallback(
    (animeId: number) => {
      persistWatchList((current) => current.filter((i) => i.animeId !== animeId));
    },
    [persistWatchList],
  );

  const updateWatchEntry = useCallback(
    (animeId: number, patch: Partial<WatchListEntry>) => {
      persistWatchList((current) =>
        current.map((i) => (i.animeId === animeId ? { ...i, ...patch, updatedAt: Date.now() } : i)),
      );
    },
    [persistWatchList],
  );

  const value = useMemo(
    () => ({
      profiles,
      activeProfile,
      activeProfileId,
      watchList,
      canCreate,
      freeSlots,
      createProfile,
      updateProfile,
      deleteProfile,
      selectProfile,
      addToWatchList,
      removeFromWatchList,
      updateWatchEntry,
    }),
    [
      profiles,
      activeProfile,
      activeProfileId,
      watchList,
      canCreate,
      freeSlots,
      createProfile,
      updateProfile,
      deleteProfile,
      selectProfile,
      addToWatchList,
      removeFromWatchList,
      updateWatchEntry,
    ],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export { DEFAULT_GRADIENTS, BANNER_GRADIENTS, FALLBACK_BANNER_GRADIENT, MAX_PROFILES };
