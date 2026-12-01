-- =============================================================================
-- Nocturia - Migration Panel Admin & RBAC (idempotente)
-- =============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT,
  ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS banned_by TEXT,
  ADD COLUMN IF NOT EXISTS force_logout_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_users_role'
      AND conrelid = 'public.users'::regclass
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT chk_users_role CHECK (role IN ('user', 'staff', 'founder'));
  END IF;
END $$;

UPDATE public.users
SET role = 'founder'
WHERE discord_id = '1409981197043372164';

CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS idx_users_is_banned ON public.users (is_banned);
CREATE INDEX IF NOT EXISTS idx_users_last_login ON public.users (last_login_at DESC);

CREATE TABLE IF NOT EXISTS public.site_status (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  reason_type TEXT NOT NULL DEFAULT 'maintenance',
  reason_title TEXT NOT NULL DEFAULT 'Site en maintenance',
  reason_message TEXT NOT NULL DEFAULT 'Nocturia est temporairement indisponible. Revenez bientôt !',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

INSERT INTO public.site_status (id, is_locked, reason_type, reason_title, reason_message)
VALUES (1, FALSE, 'maintenance', 'Site en maintenance', 'Nocturia est temporairement indisponible. Revenez bientôt !')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.site_status ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
