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

CREATE TABLE IF NOT EXISTS public.user_extras (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  yearly_goal_episodes INTEGER NOT NULL DEFAULT 100,
  streak_days INTEGER NOT NULL DEFAULT 0,
  best_streak_days INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  compare_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  bingo_checked INTEGER[] NOT NULL DEFAULT '{}'::integer[],
  hidden_anime_ids INTEGER[] NOT NULL DEFAULT '{}'::integer[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_extras_user_profile UNIQUE (user_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.recently_viewed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  cover_image TEXT,
  score INTEGER,
  year INTEGER,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_recently_viewed_profile_anime UNIQUE (profile_id, anime_id)
);

CREATE TABLE IF NOT EXISTS public.anime_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_anime_tags_profile_anime UNIQUE (profile_id, anime_id)
);

CREATE TABLE IF NOT EXISTS public.episode_moments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  episode INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.custom_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.custom_collection_items (
  collection_id UUID NOT NULL REFERENCES public.custom_collections(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (collection_id, anime_id)
);

CREATE TABLE IF NOT EXISTS public.arcade_stats (
  user_id TEXT PRIMARY KEY REFERENCES public.users(discord_id) ON DELETE CASCADE,
  total_xp INTEGER NOT NULL DEFAULT 0,
  games_played INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  best_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.arcade_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  game_label TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.anime_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anime_id INTEGER NOT NULL,
  rating NUMERIC,
  note TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_anime_notes_profile_anime UNIQUE (profile_id, anime_id)
);

CREATE TABLE IF NOT EXISTS public.community_poll_votes (
  poll_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (poll_id, user_id)
);

CREATE OR REPLACE VIEW public.community_poll_totals AS
SELECT
  poll_id,
  option_id,
  COUNT(*)::integer AS votes_count
FROM public.community_poll_votes
GROUP BY poll_id, option_id;

CREATE TABLE IF NOT EXISTS public.admin_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config_values JSONB NOT NULL DEFAULT '{}'::jsonb,
  preset TEXT NOT NULL DEFAULT 'production',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'staff',
  action TEXT NOT NULL,
  target TEXT,
  details TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.service_health_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_key TEXT NOT NULL,
  service_name TEXT NOT NULL,
  category TEXT NOT NULL,
  ok BOOLEAN NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info',
  event_type TEXT NOT NULL,
  user_id TEXT,
  username TEXT,
  path TEXT,
  method TEXT,
  status_code INTEGER,
  details TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
