BEGIN;

-- =====================================================
-- Kolom yang dibutuhkan daftar anggota.
--
-- list_business_members() jalan sebagai security definer milik
-- chatcuy_billing_owner, jadi peran itu butuh SELECT kolom yang
-- dibaca: business_users.created_at dan app_users.full_name.
-- Migration 019 hanya memberi kolom lain.
-- =====================================================

GRANT SELECT (business_id, user_id, role, created_at)
ON public.business_users TO chatcuy_billing_owner;

GRANT INSERT, UPDATE, DELETE
ON public.business_users TO chatcuy_billing_owner;

GRANT SELECT (id, email, full_name, status)
ON public.app_users TO chatcuy_billing_owner;

COMMIT;
