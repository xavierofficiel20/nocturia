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

CREATE TABLE IF NOT EXISTS public.admin_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config_values JSONB NOT NULL DEFAULT '{}'::jsonb,
  preset TEXT NOT NULL DEFAULT 'production',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

INSERT INTO public.admin_config (id, config_values, preset)
VALUES (1, '{}'::jsonb, 'production')
ON CONFLICT (id) DO NOTHING;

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

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_severity
  ON public.admin_audit_logs (severity);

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

CREATE INDEX IF NOT EXISTS idx_service_health_logs_key_checked
  ON public.service_health_logs (service_key, checked_at DESC);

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

CREATE INDEX IF NOT EXISTS idx_site_activity_logs_created_at
  ON public.site_activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_activity_logs_category
  ON public.site_activity_logs (category);
CREATE INDEX IF NOT EXISTS idx_site_activity_logs_level
  ON public.site_activity_logs (level);
CREATE INDEX IF NOT EXISTS idx_site_activity_logs_user_id
  ON public.site_activity_logs (user_id);

ALTER TABLE public.admin_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_health_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_activity_logs ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
