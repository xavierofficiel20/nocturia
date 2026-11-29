/* ============================================================================
  Authentification Discord via Supabase Auth
  Fournit user / session / loading et les helpers signInWithDiscord / signOut.
  Fonctionne même quand Supabase n'est pas configuré (mode localStorage).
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
import { useNavigate } from "@tanstack/react-router";

interface AuthContextValue {
  user: {
    id: string;
    email: string | null;
    discordAvatarUrl: string | null;
    discordUsername: string | null;
  } | null;
  session: any | null;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithDiscord: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

function extractDiscordInfo(user: any) {
  const metadata = user.user_metadata ?? {};
  const avatarUrl =
    metadata.avatar_url ??
    metadata.picture ??
    null;
  const username =
    metadata.custom_claims?.global_name ??
    metadata.full_name ??
    metadata.name ??
    metadata.user_name ??
    null;
  return { avatarUrl, username };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthContextValue["user"]>(null);
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    // Récupérer la session existante
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("[Auth] Erreur getSession:", error);
      }
      setSession(data.session ?? null);
      setUser(data.session?.user ? mapUser(data.session.user) : null);
      setLoading(false);
    });

    // Écouter les changements d'état d'authentification en temps réel
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session ?? null);
        setUser(session?.user ? mapUser(session.user) : null);
        setLoading(false);

        if (event === "SIGNED_OUT") {
          navigate({ to: "/" });
        }
      },
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [navigate]);

  const mapUser = useCallback(
    (u: any) => {
      const { avatarUrl, username } = extractDiscordInfo(u);
      return {
        id: u.id,
        email: u.email ?? null,
        discordAvatarUrl: avatarUrl,
        discordUsername: username,
      };
    },
    [],
  );

  const signInWithDiscord = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      console.warn("[Auth] Supabase non configuré — impossible de se connecter avec Discord.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "discord",
      options: {
        redirectTo: window.location.origin + "/profils",
      },
    });
    if (error) {
      console.error("[Auth] Erreur signInWithDiscord:", error);
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setSession(null);
    setLoading(false);
    navigate({ to: "/" });
  }, [supabase, navigate]);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      isAuthenticated: Boolean(user),
      signInWithDiscord,
      signOut,
    }),
    [user, session, loading, signInWithDiscord, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans un AuthProvider");
  return ctx;
}
