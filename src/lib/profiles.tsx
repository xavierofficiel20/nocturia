/* ============================================================================
  Profils Nocturia — contexte centralisé, synchronisé avec Supabase
  Stockage local : localStorage (fallback quand l'utilisateur n'est pas connecté).
  Tables Supabase : profiles, watch_list, watch_history, user_settings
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
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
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

/* ---------- Clés localStorage ---------- */

const PROFILES_KEY = "nocturia-profiles";
const ACTIVE_PROFILE_ID_KEY = "nocturia-active-profile-id";
const WATCH_LIST_KEY = (profileId: string) => `nocturia-watch-list-${profileId}`;
const WATCH_HISTORY_KEY = (profileId: string) => `nocturia-history-${profileId}`;
const MAX_PROFILES = 4;

/* ---------- Constantes ---------- */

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

/* ---------- Type guards ---------- */

function isAvatarSource(value: unknown): value is AvatarSource {
  return value === "discord" || value === "anilist" || value === "initial";
}

function isBannerSource(value: unknown): value is BannerSource {
  return value === "discord" || value === "anilist" || value === "gradient";
}

function isWatchStatus(value: unknown): value is WatchStatus {
  return (
    value === "En cours" || value === "À voir" || value === "Terminés" || value === "Favoris"
  );
}

/* ---------- Normalisation ---------- */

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

function normalizeWatchEntry(value: unknown): WatchListEntry {
  if (!value || typeof value !== "object") {
    throw new Error("Entrée de liste invalide");
  }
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
  if (!value || typeof value !== "object") {
    throw new Error("Entrée d'historique invalide");
  }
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

/* ---------- localStorage ---------- */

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

function readWatchList(profileId: string): WatchListEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCH_LIST_KEY(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeWatchEntry);
  } catch {
    return [];
  }
}

function writeWatchList(profileId: string, items: WatchListEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      WATCH_LIST_KEY(profileId),
      JSON.stringify(items),
    );
  } catch {
    /* storage unavailable */
  }
}

function readHistory(profileId: string): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCH_HISTORY_KEY(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeHistoryItem);
  } catch {
    return [];
  }
}

function writeHistory(profileId: string, items: HistoryItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      WATCH_HISTORY_KEY(profileId),
      JSON.stringify(items),
    );
  } catch {
    /* storage unavailable */
  }
}

/* ---------- Mapping Supabase (snake_case <-> camelCase) ---------- */

interface DbProfile {
  id: string;
  user_id: string;
  name: string;
  bio: string;
  is_primary: boolean;
  avatar_source: AvatarSource;
  avatar_url: string | null;
  avatar_character_name: string | null;
  banner_source: BannerSource;
  banner_url: string | null;
  banner_anime_title: string | null;
  accent_gradient: string;
  created_at: string;
}

interface DbWatchList {
  id: string;
  profile_id: string;
  anime_id: number;
  title: string;
  cover_image: string | null;
  status: WatchStatus;
  episode: number;
  total_episodes: number;
  language: "VOSTFR" | "VF";
  updated_at: string;
}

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

function dbProfileToProfile(db: DbProfile): NocturiaProfile {
  return {
    id: db.id,
    name: db.name,
    bio: db.bio,
    isPrimary: db.is_primary,
    avatarSource: db.avatar_source,
    avatarUrl: db.avatar_url,
    avatarCharacterName: db.avatar_character_name,
    bannerSource: db.banner_source,
    bannerUrl: db.banner_url,
    bannerAnimeTitle: db.banner_anime_title,
    accentGradient: db.accent_gradient,
    createdAt: db.created_at,
  };
}

function profileToDbProfile(
  profile: NocturiaProfile,
  userId: string,
): Partial<DbProfile> {
  return {
    id: profile.id,
    user_id: userId,
    name: profile.name,
    bio: profile.bio,
    is_primary: profile.isPrimary,
    avatar_source: profile.avatarSource,
    avatar_url: profile.avatarUrl,
    avatar_character_name: profile.avatarCharacterName,
    banner_source: profile.bannerSource,
    banner_url: profile.bannerUrl,
    banner_anime_title: profile.bannerAnimeTitle,
    accent_gradient: profile.accentGradient,
    created_at: profile.createdAt,
  };
}

function dbWatchListToEntry(db: DbWatchList): WatchListEntry {
  return {
    animeId: db.anime_id,
    title: db.title,
    coverImage: db.cover_image,
    status: db.status,
    episode: db.episode,
    totalEpisodes: db.total_episodes,
    language: db.language,
    updatedAt: new Date(db.updated_at).getTime(),
  };
}

