/* ============================================================================
  Authentification Discord via nos routes API (PAS Supabase Auth)
  - /api/auth/discord : initie OAuth2
  - /api/auth/me : vérifie cookie de session
  - /api/auth/logout : déconnexion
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

interface UserProfile {
  id: string; // discord_id
  email: string | null;
  discordAvatarUrl: string | null;
  discordUsername: string | null;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithDiscord: () => void;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch (err) {
      console.error("[Auth] Erreur fetch /api/auth/me:", err);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Chargement initial
  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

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
    navigate({ to: "/" });
  }, [navigate]);

  const refreshUser = useCallback(async () => {
    await fetchUser();
    // Déclencher le chargement depuis le cloud pour les profils
    // Note: on utilise un event personnalisé pour notifier le ProfileProvider
    // On utilise setTimeout pour laisser le temps au state de se mettre à jour
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent("nocturia:auth-changed", { detail: { authenticated: true } }));
    }, 0);
  }, [fetchUser]);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      signInWithDiscord,
      signOut,
      refreshUser,
    }),
    [user, loading, signInWithDiscord, signOut, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans un AuthProvider");
  return ctx;
}
