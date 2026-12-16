/* ============================================================================
  Authentification Discord via nos routes API (PAS Supabase Auth)
  - /api/auth/discord : initie OAuth2
  - /api/auth/me : vérifie cookie de session
  - /api/auth/logout : déconnexion
  - /api/security/shield : vérification IP / VPN / empreinte matérielle
  Le cookie de session est HttpOnly, géré côté serveur.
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
import { useNavigate } from "@tanstack/react-router";
import { buildDiscordAvatarUrl } from "./discord-avatar";
import { getDeviceFingerprint } from "./device-fingerprint";
import { clearLocalContentSuspension } from "./content-suspension";

export interface ShieldBanState {
  reason: string;
  startedAt: string | null;
  expiresAt: string | null;
  durationLabel: string | null;
  evasionDetected: boolean;
}

interface UserProfile {
  id: string; // discord_id
  discordAvatarUrl: string | null;
  discordUsername: string | null;
  discordId?: string | undefined;
  username?: string;
  globalName?: string | null;
  avatar?: string | null;
  role?: "founder" | "staff" | "user";
  canAccessAdmin?: boolean;
  isBanned?: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  permissions?:
    | {
        canLockSite: boolean;
        canManageRoles: boolean;
        canViewSensitiveInfo: boolean;
        canBanUsers: boolean;
        canKickUsers: boolean;
        canViewAccountInfo: boolean;
      }
    | undefined;
}

interface AuthContextValue {
  user: UserProfile | null;
  shieldBan: ShieldBanState | null;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithDiscord: () => void;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [shieldBan, setShieldBan] = useState<ShieldBanState | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const checkShield = useCallback(async (): Promise<boolean> => {
    try {
      const fingerprint = await getDeviceFingerprint();
      const res = await fetch("/api/security/shield", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          ...(fingerprint ? { "X-Nocturia-FP": fingerprint } : {}),
        },
        body: JSON.stringify({ fingerprint: fingerprint ?? undefined }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          banned?: boolean;
          reason?: string;
          startedAt?: string | null;
          expiresAt?: string | null;
          durationLabel?: string | null;
          evasionDetected?: boolean;
        };
        if (data.banned) {
          setShieldBan({
            reason: data.reason || "Accès temporairement suspendu.",
            startedAt: typeof data.startedAt === "string" ? data.startedAt : null,
            expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
            durationLabel: typeof data.durationLabel === "string" ? data.durationLabel : null,
            evasionDetected: Boolean(data.evasionDetected),
          });
          return true;
        }
        // Serveur confirme qu'aucune suspension active n'existe : lever le cache local si synchronisé
        clearLocalContentSuspension({ onlyIfSynced: true });
      }
      setShieldBan(null);
      return false;
    } catch {
      // Ne jamais casser l'application sur erreur réseau transitoire
      return false;
    }
  }, []);

  const fetchUser = useCallback(
    async (options?: { includeShield?: boolean }) => {
      try {
        const mePromise = fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
        const shieldPromise = options?.includeShield ? checkShield() : Promise.resolve(false);
        const [meRes, shieldBanned] = await Promise.all([mePromise, shieldPromise]);
        if (meRes.ok) {
          const data = await meRes.json();
          if (data.user) {
            const raw = data.user as {
              discordId?: string;
              id?: string;
              avatar?: string | null;
              username?: string;
              role?: "founder" | "staff" | "user";
              canAccessAdmin?: boolean;
              isBanned?: boolean;
              banReason?: string | null;
              bannedAt?: string | null;
              permissions?: UserProfile["permissions"];
            };
            const userBanned = Boolean(raw.isBanned);
            if (!userBanned && !shieldBanned) {
              clearLocalContentSuspension();
            }
            setUser({
              id: String(raw.discordId ?? raw.id ?? ""),
              discordAvatarUrl: buildDiscordAvatarUrl(
                raw.discordId ?? raw.id,
                typeof raw.avatar === "string" ? raw.avatar : null,
                256,
              ),
              discordUsername: typeof raw.username === "string" ? raw.username : null,
              discordId: raw.discordId ?? raw.id,
              role: raw.role === "founder" || raw.role === "staff" ? raw.role : "user",
              canAccessAdmin: Boolean(raw.canAccessAdmin),
              isBanned: userBanned,
              banReason: typeof raw.banReason === "string" ? raw.banReason : null,
              bannedAt: typeof raw.bannedAt === "string" ? raw.bannedAt : null,
              permissions: raw.permissions,
            });
          } else {
            setUser(null);
          }
        } else {
          setUser(null);
        }
      } catch (err) {
        console.error("[Auth] Erreur fetch /api/auth/me:", err);
        setUser(null);
      } finally {
        setLoading(false);
      }
    },
    [checkShield],
  );

  // Chargement initial rapide (/api/auth/me immédiat, empreinte shield différée en idle)
  useEffect(() => {
    void fetchUser({ includeShield: false });

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: number | null = null;
    const runShield = () => {
      void checkShield();
    };
    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(runShield, { timeout: 1500 });
    } else {
      timerId = window.setTimeout(runShield, 450);
    }

    const onSuspended = () => {
      void fetchUser({ includeShield: true });
    };
    window.addEventListener("nocturia:content-suspension-applied", onSuspended);
    return () => {
      if (idleId !== null) win.cancelIdleCallback?.(idleId);
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener("nocturia:content-suspension-applied", onSuspended);
    };
  }, [fetchUser, checkShield]);

  // Si l'écran de suspension est affiché, re-vérifier automatiquement au retour sur l'onglet ou périodiquement
  useEffect(() => {
    if (!shieldBan && !user?.isBanned) return;
    const recheck = () => {
      void fetchUser({ includeShield: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") recheck();
    };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = setInterval(recheck, 15_000);
    return () => {
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(timer);
    };
  }, [shieldBan, user?.isBanned, fetchUser]);

  const signInWithDiscord = useCallback(() => {
    // Redirection vers notre endpoint qui gère le state CSRF et redirige vers Discord
    window.location.href = "/api/auth/discord";
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("[Auth] Erreur logout:", err);
    }
    setUser(null);
    await checkShield();
    navigate({ to: "/" });
  }, [checkShield, navigate]);

  const refreshUser = useCallback(async () => {
    await fetchUser({ includeShield: true });
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("nocturia:auth-changed", { detail: { authenticated: true } }),
      );
    }, 0);
  }, [fetchUser]);

  const value = useMemo(
    () => ({
      user,
      shieldBan,
      loading,
      isAuthenticated: Boolean(user),
      signInWithDiscord,
      signOut,
      refreshUser,
    }),
    [user, shieldBan, loading, signInWithDiscord, signOut, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans un AuthProvider");
  return ctx;
}
