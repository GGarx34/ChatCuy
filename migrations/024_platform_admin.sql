BEGIN;

-- =====================================================
-- Platform admin (super admin) untuk mengelola semua bisnis
-- dan owner yang terdaftar di ChatCuy.
-- =====================================================

ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_app_users_platform_admin
ON public.app_users (is_platform_admin);

-- Jadikan pemilik platform sebagai platform admin.
UPDATE public.app_users
SET is_platform_admin = TRUE
WHERE lower(email) = lower('garxjavanesehood@gmail.com');

COMMIT;