function entryToDbWatchList(
  profileId: string,
  entry: WatchListEntry,
): Partial<DbWatchList> {
  return {
    profile_id: profileId,
    anime_id: entry.animeId,
    title: entry.title,
    cover_image: entry.coverImage,
    status: entry.status,
    episode: entry.episode,
    total_episodes: entry.totalEpisodes,
    language: entry.language,
    updated_at: new Date(entry.updatedAt).toISOString(),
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

/* ---------- Contexte ---------- */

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
  addToHistory: (entry: Omit<HistoryItem, "updatedAt">) => void;
  removeFromHistory: (animeId: number) => void;
  /** Charge l'historique et la liste depuis le cloud (après connexion) */
  loadFromCloud: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile doit être utilisé dans un ProfileProvider");
  return ctx;
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<NocturiaProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [watchList, setWatchList] = useState<WatchListEntry[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId],
  );

  const canCreate = profiles.length < MAX_PROFILES;
  const freeSlots = MAX_PROFILES - profiles.length;

  /* ---------- Chargement initial ---------- */
  useEffect(() => {
    // Ne rien faire si l'utilisateur n'est pas encore défini (chargement en cours)
    if (user === undefined) return;

    let next: NocturiaProfile[] = [];
    let activeId: string | null = null;

    if (isSupabaseConfigured && supabase && user) {
      // Charger depuis Supabase
      const loadFromCloud = async () => {
        if (!supabase) return;
        try {
          const { data: dbProfiles, error } = await supabase
            .from("profiles")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false });

          if (error) throw error;

          const cloudProfiles = (dbProfiles ?? []).map(dbProfileToProfile);

          // Si le cloud a des profils, les utiliser et synchroniser localStorage
          if (cloudProfiles.length > 0) {
            next = cloudProfiles;
            writeProfiles(next);
            console.log("[Profiles] ✅ Profils chargés depuis Supabase", { count: next.length, userId: user.id });
          } else {
            // Cloud vide : vérifier localStorage pour migration
            const localProfiles = readProfiles();
            if (localProfiles.length > 0) {
              const profilesWithUserId = localProfiles.map((p) => ({
                ...p,
                id: p.id || generateId(),
              }));
              await supabase.from("profiles").insert(
                profilesWithUserId.map((p) => profileToDbProfile(p, user.id)),
              );
              next = profilesWithUserId;
              writeProfiles(next);
              console.log("[Profiles] ✅ Profils migrés depuis localStorage vers Supabase", { count: next.length });
            } else {
              next = [];
              console.log("[Profiles] ℹ️ Aucun profil existant - nouvel utilisateur");
            }
          }

          // Déterminer le profil actif
          // Sur un nouvel appareil, localStorage est vide, donc on prend le profil principal
          const savedActiveId = window.localStorage.getItem(ACTIVE_PROFILE_ID_KEY) || null;
          const primary = next.find((p) => p.isPrimary) ?? next[0] ?? null;
          
          if (savedActiveId && next.some((p) => p.id === savedActiveId)) {
            activeId = savedActiveId;
            console.log("[Profiles] ✅ Profil actif restauré depuis localStorage", { activeId });
          } else if (primary) {
            activeId = primary.id;
            console.log("[Profiles] ✅ Profil principal sélectionné automatiquement", { activeId: primary.id });
          }
        } catch (err) {
          console.error("[Profiles] Erreur chargement Supabase:", err);
          // Fallback localStorage
          next = readProfiles();
          const savedActiveId = window.localStorage.getItem(ACTIVE_PROFILE_ID_KEY) || null;
          const primary = next.find((p) => p.isPrimary) ?? next[0] ?? null;
          if (savedActiveId && next.some((p) => p.id === savedActiveId)) {
            activeId = savedActiveId;
          } else if (primary) {
            activeId = primary.id;
          }
        } finally {
          setProfiles(next);
          setActiveProfileId(activeId);
          setIsLoaded(true);
        }
      };

      loadFromCloud();
    } else {
      // Mode localStorage uniquement (pas d'utilisateur connecté ou Supabase non configuré)
      const localProfiles = readProfiles();
      const savedActiveId = window.localStorage.getItem(ACTIVE_PROFILE_ID_KEY) || null;
      const primary = localProfiles.find((p) => p.isPrimary) ?? localProfiles[0] ?? null;
      let activeId: string | null = null;
      if (savedActiveId && localProfiles.some((p) => p.id === savedActiveId)) {
        activeId = savedActiveId;
      } else if (primary) {
        activeId = primary.id;
      }
      setProfiles(localProfiles);
      setActiveProfileId(activeId);
      setIsLoaded(true);
    }
  }, [user, isSupabaseConfigured, supabase]);

  /* ---------- Persistance des profils (localStorage + Supabase) ---------- */
  useEffect(() => {
    if (!isLoaded) return;
    if (profiles.length > 0) writeProfiles(profiles);

    if (isSupabaseConfigured && supabase && user && profiles.length > 0) {
      const upsertPromises = profiles.map((p) =>
        supabase!.from("profiles").upsert(profileToDbProfile(p, user.id)),
      );
      Promise.all(upsertPromises).catch((err) => {
        console.error("[Profiles] Erreur upsert Supabase:", err);
      });
    }
  }, [profiles, isLoaded, user, isSupabaseConfigured, supabase]);

  /* ---------- Persistance de l'identifiant actif ---------- */
  useEffect(() => {
    try {
      if (activeProfileId) window.localStorage.setItem(ACTIVE_PROFILE_ID_KEY, activeProfileId);
      else window.localStorage.removeItem(ACTIVE_PROFILE_ID_KEY);
    } catch {
      /* ignore */
    }
  }, [activeProfileId]);

  /* ---------- Liste de lecture et historique du profil actif ---------- */
  useEffect(() => {
    if (!activeProfileId) {
      setWatchList([]);
      return;
    }

    const loadWatchListAndHistory = async () => {
      let items: WatchListEntry[] = [];

      if (isSupabaseConfigured && user) {
        try {
          // Utiliser l'API serveur qui vérifie la session Discord
          const [listResponse, historyResponse] = await Promise.all([
            fetch("/api/watch/list", { credentials: "include" }),
            fetch("/api/watch/history", { credentials: "include" }),
          ]);
          
          if (listResponse.ok) {
            const data = await listResponse.json();
            items = data.watchList ?? [];
            writeWatchList(activeProfileId, items);
          } else if (listResponse.status === 401) {
            // Non authentifié, utiliser localStorage
            items = readWatchList(activeProfileId);
          } else {
            throw new Error(`HTTP ${listResponse.status}`);
          }

          // Charger l'historique
          if (historyResponse.ok) {
            const historyData = await historyResponse.json();
            const historyItems = historyData.history ?? [];
            writeHistory(activeProfileId, historyItems);
          }
        } catch (err) {
          console.error("[WatchList/History] Erreur chargement via API:", err);
          items = readWatchList(activeProfileId);
        }
      } else {
        items = readWatchList(activeProfileId);
      }

      setWatchList(items);
    };

    loadWatchListAndHistory();
  }, [activeProfileId, user, isSupabaseConfigured]);

  /* ---------- Chargement depuis le cloud (après connexion) ---------- */
  const loadFromCloud = useCallback(async () => {
    if (!activeProfileId || !user || !isSupabaseConfigured) return;

    console.log("[Profiles] 🔄 Chargement watch_list et watch_history depuis le cloud", { activeProfileId, userId: user.id });

    try {
      // Charger la liste de lecture
      const listResponse = await fetch("/api/watch/list", { credentials: "include" });
      if (listResponse.ok) {
        const listData = await listResponse.json();
        const items = listData.watchList ?? [];
        writeWatchList(activeProfileId, items);
        setWatchList(items);
        console.log("[Profiles] ✅ watch_list chargée", { count: items.length });
      } else if (listResponse.status === 401) {
        console.log("[Profiles] ⚠️ Non authentifié pour watch_list, utilisation localStorage");
      } else {
        console.error("[Profiles] Erreur chargement watch_list:", listResponse.status);
      }

      // Charger l'historique
      const historyResponse = await fetch("/api/watch/history", { credentials: "include" });
      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        const historyItems = historyData.history ?? [];
        writeHistory(activeProfileId, historyItems);
        console.log("[Profiles] ✅ watch_history chargée", { count: historyItems.length });
      } else if (historyResponse.status === 401) {
        console.log("[Profiles] ⚠️ Non authentifié pour watch_history, utilisation localStorage");
      } else {
        console.error("[Profiles] Erreur chargement watch_history:", historyResponse.status);
      }
    } catch (err) {
      console.error("[Profiles] Erreur loadFromCloud:", err);
    }
  }, [activeProfileId, user, isSupabaseConfigured]);

  /* ---------- Écouter les changements d'authentification ---------- */
  useEffect(() => {
    const handleAuthChange = (event: CustomEvent) => {
      if (event.detail?.authenticated && user && activeProfileId) {
        loadFromCloud();
      }
    };

    window.addEventListener("nocturia:auth-changed", handleAuthChange as EventListener);
    return () => window.removeEventListener("nocturia:auth-changed", handleAuthChange as EventListener);
  }, [user, activeProfileId, loadFromCloud]);

  /* ---------- Déclencher loadFromCloud quand l'utilisateur se connecte et les profils sont chargés ---------- */
  useEffect(() => {
    if (isLoaded && user && activeProfileId && isSupabaseConfigured) {
      loadFromCloud();
    }
  }, [isLoaded, user, activeProfileId, isSupabaseConfigured, loadFromCloud]);

  const persistWatchList = useCallback(
    (next: WatchListEntry[] | ((prev: WatchListEntry[]) => WatchListEntry[])) => {
      setWatchList((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        if (activeProfileId) {
          writeWatchList(activeProfileId, resolved);

          if (isSupabaseConfigured && supabase && user) {
            // Upsert chaque entrée
            const upserts = resolved.map((e) =>
              Promise.resolve(
                supabase!.from("watch_list").upsert(entryToDbWatchList(activeProfileId, e), {
                  onConflict: "profile_id,anime_id",
                }),
              ),
            );
            Promise.all(upserts).catch((err: unknown) => {
              const error = err as { code?: string; message?: string; details?: string } | undefined;
              console.error("[WatchList] Erreur upsert Supabase:", { 
                code: error?.code, 
                message: error?.message, 
                details: error?.details 
              });
            });
          }
        }
        return resolved;
      });
    },
    [activeProfileId, user, isSupabaseConfigured, supabase],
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

      // Supprimer de Supabase si connecté
      if (isSupabaseConfigured && supabase && user) {
        Promise.resolve(
          supabase.from("profiles").delete().eq("id", id).eq("user_id", user.id),
        ).catch((err: unknown) => {
          console.error("[Profiles] Erreur suppression Supabase:", err);
        });
      }
    },
    [activeProfileId, user, isSupabaseConfigured, supabase],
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
      persistWatchList((current) => {
        const next = current.filter((i) => i.animeId !== animeId);
        if (isSupabaseConfigured && supabase && user && activeProfileId) {
          Promise.resolve(
            supabase
              .from("watch_list")
              .delete()
              .eq("profile_id", activeProfileId)
              .eq("anime_id", animeId),
          ).catch((err: unknown) => {
            const error = err as { code?: string; message?: string; details?: string } | undefined;
            console.error("[WatchList] Erreur suppression Supabase:", { 
              code: error?.code, 
              message: error?.message, 
              details: error?.details 
            });
          });
        }
        return next;
      });
    },
    [persistWatchList, activeProfileId, user, isSupabaseConfigured, supabase],
  );

  const updateWatchEntry = useCallback(
    (animeId: number, patch: Partial<WatchListEntry>) => {
      persistWatchList((current) =>
        current.map((i) => (i.animeId === animeId ? { ...i, ...patch, updatedAt: Date.now() } : i)),
      );
    },
    [persistWatchList],
  );

  /* ---------- Historique (Reprendre la lecture) ---------- */
  const addToHistory = useCallback(
    (entry: Omit<HistoryItem, "updatedAt">) => {
      if (!activeProfileId) return;
      const items = readHistory(activeProfileId);
      const now = Date.now();
      const existing = items.findIndex(
        (i) => i.animeId === entry.animeId && i.season === entry.season && i.episode === entry.episode,
      );
      const updated: HistoryItem = { ...entry, updatedAt: now };
      let next: HistoryItem[];
      if (existing >= 0) {
        next = [...items];
        next[existing] = updated;
      } else {
        next = [updated, ...items];
      }
      writeHistory(activeProfileId, next);

      // Sauvegarder via l'API serveur (avec auth Discord)
      if (isSupabaseConfigured && user) {
        fetch("/api/watch/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            animeId: entry.animeId,
            tmdb: entry.animeId, // Fallback, le serveur retrouvera le bon TMDB
            type: "tv",
            season: entry.season,
            episode: entry.episode,
            lang: entry.language,
            progressSeconds: 0,
          }),
        }).catch((err: unknown) => {
          const error = err as { code?: string; message?: string; details?: string } | undefined;
          console.error("[History] Erreur sauvegarde via API:", { 
            code: error?.code, 
            message: error?.message, 
            details: error?.details 
          });
        });
      }
    },
    [activeProfileId, user, isSupabaseConfigured],
  );

  const removeFromHistory = useCallback(
    (animeId: number) => {
      if (!activeProfileId) return;
      const items = readHistory(activeProfileId).filter((i) => i.animeId !== animeId);
      writeHistory(activeProfileId, items);

      if (isSupabaseConfigured && supabase && user) {
        Promise.resolve(
          supabase
            .from("watch_history")
            .delete()
            .eq("profile_id", activeProfileId)
            .eq("anime_id", animeId),
        ).catch((err: unknown) => {
          const error = err as { code?: string; message?: string; details?: string } | undefined;
          console.error("[History] Erreur suppression Supabase:", { 
            code: error?.code, 
            message: error?.message, 
            details: error?.details 
          });
        });
      }
    },
    [activeProfileId, user, isSupabaseConfigured, supabase],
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
      addToHistory,
      removeFromHistory,
      loadFromCloud,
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
      addToHistory,
      removeFromHistory,
      loadFromCloud,
    ],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export { DEFAULT_GRADIENTS, BANNER_GRADIENTS, FALLBACK_BANNER_GRADIENT, MAX_PROFILES };