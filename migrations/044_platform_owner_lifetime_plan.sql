-- 044_platform_owner_lifetime_plan.sql
-- Menambahkan paket khusus Lifetime untuk superadmin pemilik platform (garxengineer@gmail.com)
-- Idempoten.

BEGIN;

-- 1. Izinkan billing_interval = 'lifetime'
ALTER TABLE public.subscription_plans
  DROP CONSTRAINT IF EXISTS subscription_plans_billing_interval_check;

ALTER TABLE public.subscription_plans
  ADD CONSTRAINT subscription_plans_billing_interval_check
  CHECK (billing_interval = ANY (ARRAY['month'::text, 'year'::text, 'lifetime'::text]));

-- 2. Tambah paket platform_lifetime (is_active = false agar tidak muncul di pilihan publik)
INSERT INTO public.subscription_plans (
  code,
  name,
  billing_interval,
  price_idr,
  product_limit,
  staff_limit,
  whatsapp_account_limit,
  is_active,
  ai_max_tokens,
  ai_custom_prompt_allowed
)
VALUES (
  'platform_lifetime',
  'Lifetime (Owner Platform)',
  'lifetime',
  0,
  999999,
  999999,
  999999,
  false,
  1024,
  true
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  billing_interval = EXCLUDED.billing_interval,
  price_idr = EXCLUDED.price_idr,
  product_limit = EXCLUDED.product_limit,
  staff_limit = EXCLUDED.staff_limit,
  whatsapp_account_limit = EXCLUDED.whatsapp_account_limit,
  ai_max_tokens = EXCLUDED.ai_max_tokens,
  ai_custom_prompt_allowed = EXCLUDED.ai_custom_prompt_allowed,
  updated_at = now();

-- 3. Pastikan garxengineer@gmail.com adalah superadmin platform aktif
UPDATE public.app_users
SET is_platform_admin = true,
    status = 'active',
    updated_at = now()
WHERE lower(email) = 'garxengineer@gmail.com';

-- 4. Set semua bisnis milik garxengineer@gmail.com ke paket platform_lifetime aktif
UPDATE public.business_subscriptions bs
SET plan_code = 'platform_lifetime',
    status = 'active',
    trial_ends_at = NULL,
    current_period_starts_at = COALESCE(bs.current_period_starts_at, now()),
    current_period_ends_at = '2099-12-31 23:59:59+07'::timestamptz,
    grace_ends_at = NULL,
    suspended_at = NULL,
    scheduled_deletion_at = NULL,
    purge_after = NULL,
    updated_at = now()
FROM public.business_users bu
JOIN public.app_users u ON u.id = bu.user_id
WHERE bs.business_id = bu.business_id
  AND lower(u.email) = 'garxengineer@gmail.com';

COMMIT;
