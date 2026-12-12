import { useCallback, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profiles";
import {
  EXTRAS_LOCAL_MUTATION_EVENT,
  hasLocalExtrasData,
  hydrateExtrasFromCloud,
  readExtras,
  type NocturiaExtrasState,
} from "@/lib/nocturia-extras";
import {
  getAllAnimeNotes,
  hydrateNotesFromCloud,
  NOTES_LOCAL_MUTATION_EVENT,
  type AnimePersonalNote,
} from "@/lib/anime-notes";

/**
 * Synchronise automatiquement toutes les nouvelles données utilisateur (récemment consultés,
 * tags, moments marquants, collections, comparateur, objectif annuel, streak, arcade XP/records,
 * bingo, sondages et notes personnelles) entre tous les appareils connectés au compte Discord.
 */
export function CloudExtrasSync() {
  const { user } = useAuth();
  const { activeProfileId, isCloudReady } = useProfile();

  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPulledAtRef = useRef<number>(0);
  const syncedKeyRef = useRef<string | null>(null);

  const pushExtras = useCallback(async (profileId: string, state: NocturiaExtrasState) => {
    try {
      await fetch("/api/extras", {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ profileId, extras: state }),
      });
    } catch {
      // Silencieux en cas de perte réseau : localStorage garde la dernière version
    }
  }, []);

  const pullFromCloud = useCallback(
    async (profileId: string, signal?: AbortSignal) => {
      try {
        const [extrasRes, notesRes] = await Promise.all([
          fetch(`/api/extras?profileId=${encodeURIComponent(profileId)}`, {
            credentials: "include",
            cache: "no-store",
            ...(signal ? { signal } : {}),
          }),
          fetch(`/api/notes?profileId=${encodeURIComponent(profileId)}`, {
            credentials: "include",
            cache: "no-store",
            ...(signal ? { signal } : {}),
          }),
        ]);

        if (extrasRes.ok) {
          const payload = (await extrasRes.json()) as {
            ok?: boolean;
            hasCloudData?: boolean;
            extras?: NocturiaExtrasState;
          };
          if (payload.ok && payload.extras) {
            const local = readExtras();
            if (payload.hasCloudData) {
              hydrateExtrasFromCloud(payload.extras);
            } else if (hasLocalExtrasData(local)) {
              // Première connexion : transfère les données locales vers Supabase
              void pushExtras(profileId, local);
            }
          }
        }

        if (notesRes.ok) {
          const payload = (await notesRes.json()) as {
            ok?: boolean;
            notes?: Record<string, AnimePersonalNote>;
          };
          if (payload.ok && payload.notes) {
            const cloudNotes = payload.notes;
            const localNotes = getAllAnimeNotes();
            if (Object.keys(cloudNotes).length > 0) {
              hydrateNotesFromCloud(cloudNotes);
            } else if (Object.keys(localNotes).length > 0) {
              void fetch("/api/notes", {
                method: "PUT",
                credentials: "include",
                headers: {
                  "Content-Type": "application/json",
                  "X-Requested-With": "XMLHttpRequest",
                },
                body: JSON.stringify({ profileId, notes: localNotes }),
              }).catch(() => undefined);
            }
          }
        }

        lastPulledAtRef.current = Date.now();
      } catch {
        // Ignore abort / network errors
      }
    },
    [pushExtras],
  );

  // 1. Chargement initial dès connexion / changement de profil actif
  useEffect(() => {
    if (!user || !isCloudReady || !activeProfileId) {
      syncedKeyRef.current = null;
      return;
    }

    const syncKey = `${user.discordId}:${activeProfileId}`;
    if (syncedKeyRef.current === syncKey) return;
    syncedKeyRef.current = syncKey;

    const controller = new AbortController();
    void pullFromCloud(activeProfileId, controller.signal);
    return () => controller.abort();
  }, [activeProfileId, isCloudReady, pullFromCloud, user]);

  // 2. Re-synchronisation discrète lors du retour sur l'onglet (changement d'appareil)
  useEffect(() => {
    if (!user || !isCloudReady || !activeProfileId) return;

    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastPulledAtRef.current < 30_000) return;
      void pullFromCloud(activeProfileId);
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [activeProfileId, isCloudReady, pullFromCloud, user]);

  // 3. Push debounced vers Supabase à chaque modification locale des extras
  useEffect(() => {
    if (!user || !isCloudReady || !activeProfileId) return;

    const onExtrasMutation = (event: Event) => {
      const next = (event as CustomEvent<NocturiaExtrasState>).detail ?? readExtras();
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      pushTimerRef.current = setTimeout(() => {
        pushTimerRef.current = null;
        void pushExtras(activeProfileId, next);
      }, 700);
    };

    window.addEventListener(EXTRAS_LOCAL_MUTATION_EVENT, onExtrasMutation);
    return () => {
      window.removeEventListener(EXTRAS_LOCAL_MUTATION_EVENT, onExtrasMutation);
      if (pushTimerRef.current) {
        clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
    };
  }, [activeProfileId, isCloudReady, pushExtras, user]);

  // 4. Push immédiat vers Supabase à chaque modification locale d'une note personnelle
  useEffect(() => {
    if (!user || !isCloudReady || !activeProfileId) return;

    const onNoteMutation = (event: Event) => {
      const detail = (
        event as CustomEvent<
          { animeId: number; rating: number | null; note: string } | { cleared: true }
        >
      ).detail;
      if (!detail) return;

      if ("cleared" in detail && detail.cleared) {
        void fetch(`/api/notes?profileId=${encodeURIComponent(activeProfileId)}`, {
          method: "DELETE",
          credentials: "include",
          headers: { "X-Requested-With": "XMLHttpRequest" },
        }).catch(() => undefined);
        return;
      }

      if ("animeId" in detail) {
        void fetch("/api/notes", {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: JSON.stringify({
            profileId: activeProfileId,
            animeId: detail.animeId,
            rating: detail.rating,
            note: detail.note,
          }),
        }).catch(() => undefined);
      }
    };

    window.addEventListener(NOTES_LOCAL_MUTATION_EVENT, onNoteMutation);
    return () => window.removeEventListener(NOTES_LOCAL_MUTATION_EVENT, onNoteMutation);
  }, [activeProfileId, isCloudReady, user]);

  return null;
}
