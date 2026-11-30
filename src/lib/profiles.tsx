/* ============================================================================
  Profils Nocturia — contexte centralisé, 100 % serveur via routes API
  Toutes les lectures/écritures Supabase passent par /api/profiles et /api/watch/*
  avec credentials: "include" (cookie Discord HMAC-SHA256).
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
import { useAuth } from "@/lib/auth";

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

const ACTIVE_PROFILE_ID_KEY = "nocturia-active-profile-id";
const MAX_PROFILES = 4;

const FALLBACK_AVATAR_GRADIENT = "bg-gradient-to-br from-primary via-chart-4 to-chart-5";
const FALLBACK_BANNER_GRADIENT = "bg-gradient-to-br from-[#16171d] via-primary/25 to-[#16171d]";

function isAvatarSource(value: unknown): value is AvatarSource {
  return value === "discord" || value === "anilist" || value === "initial";
}

function isBannerSource(value: unknown): value is BannerSource {
  return value === "discord" || value === "anilist" || value === "gradient";
}

function isWatchStatus(value: unknown): value is WatchStatus {
  return value === "En cours" || value === "À voir" || value === "Terminés" || value === "Favoris";
}

function normalizeProfile(value: unknown): NocturiaProfile {
  if (!value || typeof value !== "object") throw new Error("Profil invalide");
  const p = value as Partial<Record<keyof NocturiaProfile, unknown>>;
  return {
    id: typeof p.id === "string" && p.id ? p.id : crypto.randomUUID(),
    name: typeof p.name === "string" && p.name ? String(p.name).slice(0, 30) : "Nouveau profil",
    bio: typeof p.bio === "string" ? String(p.bio).slice(0, 300) : "",
    isPrimary: Boolean(p.isPrimary),
    avatarSource: isAvatarSource(p.avatarSource) ? p.avatarSource : "initial",
    avatarUrl: typeof p.avatarUrl === "string" && p.avatarUrl ? p.avatarUrl : null,
    avatarCharacterName: typeof p.avatarCharacterName === "string" && p.avatarCharacterName ? p.avatarCharacterName : null,
    bannerSource: isBannerSource(p.bannerSource) ? p.bannerSource : "gradient",
    bannerUrl: typeof p.bannerUrl === "string" && p.bannerUrl ? p.bannerUrl : null,
    bannerAnimeTitle: typeof p.bannerAnimeTitle === "string" && p.bannerAnimeTitle ? p.bannerAnimeTitle : null,
    accentGradient: typeof p.accentGradient === "string" && p.accentGradient ? String(p.accentGradient) : FALLBACK_AVATAR_GRADIENT,
    createdAt: typeof p.createdAt === "string" && p.createdAt ? String(p.createdAt) : new Date().toISOString(),
  };
}

function normalizeWatchEntry(value: unknown): WatchListEntry {
  if (!value || typeof value !== "object") throw new Error("Entrée de liste invalide");
  const p = value as Partial<WatchListEntry>;
  return {
    animeId: typeof p.animeId === "number" ? p.animeId : 0,
    title: typeof p.title === "string" ? p.title : "",
    coverImage: typeof p.coverImage === "string" ? p.coverImage : null,
    status: isWatchStatus(p.status) ? p.status : "À voir",
    episode: typeof p.episode === "number" ? p.episode : 1,
    totalEpisodes: typeof p.totalEpisodes === "number" ? p.totalEpisodes : 12,
    language: p.language === "VOSTFR" || p.language === "VF" ? p.language : "VOSTFR",
    updatedAt: typeof p.updatedAt === "number" ? p.updatedAt : Date.now(),
  };
}

function normalizeHistoryItem(value: unknown): HistoryItem {
  if (!value || typeof value !== "object") throw new Error("Entrée d'historique invalide");
  const p = value as Partial<HistoryItem>;
  return {
    animeId: typeof p.animeId === "number" ? p.animeId : 0,
    title: typeof p.title === "string" ? p.title : "",
    coverImage: typeof p.coverImage === "string" ? p.coverImage : null,
    season: typeof p.season === "number" ? p.season : 1,
    episode: typeof p.episode === "number" ? p.episode : 1,
    totalEpisodes: typeof p.totalEpisodes === "number" ? p.totalEpisodes : 12,
    language: p.language === "VOSTFR" || p.language === "VF" ? p.language : "VOSTFR",
    updatedAt: typeof p.updatedAt === "number" ? p.updatedAt : Date.now(),
  };
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
  return res.json();
}

interface ProfileContextValue {
  profiles: NocturiaProfile[];
  activeProfile: NocturiaProfile | null;
  activeProfileId: string | null;
  watchList: WatchListEntry[];
  watchHistory: HistoryItem[];
  isAuthLoading: boolean;
  isProfilesLoading: boolean;
  isCloudReady: boolean;
  canCreate: boolean;
  freeSlots: number;
  createProfile: (input: Omit<Partial<NocturiaProfile>, "id" | "createdAt"> & { id?: string }) => Promise<string | undefined>;
  updateProfile: (id: string, patch: Partial<NocturiaProfile>) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  selectProfile: (id: string | null) => void;
  addToWatchList: (entry: Omit<WatchListEntry, "updatedAt">) => void;
  removeFromWatchList: (animeId: number) => void;
  updateWatchEntry: (animeId: number, patch: Partial<WatchListEntry>) => void;
  addToHistory: (entry: Omit<HistoryItem, "updatedAt">) => void;
  removeFromHistory: (animeId: number) => void;
  loadFromCloud: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile doit être utilisé dans un ProfileProvider");
  return ctx;
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, loading: isAuthLoading } = useAuth();
  const [profiles, setProfiles] = useState<NocturiaProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [watchList, setWatchList] = useState<WatchListEntry[]>([]);
  const [watchHistory, setWatchHistory] = useState<HistoryItem[]>([]);
  const [isProfilesLoading, setIsProfilesLoading] = useState(false);
  const [isCloudReady, setIsCloudReady] = useState(false);
  const activeProfile = useMemo(() => profiles.find((p) => p.id === activeProfileId) ?? null, [profiles, activeProfileId]);
  const canCreate = profiles.length < MAX_PROFILES;
  const freeSlots = MAX_PROFILES - profiles.length;

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      setProfiles([]);
      setActiveProfileId(null);
      setWatchList([]);
      setWatchHistory([]);
      setIsProfilesLoading(false);
      setIsCloudReady(false);
      return;
    }
    loadProfilesFromCloud();
  }, [isAuthLoading, user]);

  const loadProfilesFromCloud = useCallback(async () => {
    if (!user) return;
    setIsProfilesLoading(true);
    try {
      // Charger les profils depuis l'API
      const data = await fetchJson<{ ok: boolean; profiles: any[]; created?: boolean }>("/api/profiles");
      if (!data.ok || !data.profiles) {
        console.warn("[Profiles] Réponse API invalide", data);
        setIsProfilesLoading(false);
        setIsCloudReady(false);
        return;
      }
      const normalized: NocturiaProfile[] = data.profiles.map(normalizeProfile);
      setProfiles(normalized);

      // Charger les paramètres utilisateur pour récupérer active_profile_id
      let cloudActiveProfileId: string | null = null;
      try {
        const settingsRes = await fetchJson<{ ok: boolean; settings: { active_profile_id: string | null } }>("/api/settings");
        if (settingsRes.ok && settingsRes.settings) {
          cloudActiveProfileId = settingsRes.settings.active_profile_id ?? null;
        }
      } catch (err) {
        console.warn("[Profiles] Impossible de charger les paramètres utilisateur:", err);
      }

      const primary = normalized.find((p) => p.isPrimary) ?? normalized[0] ?? null;
      let nextActiveId: string | null = null;

      // Ordre de priorité strict :
      // 1. active_profile_id depuis /api/settings (s'il existe dans la liste des profils)
      // 2. localStorage (si l'ID existe dans la liste)
      // 3. profil principal (isPrimary)
      // 4. profiles[0]
      if (cloudActiveProfileId && normalized.some((p) => p.id === cloudActiveProfileId)) {
        nextActiveId = cloudActiveProfileId;
        console.log("[Profiles] ✅ Profil actif restauré depuis /api/settings", { activeId: nextActiveId });
      } else {
        const savedActiveId = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_PROFILE_ID_KEY) : null;
        if (savedActiveId && normalized.some((p) => p.id === savedActiveId)) {
          nextActiveId = savedActiveId;
          console.log("[Profiles] ✅ Profil actif restauré depuis localStorage", { activeId: nextActiveId });
        } else if (primary) {
          nextActiveId = primary.id;
          console.log("[Profiles] ✅ Profil principal sélectionné automatiquement", { activeId: primary.id });
        }
      }

      setActiveProfileId(nextActiveId);
      if (nextActiveId && typeof window !== "undefined") window.localStorage.setItem(ACTIVE_PROFILE_ID_KEY, nextActiveId);
      setIsProfilesLoading(false);
      setIsCloudReady(true);
      if (nextActiveId) await loadWatchDataForProfile(nextActiveId);
    } catch (err) {
      console.error("[Profiles] Erreur chargement profils depuis cloud:", err);
      setIsProfilesLoading(false);
      setIsCloudReady(false);
    }
  }, [user]);

  const loadWatchDataForProfile = useCallback(async (profileId: string) => {
    try {
      const [listData, historyData] = await Promise.all([
        fetchJson<{ ok: boolean; watchList: any[] }>(`/api/watch/list?profileId=${encodeURIComponent(profileId)}`),
        fetchJson<{ ok: boolean; history: any[] }>(`/api/watch/history?profileId=${encodeURIComponent(profileId)}`),
      ]);
      if (listData.ok) {
        const entries = (listData.watchList ?? []).map(normalizeWatchEntry);
        setWatchList(entries);
      }
      if (historyData.ok) {
        const items = (historyData.history ?? []).map(normalizeHistoryItem);
        setWatchHistory(items);
      }
    } catch (err) {
      console.error("[Profiles] Erreur chargement watch data:", err);
    }
  }, []);

  useEffect(() => {
    try {
      if (activeProfileId) window.localStorage.setItem(ACTIVE_PROFILE_ID_KEY, activeProfileId);
      else window.localStorage.removeItem(ACTIVE_PROFILE_ID_KEY);
    } catch { /* ignore */ }
  }, [activeProfileId]);

  // Synchroniser activeProfileId dans /api/settings quand l'utilisateur est connecté
  useEffect(() => {
    if (!user || !activeProfileId) return;

    const syncActiveProfile = async () => {
      try {
        const res = await fetch("/api/settings", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active_profile_id: activeProfileId }),
        });
        if (!res.ok) {
          console.error("[Profiles] Erreur synchronisation active_profile_id:", res.status);
        }
      } catch (err) {
        console.error("[Profiles] Erreur synchronisation active_profile_id:", err);
      }
    };

    syncActiveProfile();
  }, [user, activeProfileId]);

  useEffect(() => {
    const handleAuthChange = () => {
      if (user && isCloudReady && activeProfileId) loadWatchDataForProfile(activeProfileId);
    };
    window.addEventListener("nocturia:auth-changed", handleAuthChange as EventListener);
    return () => window.removeEventListener("nocturia:auth-changed", handleAuthChange as EventListener);
  }, [user, isCloudReady, activeProfileId, loadWatchDataForProfile]);

  const createProfile = useCallback(async (input: Omit<Partial<NocturiaProfile>, "id" | "createdAt"> & { id?: string }): Promise<string | undefined> => {
    try {
      const data = await fetchJson<{ ok: boolean; profile: NocturiaProfile }>("/api/profiles", {
        method: "POST",
        body: JSON.stringify({
          name: input.name ?? "Nouveau profil",
          avatarSource: input.avatarSource ?? "initial",
          avatarUrl: input.avatarUrl ?? null,
          avatarCharacterName: input.avatarCharacterName ?? null,
          bannerSource: input.bannerSource ?? "gradient",
          bannerUrl: input.bannerUrl ?? null,
          bannerAnimeTitle: input.bannerAnimeTitle ?? null,
          accentGradient: input.accentGradient ?? FALLBACK_AVATAR_GRADIENT,
          isPrimary: input.isPrimary,
        }),
      });
      if (!data.ok || !data.profile) {
        console.error("[Profiles] Échec création profil:", data);
        return undefined;
      }
      const newProfile = normalizeProfile(data.profile);
      setProfiles((current) => {
        const next = [newProfile, ...current].slice(0, MAX_PROFILES);
        if (newProfile.isPrimary || current.length === 0) {
          return next.map((p) => ({ ...p, isPrimary: p.id === newProfile.id ? true : p.isPrimary && current.length === 0 ? false : p.isPrimary }));
        }
        return next;
      });
      if (!activeProfileId) {
        setActiveProfileId(newProfile.id);
        if (typeof window !== "undefined") window.localStorage.setItem(ACTIVE_PROFILE_ID_KEY, newProfile.id);
      }
      return newProfile.id;
    } catch (err) {
      console.error("[Profiles] Erreur création profil:", err);
      return undefined;
    }
  }, [activeProfileId]);

  const updateProfile = useCallback(async (id: string, patch: Partial<NocturiaProfile>): Promise<void> => {
    try {
      const updateBody: Record<string, unknown> = { profileId: id };
      if (patch.name !== undefined) updateBody["name"] = patch.name;
      if (patch.bio !== undefined) updateBody["bio"] = patch.bio;
      if (patch.avatarSource !== undefined) updateBody["avatarSource"] = patch.avatarSource;
      if (patch.avatarUrl !== undefined) updateBody["avatarUrl"] = patch.avatarUrl;
      if (patch.avatarCharacterName !== undefined) updateBody["avatarCharacterName"] = patch.avatarCharacterName;
      if (patch.bannerSource !== undefined) updateBody["bannerSource"] = patch.bannerSource;
      if (patch.bannerUrl !== undefined) updateBody["bannerUrl"] = patch.bannerUrl;
      if (patch.bannerAnimeTitle !== undefined) updateBody["bannerAnimeTitle"] = patch.bannerAnimeTitle;
      if (patch.accentGradient !== undefined) updateBody["accentGradient"] = patch.accentGradient;
      if (patch.isPrimary !== undefined) updateBody["isPrimary"] = patch.isPrimary;
      const data = await fetchJson<{ ok: boolean; profile: NocturiaProfile }>("/api/profiles", {
        method: "PATCH",
        body: JSON.stringify(updateBody),
      });
      if (!data.ok || !data.profile) {
        console.error("[Profiles] Échec mise à jour profil:", data);
        return;
      }
      const updated = normalizeProfile(data.profile);
      setProfiles((current) => current.map((p) => (p.id === id ? updated : p)));
    } catch (err) {
      console.error("[Profiles] Erreur mise à jour profil:", err);
    }
  }, []);

  const deleteProfile = useCallback(async (id: string): Promise<void> => {
    try {
      await fetchJson<{ ok: boolean }>("/api/profiles", {
        method: "DELETE",
        body: JSON.stringify({ profileId: id }),
      });
      setProfiles((current) => {
        const next = current.filter((p) => p.id !== id);
        if (next.length === 0) {
          setActiveProfileId(null);
          if (typeof window !== "undefined") window.localStorage.removeItem(ACTIVE_PROFILE_ID_KEY);
          return next;
        }
        if (activeProfileId === id) {
          const primary = next.find((p) => p.isPrimary) ?? next[0] ?? null;
          if (primary) {
            setActiveProfileId(primary.id);
            if (typeof window !== "undefined") window.localStorage.setItem(ACTIVE_PROFILE_ID_KEY, primary.id);
            loadWatchDataForProfile(primary.id);
          }
        }
        return next;
      });
    } catch (err) {
      console.error("[Profiles] Erreur suppression profil:", err);
    }
  }, [activeProfileId, loadWatchDataForProfile]);

  const selectProfile = useCallback((id: string | null) => { setActiveProfileId(id); }, []);

  const addToWatchList = useCallback((entry: Omit<WatchListEntry, "updatedAt">) => {
    if (!activeProfileId) return;
    setWatchList((prev) => {
      const existing = prev.findIndex((i) => i.animeId === entry.animeId);
      const updated: WatchListEntry = { ...entry, updatedAt: Date.now() };
      const next = existing >= 0 ? prev.map((i, idx) => (idx === existing ? updated : i)) : [updated, ...prev];
      fetchJson<{ ok: boolean }>("/api/watch/list", {
        method: "POST",
        body: JSON.stringify({ profileId: activeProfileId, animeId: entry.animeId, title: entry.title, coverImage: entry.coverImage, status: entry.status, episode: entry.episode, totalEpisodes: entry.totalEpisodes, language: entry.language }),
      }).catch((err) => console.error("[WatchList] Erreur sauvegarde serveur:", err));
      return next;
    });
  }, [activeProfileId]);

  const removeFromWatchList = useCallback((animeId: number) => {
    if (!activeProfileId) return;
    setWatchList((prev) => {
      const next = prev.filter((i) => i.animeId !== animeId);
      fetchJson<{ ok: boolean }>("/api/watch/list", {
        method: "DELETE",
        body: JSON.stringify({ profileId: activeProfileId, animeId }),
      }).catch((err) => console.error("[WatchList] Erreur suppression serveur:", err));
      return next;
    });
  }, [activeProfileId]);

  const updateWatchEntry = useCallback((animeId: number, patch: Partial<WatchListEntry>) => {
    if (!activeProfileId) return;
    setWatchList((prev) => prev.map((i) => i.animeId === animeId ? { ...i, ...patch, updatedAt: Date.now() } : i));
    fetchJson<{ ok: boolean }>("/api/watch/list", {
      method: "POST",
      body: JSON.stringify({ profileId: activeProfileId, animeId, ...patch }),
    }).catch((err) => console.error("[WatchList] Erreur mise à jour serveur:", err));
  }, [activeProfileId]);

  const addToHistory = useCallback((entry: Omit<HistoryItem, "updatedAt">) => {
    if (!activeProfileId) return;
    setWatchHistory((prev) => {
      const existing = prev.findIndex((i) => i.animeId === entry.animeId && i.season === entry.season && i.episode === entry.episode);
      const updated: HistoryItem = { ...entry, updatedAt: Date.now() };
      const next = existing >= 0 ? prev.map((i, idx) => (idx === existing ? updated : i)) : [updated, ...prev];
      fetchJson<{ ok: boolean }>("/api/watch/progress", {
        method: "POST",
        body: JSON.stringify({ profileId: activeProfileId, animeId: entry.animeId, title: entry.title, coverImage: entry.coverImage, season: entry.season, episode: entry.episode, totalEpisodes: entry.totalEpisodes, language: entry.language, progressSeconds: 0 }),
      }).catch((err) => console.error("[History] Erreur sauvegarde serveur:", err));
      return next;
    });
  }, [activeProfileId]);

  const removeFromHistory = useCallback((animeId: number) => {
    if (!activeProfileId) return;
    setWatchHistory((prev) => {
      const next = prev.filter((i) => i.animeId !== animeId);
      fetchJson<{ ok: boolean }>("/api/watch/history", {
        method: "DELETE",
        body: JSON.stringify({ profileId: activeProfileId, animeId }),
      }).catch((err) => console.error("[History] Erreur suppression serveur:", err));
      return next;
    });
  }, [activeProfileId]);

  const loadFromCloud = useCallback(async () => {
    if (!user || !activeProfileId) return;
    setIsProfilesLoading(true);
    try { await loadProfilesFromCloud(); } finally { setIsProfilesLoading(false); }
  }, [user, activeProfileId, loadProfilesFromCloud]);

  const value = useMemo(() => ({
    profiles, activeProfile, activeProfileId, watchList, watchHistory,
    isAuthLoading, isProfilesLoading, isCloudReady,
    canCreate, freeSlots,
    createProfile, updateProfile, deleteProfile, selectProfile,
    addToWatchList, removeFromWatchList, updateWatchEntry,
    addToHistory, removeFromHistory, loadFromCloud,
  }), [profiles, activeProfile, activeProfileId, watchList, watchHistory, isAuthLoading, isProfilesLoading, isCloudReady, canCreate, freeSlots, createProfile, updateProfile, deleteProfile, selectProfile, addToWatchList, removeFromWatchList, updateWatchEntry, addToHistory, removeFromHistory, loadFromCloud]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export { MAX_PROFILES, FALLBACK_BANNER_GRADIENT };
