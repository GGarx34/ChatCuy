-- 047_platform_admin_suite.sql
-- Menambahkan fondasi database untuk 7 fitur Platform Admin Suite:
-- 1. Monitoring & kontrol AI/token per bisnis (ai_daily_limit_override, ai_paused, platform_settings)
-- 2. Override langganan manual (izin UPDATE pada business_subscriptions untuk platform admin)
-- 3. Service health & restart WhatsApp
-- 4. Pengumuman global / banner maintenance (platform_announcements)
-- 5. Audit log aksi platform (platform_audit_logs)
-- 6. Mode bantuan pelanggan read-only (audit + baca lintas tenant via platformQuery)
-- 7. Kupon promo & catatan penagihan manual (platform_coupons)
-- Idempoten.

BEGIN;

-- 1. Kolom kontrol AI per bisnis
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS ai_daily_limit_override integer,
  ADD COLUMN IF NOT EXISTS ai_paused boolean NOT NULL DEFAULT false;

-- 2. Tabel pengaturan global platform (model AI, soft cap harian, batas token terendah)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (key, value)
VALUES (
  'ai_global_config',
  '{"model":"gemini/gemini-3.5-flash-lite","starter_daily_cap":80,"growth_daily_cap":300,"lowest_output_tokens":65}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- 3. Tabel pengumuman global / banner maintenance
CREATE TABLE IF NOT EXISTS public.platform_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  tone text NOT NULL DEFAULT 'info' CHECK (tone IN ('info', 'warning', 'danger', 'live')),
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamp with time zone NOT NULL DEFAULT now(),
  ends_at timestamp with time zone,
  created_by text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_announcements_active
  ON public.platform_announcements (is_active, starts_at, ends_at);

-- 4. Tabel audit log aksi platform
CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id text NOT NULL,
  actor_email text,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_logs_created
  ON public.platform_audit_logs (created_at DESC);

-- 5. Tabel kupon & promo platform
CREATE TABLE IF NOT EXISTS public.platform_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percent', 'fixed_idr')),
  discount_value integer NOT NULL CHECK (discount_value > 0),
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at timestamp with time zone,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 6. Grants & RLS policy untuk chatcuy_api_login (platform admin & baca pengumuman)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings TO chatcuy_api_login;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_announcements TO chatcuy_api_login;
GRANT SELECT, INSERT ON public.platform_audit_logs TO chatcuy_api_login;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_coupons TO chatcuy_api_login;

-- Pastikan platform admin boleh update business_subscriptions untuk fitur #2 (override langganan)
GRANT UPDATE ON public.business_subscriptions TO chatcuy_api_login;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'business_subscriptions'
      AND policyname = 'platform_update_business_subscriptions'
  ) THEN
    CREATE POLICY platform_update_business_subscriptions
      ON public.business_subscriptions
      FOR UPDATE
      TO chatcuy_api_login
      USING (is_platform_admin() = true)
      WITH CHECK (is_platform_admin() = true);
  END IF;
END $$;

COMMIT;
