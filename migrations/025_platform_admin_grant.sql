BEGIN;

-- =====================================================
-- Izin chatcuy_app membaca kolom is_platform_admin
-- (digunakan oleh endpoint /auth/me).
-- =====================================================

GRANT SELECT (is_platform_admin)
ON public.app_users TO chatcuy_app;

COMMIT;
