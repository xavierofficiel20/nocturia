-- =============================================================================
-- Nocturia Pro Upgrade — Migration SQL Supabase (Idempotente)
-- À exécuter dans Supabase -> SQL Editor -> New Query -> Run
--
-- Nouvelles fonctionnalités couvertes :
--   1. Avis communautaires publics & votes "Utile" (anime_reviews, anime_review_votes)
--   2. Salles Watch Party & chat en direct (watch_parties, watch_party_messages)
--   3. Centre de notifications persistant (user_notifications)
--   4. Synchronisation compte AniList OAuth / Username (anilist_connections)
--   5. Top 4 animés épinglés sur le profil (profiles.pinned_anime_ids)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Top 4 animés épinglés sur les profils (façon Letterboxd)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pinned_anime_ids INTEGER[] NOT NULL DEFAULT '{}'::integer[];

COMMENT ON COLUMN public.profiles.pinned_anime_ids IS
  'Jusqu''à 4 IDs AniList épinglés par l''utilisateur en vitrine sur son profil.';

-- -----------------------------------------------------------------------------
-- 2. Avis communautaires publics & discussions par animé (avec balise spoiler)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.anime_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anime_id INTEGER NOT NULL CHECK (anime_id > 0),
  anime_title TEXT NOT NULL,
  anime_cover TEXT,
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 10),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL CHECK (char_length(body) >= 10 AND char_length(body) <= 2000),
  has_spoilers BOOLEAN NOT NULL DEFAULT FALSE,
  episode_number INTEGER CHECK (episode_number IS NULL OR episode_number > 0),
  helpful_count INTEGER NOT NULL DEFAULT 0 CHECK (helpful_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_anime_reviews_user_anime_ep UNIQUE (user_id, anime_id, episode_number)
);

-- Index unique partiel pour un avis global par utilisateur et par animé (quand episode_number IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS uq_anime_reviews_global_per_user
  ON public.anime_reviews (user_id, anime_id)
  WHERE episode_number IS NULL;

CREATE INDEX IF NOT EXISTS idx_anime_reviews_anime_created
  ON public.anime_reviews (anime_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_anime_reviews_recent
  ON public.anime_reviews (created_at DESC);

CREATE TABLE IF NOT EXISTS public.anime_review_votes (
  review_id UUID NOT NULL REFERENCES public.anime_reviews(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (review_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_anime_review_votes_user
  ON public.anime_review_votes (user_id);

-- -----------------------------------------------------------------------------
-- 3. Salles Watch Party synchronisées & chat temps réel
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.watch_parties (
  room_code TEXT PRIMARY KEY CHECK (room_code ~ '^[A-Z0-9]{6,10}$'),
  host_user_id TEXT REFERENCES public.users(discord_id) ON DELETE SET NULL,
  host_name TEXT NOT NULL,
  anime_id INTEGER NOT NULL CHECK (anime_id > 0),
  anime_title TEXT NOT NULL,
  cover_image TEXT,
  season INTEGER NOT NULL DEFAULT 1 CHECK (season >= 1),
  episode INTEGER NOT NULL DEFAULT 1 CHECK (episode >= 1),
  total_episodes INTEGER NOT NULL DEFAULT 12 CHECK (total_episodes >= 1),
  language TEXT NOT NULL DEFAULT 'VOSTFR' CHECK (language IN ('VOSTFR', 'VF', 'VO')),
  is_playing BOOLEAN NOT NULL DEFAULT FALSE,
  playback_seconds DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (playback_seconds >= 0),
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

CREATE INDEX IF NOT EXISTS idx_watch_parties_expires
  ON public.watch_parties (expires_at DESC);

CREATE TABLE IF NOT EXISTS public.watch_party_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL REFERENCES public.watch_parties(room_code) ON DELETE CASCADE,
  user_id TEXT REFERENCES public.users(discord_id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  sender_avatar TEXT,
  content TEXT NOT NULL CHECK (char_length(content) >= 1 AND char_length(content) <= 400),
  message_type TEXT NOT NULL DEFAULT 'chat' CHECK (message_type IN ('chat', 'system')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_party_messages_room_created
  ON public.watch_party_messages (room_code, created_at ASC);

-- -----------------------------------------------------------------------------
-- 4. Centre de notifications utilisateur
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(discord_id) ON DELETE CASCADE,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'episode'
    CHECK (kind IN ('episode', 'review', 'watch_party', 'system', 'quest')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link_path TEXT,
  anime_id INTEGER,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread
  ON public.user_notifications (user_id, is_read, created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. Synchronisation compte AniList (OAuth ou nom d'utilisateur public)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.anilist_connections (
  user_id TEXT PRIMARY KEY REFERENCES public.users(discord_id) ON DELETE CASCADE,
  anilist_user_id INTEGER,
  anilist_username TEXT NOT NULL,
  access_token TEXT,
  token_expires_at TIMESTAMPTZ,
  auto_sync BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  last_imported_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. Sécurité Row Level Security (RLS)
--    Toutes les routes API Nocturia utilisent SUPABASE_SERVICE_ROLE_KEY côté serveur
--    (qui contourne RLS de manière contrôlée après vérification de session Discord).
--    On active RLS pour verrouiller tout accès direct anonyme non autorisé.
-- -----------------------------------------------------------------------------
ALTER TABLE public.anime_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_review_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_party_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anilist_connections ENABLE ROW LEVEL SECURITY;

-- Lecture publique contrôlée uniquement sur les avis publiés
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'anime_reviews' AND policyname = 'Public read anime_reviews'
  ) THEN
    CREATE POLICY "Public read anime_reviews"
      ON public.anime_reviews FOR SELECT
      USING (true);
  END IF;
END $$;

-- Recalcul automatique du compteur helpful_count sur anime_reviews
CREATE OR REPLACE FUNCTION public.refresh_anime_review_helpful_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.anime_reviews
    SET helpful_count = (
      SELECT COUNT(*)::integer FROM public.anime_review_votes WHERE review_id = NEW.review_id
    )
    WHERE id = NEW.review_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.anime_reviews
    SET helpful_count = (
      SELECT COUNT(*)::integer FROM public.anime_review_votes WHERE review_id = OLD.review_id
    )
    WHERE id = OLD.review_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_anime_review_votes_count ON public.anime_review_votes;
CREATE TRIGGER trg_anime_review_votes_count
AFTER INSERT OR DELETE ON public.anime_review_votes
FOR EACH ROW
EXECUTE FUNCTION public.refresh_anime_review_helpful_count();
