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
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "./discord-avatar";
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
  discordBannerUrl?: string | null;
  discordBannerColor?: string | null;
  discordUsername: string | null;
  discordId?: string | undefined;
  username?: string;
  globalName?: string | null;
  avatar?: string | null;
  banner?: string | null;
  role?: "founder" | "staff" | "user";
  discordPresenceAuthorized?: boolean;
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

const AUTH_ME_TTL_MS = 15_000;
const SHIELD_TTL_MS = 120_000;

let inFlightMePromise: Promise<{ user?: unknown } | null> | null = null;
let cachedMePayload: { user?: unknown } | null = null;
let lastMeFetchAt = 0;

let inFlightShieldPromise: Promise<ShieldBanState | null> | null = null;
let cachedShieldResult: { value: ShieldBanState | null; fetchedAt: number } | null = null;

async function fetchAuthMeShared(force = false): Promise<{ user?: unknown } | null> {
  const now = Date.now();
  if (!force && cachedMePayload !== null && now - lastMeFetchAt < AUTH_ME_TTL_MS) {
    return cachedMePayload;
  }
  if (!force && inFlightMePromise) {
    return inFlightMePromise;
  }
  const run = (async () => {
    try {
      const meRes = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
      lastMeFetchAt = Date.now();
      if (meRes.status === 429) {
        return cachedMePayload;
      }
      if (!meRes.ok) {
        cachedMePayload = null;
        return null;
      }
      const data = (await meRes.json()) as { user?: unknown };
      cachedMePayload = data;
      return data;
    } catch (err) {
      console.error("[Auth] Erreur fetch /api/auth/me:", err);
      return cachedMePayload;
    } finally {
      inFlightMePromise = null;
    }
  })();
  inFlightMePromise = run;
  return run;
}

async function fetchShieldShared(force = false): Promise<ShieldBanState | null> {
  const now = Date.now();
  if (!force && cachedShieldResult && now - cachedShieldResult.fetchedAt < SHIELD_TTL_MS) {
    return cachedShieldResult.value;
  }
  if (!force && inFlightShieldPromise) {
    return inFlightShieldPromise;
  }
  const run = (async () => {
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
      if (res.status === 429) {
        return cachedShieldResult?.value ?? null;
      }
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
          const banState: ShieldBanState = {
            reason: data.reason || "Accès temporairement suspendu.",
            startedAt: typeof data.startedAt === "string" ? data.startedAt : null,
            expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
            durationLabel: typeof data.durationLabel === "string" ? data.durationLabel : null,
            evasionDetected: Boolean(data.evasionDetected),
          };
          cachedShieldResult = { value: banState, fetchedAt: Date.now() };
          return banState;
        }
        clearLocalContentSuspension({ onlyIfSynced: true });
      }
      cachedShieldResult = { value: null, fetchedAt: Date.now() };
      return null;
    } catch {
      return cachedShieldResult?.value ?? null;
    } finally {
      inFlightShieldPromise = null;
    }
  })();
  inFlightShieldPromise = run;
  return run;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [shieldBan, setShieldBan] = useState<ShieldBanState | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const checkShield = useCallback(async (force = false): Promise<boolean> => {
    const banState = await fetchShieldShared(force);
    setShieldBan(banState);
    return Boolean(banState);
  }, []);

  const fetchUser = useCallback(
    async (options?: { includeShield?: boolean; force?: boolean }) => {
      try {
        const mePromise = fetchAuthMeShared(Boolean(options?.force));
        const shieldPromise = options?.includeShield
          ? checkShield(Boolean(options?.force))
          : Promise.resolve(false);
        const [data, shieldBanned] = await Promise.all([mePromise, shieldPromise]);
        if (data?.user) {
          const raw = data.user as {
            discordId?: string;
            id?: string;
            avatar?: string | null;
            banner?: string | null;
            bannerColor?: string | null;
            username?: string;
            role?: "founder" | "staff" | "user";
            discordPresenceAuthorized?: boolean;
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
          const resolvedDiscordId = String(raw.discordId ?? raw.id ?? "");
          const resolvedAvatar = typeof raw.avatar === "string" ? raw.avatar : null;
          const resolvedBanner = typeof raw.banner === "string" ? raw.banner : null;
          setUser({
            id: resolvedDiscordId,
            discordAvatarUrl: buildDiscordAvatarUrl(resolvedDiscordId, resolvedAvatar, 256),
            discordBannerUrl: buildDiscordBannerUrl(resolvedDiscordId, resolvedBanner, 1024),
            discordBannerColor: typeof raw.bannerColor === "string" ? raw.bannerColor : null,
            discordUsername: typeof raw.username === "string" ? raw.username : null,
            discordId: resolvedDiscordId,
            avatar: resolvedAvatar,
            banner: resolvedBanner,
            role: raw.role === "founder" || raw.role === "staff" ? raw.role : "user",
            discordPresenceAuthorized: Boolean(raw.discordPresenceAuthorized),
            canAccessAdmin: Boolean(raw.canAccessAdmin),
            isBanned: userBanned,
            banReason: typeof raw.banReason === "string" ? raw.banReason : null,
            bannedAt: typeof raw.bannedAt === "string" ? raw.bannedAt : null,
            permissions: raw.permissions,
          });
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

  // Chargement initial rapide (/api/auth/me dédupliqué, empreinte shield différée en idle)
  useEffect(() => {
    void fetchUser({ includeShield: false, force: false });

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: number | null = null;
    const runShield = () => {
      void checkShield(false);
    };
    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(runShield, { timeout: 1500 });
    } else {
      timerId = window.setTimeout(runShield, 450);
    }

    const onSuspended = () => {
      void fetchUser({ includeShield: true, force: true });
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
      void fetchUser({ includeShield: true, force: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") recheck();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = setInterval(recheck, 20_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(timer);
    };
  }, [shieldBan, user?.isBanned, fetchUser]);

  const signOut = useCallback(async () => {
    cachedMePayload = null;
    lastMeFetchAt = 0;
    cachedShieldResult = null;
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("[Auth] Erreur logout:", err);
    }
    setUser(null);
    await checkShield(true);
    navigate({ to: "/" });
  }, [checkShield, navigate]);

  const refreshUser = useCallback(async () => {
    cachedMePayload = null;
    lastMeFetchAt = 0;
    await fetchUser({ includeShield: true, force: true });
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("nocturia:auth-changed", { detail: { authenticated: true } }),
      );
    }, 0);
  }, [fetchUser]);

  const signInWithDiscord = useCallback(() => {
    // Redirection vers notre endpoint qui gère le state CSRF et redirige vers Discord
    window.location.href = "/api/auth/discord";
  }, []);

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
