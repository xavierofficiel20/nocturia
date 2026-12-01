-- =============================================================================
-- Nocturia - Schéma PostgreSQL / Supabase complet
-- Base utilisée par les routes API serveur avec SUPABASE_SERVICE_ROLE_KEY.
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.users (
  discord_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  avatar TEXT,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  last_login_at TIMESTAMPTZ DEFAULT NOW(),
  is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ban_reason TEXT,
  banned_at TIMESTAMPTZ,
  banned_by TEXT,
  force_logout_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar TEXT,
  avatar_source TEXT,
  avatar_url TEXT,
  avatar_character_name TEXT,
  banner_source TEXT,
  banner_url TEXT,
  banner_anime_title TEXT,
  accent_gradient TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_one_primary_per_user
  ON public.profiles (user_id)
  WHERE is_primary = TRUE;

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id TEXT PRIMARY KEY REFERENCES public.users(discord_id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'violet',
  preferred_language TEXT NOT NULL DEFAULT 'VOSTFR',
  autoplay BOOLEAN NOT NULL DEFAULT TRUE,
  active_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.watch_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  title TEXT,
  cover_image TEXT,
  season INTEGER NOT NULL DEFAULT 1,
  episode INTEGER NOT NULL DEFAULT 1,
  total_episodes INTEGER DEFAULT 12,
  language TEXT NOT NULL DEFAULT 'VOSTFR',
  progress_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_watch_history_profile_anime UNIQUE (profile_id, anime_id)
);

CREATE TABLE IF NOT EXISTS public.watch_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  title TEXT,
  cover_image TEXT,
  status TEXT NOT NULL DEFAULT 'plan_to_watch',
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  episode INTEGER NOT NULL DEFAULT 1,
  total_episodes INTEGER DEFAULT 12,
  language TEXT NOT NULL DEFAULT 'VOSTFR',
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_watch_list_profile_anime UNIQUE (profile_id, anime_id)
);

CREATE TABLE IF NOT EXISTS public.site_status (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  reason_type TEXT NOT NULL DEFAULT 'maintenance',
  reason_title TEXT NOT NULL DEFAULT 'Site en maintenance',
  reason_message TEXT NOT NULL DEFAULT 'Nocturia est temporairement indisponible. Revenez bientôt !',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);
