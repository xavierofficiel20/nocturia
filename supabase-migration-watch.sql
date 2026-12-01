-- Nocturia - migration idempotente des tables watch_history et watch_list
-- Ne détruit pas public.user_settings.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.watch_history
  ADD COLUMN IF NOT EXISTS id UUID,
  ADD COLUMN IF NOT EXISTS profile_id UUID,
  ADD COLUMN IF NOT EXISTS anime_id INTEGER,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS season INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS episode INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS total_episodes INTEGER DEFAULT 12,
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'VOSTFR',
  ADD COLUMN IF NOT EXISTS progress_seconds INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.watch_list
  ADD COLUMN IF NOT EXISTS id UUID,
  ADD COLUMN IF NOT EXISTS profile_id UUID,
  ADD COLUMN IF NOT EXISTS anime_id INTEGER,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'plan_to_watch',
  ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS episode INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS total_episodes INTEGER DEFAULT 12,
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'VOSTFR',
  ADD COLUMN IF NOT EXISTS added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.watch_history
SET id = gen_random_uuid()
WHERE id IS NULL;

UPDATE public.watch_list
SET id = gen_random_uuid()
WHERE id IS NULL;

DELETE FROM public.watch_history a
USING public.watch_history b
WHERE a.profile_id IS NOT NULL
  AND b.profile_id IS NOT NULL
  AND a.profile_id = b.profile_id
  AND a.anime_id = b.anime_id
  AND (
    COALESCE(a.updated_at, a.created_at, '-infinity'::timestamptz)
    < COALESCE(b.updated_at, b.created_at, '-infinity'::timestamptz)
    OR (
      COALESCE(a.updated_at, a.created_at, '-infinity'::timestamptz)
      = COALESCE(b.updated_at, b.created_at, '-infinity'::timestamptz)
      AND a.ctid < b.ctid
    )
  );

DELETE FROM public.watch_list a
USING public.watch_list b
WHERE a.profile_id IS NOT NULL
  AND b.profile_id IS NOT NULL
  AND a.profile_id = b.profile_id
  AND a.anime_id = b.anime_id
  AND (
    COALESCE(a.updated_at, a.created_at, a.added_at, '-infinity'::timestamptz)
    < COALESCE(b.updated_at, b.created_at, b.added_at, '-infinity'::timestamptz)
    OR (
      COALESCE(a.updated_at, a.created_at, a.added_at, '-infinity'::timestamptz)
      = COALESCE(b.updated_at, b.created_at, b.added_at, '-infinity'::timestamptz)
      AND a.ctid < b.ctid
    )
  );

DO $$
DECLARE constraint_record record;
BEGIN
  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.watch_history'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%language%'
  LOOP
    EXECUTE format('ALTER TABLE public.watch_history DROP CONSTRAINT %I', constraint_record.conname);
  END LOOP;

  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.watch_list'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%language%'
  LOOP
    EXECUTE format('ALTER TABLE public.watch_list DROP CONSTRAINT %I', constraint_record.conname);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_watch_history_profile_anime
  ON public.watch_history (profile_id, anime_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_watch_list_profile_anime
  ON public.watch_list (profile_id, anime_id);

NOTIFY pgrst, 'reload schema';
