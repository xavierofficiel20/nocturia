-- =============================================================================
-- Nocturia — Schéma Supabase (Base de données uniquement, PAS d'auth Supabase)
-- Exécuter dans l'éditeur SQL de Supabase
-- =============================================================================

-- Activer l'extension uuid-ossp si pas déjà fait
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- Table users — Utilisateurs Discord (remplace auth.users de Supabase)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  discord_id TEXT UNIQUE NOT NULL,           -- ID Discord (string, ex: "123456789012345678")
  username TEXT NOT NULL,                    -- Nom d'utilisateur Discord (ex: "user#1234" ou nouveau format)
  global_name TEXT,                          -- Nom global Discord (peut être null)
  avatar_url TEXT,                           -- URL complète de l'avatar CDN Discord
  email TEXT,                                -- Email Discord (si scope email accordé)
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index pour recherche rapide par discord_id
CREATE INDEX IF NOT EXISTS idx_users_discord_id ON public.users(discord_id);

-- RLS: les utilisateurs ne voient que leur propre ligne
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON public.users
  FOR SELECT USING (auth.uid()::text = discord_id); -- Note: auth.uid() ne fonctionnera pas sans Supabase Auth
  -- Alternative: utiliser une policy basée sur un header personnalisé ou service_role uniquement

-- Comme on n'utilise PAS Supabase Auth, on utilise service_role côté serveur
-- Les policies RLS ne seront pas évaluées pour service_role (bypass)
-- Si vous voulez utiliser l'auth Supabase plus tard, ajustez les policies.

-- =============================================================================
-- Table profiles — Profils Nocturia (multi-profils par utilisateur)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Nouveau profil',
  bio TEXT DEFAULT '',
  is_primary BOOLEAN DEFAULT FALSE,
  avatar_source TEXT CHECK (avatar_source IN ('discord', 'anilist', 'initial')) DEFAULT 'initial',
  avatar_url TEXT,
  avatar_character_name TEXT,
  banner_source TEXT CHECK (banner_source IN ('discord', 'anilist', 'gradient')) DEFAULT 'gradient',
  banner_url TEXT,
  banner_anime_title TEXT,
  accent_gradient TEXT DEFAULT 'bg-gradient-to-br from-primary via-chart-4 to-chart-5',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Policy: l'utilisateur ne voit que ses profils (via service_role bypass)
-- Pour un vrai RLS avec Supabase Auth, utiliser: auth.uid()::text = user_id

-- =============================================================================
-- Table watch_list — Liste de lecture par profil
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.watch_list (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  cover_image TEXT,
  status TEXT CHECK (status IN ('En cours', 'À voir', 'Terminés', 'Favoris')) DEFAULT 'À voir',
  episode INTEGER DEFAULT 1,
  total_episodes INTEGER DEFAULT 12,
  language TEXT CHECK (language IN ('VOSTFR', 'VF')) DEFAULT 'VOSTFR',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (profile_id, anime_id)
);

CREATE INDEX IF NOT EXISTS idx_watch_list_profile_id ON public.watch_list(profile_id);

ALTER TABLE public.watch_list ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- Table watch_history — Historique de visionnage par profil
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.watch_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  cover_image TEXT,
  season INTEGER DEFAULT 1,
  episode INTEGER DEFAULT 1,
  total_episodes INTEGER DEFAULT 12,
  language TEXT CHECK (language IN ('VOSTFR', 'VF')) DEFAULT 'VOSTFR',
  progress_seconds INTEGER DEFAULT 0,           -- Progression en secondes dans l'épisode
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (profile_id, anime_id)                 -- Une entrée par anime par profil
);

CREATE INDEX IF NOT EXISTS idx_watch_history_profile_id ON public.watch_history(profile_id);

ALTER TABLE public.watch_history ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- Table user_settings — Paramètres utilisateur (optionnel)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id TEXT PRIMARY KEY REFERENCES public.users(discord_id) ON DELETE CASCADE,
  default_language TEXT CHECK (default_language IN ('VOSTFR', 'VF')) DEFAULT 'VOSTFR',
  muted_by_default BOOLEAN DEFAULT FALSE,
  background_trailers BOOLEAN DEFAULT TRUE,
  theme TEXT DEFAULT 'violet',
  active_profile_id UUID,
  preferences JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- Fonction helper pour updated_at automatique
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers pour updated_at
DROP TRIGGER IF EXISTS trigger_users_updated_at ON public.users;
CREATE TRIGGER trigger_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_profiles_updated_at ON public.profiles;
CREATE TRIGGER trigger_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trigger_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =============================================================================
-- Notes importantes
-- =============================================================================
-- 1. Ce schéma n'utilise PAS Supabase Auth (pas de auth.users, pas de auth.uid())
-- 2. L'authentification se fait via Discord OAuth2 + cookie de session signé (HMAC-SHA256)
-- 3. Côté serveur, on utilise SUPABASE_SERVICE_ROLE_KEY (bypass RLS)
-- 3. La colonne users.discord_id est la clé primaire logique pour lier les données
-- 4. Les policies RLS ci-dessus sont indicatives ; avec service_role elles sont ignorées
-- 5. Si vous activez Supabase Auth plus tard, migrez vers auth.uid() et ajustez les FK