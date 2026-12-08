BEGIN;

-- =====================================================
-- Izin chatcuy_api_login untuk pemantauan trafik & chat platform.
-- Rute /platform/traffic dan /platform/conversations memakai pool langsung
-- (tanpa konteks tenant), jadi butuh SELECT pada tabel percakapan.
-- =====================================================

GRANT SELECT ON public.conversations TO chatcuy_api_login;
GRANT SELECT ON public.messages TO chatcuy_api_login;
GRANT SELECT ON public.customers TO chatcuy_api_login;
GRANT SELECT ON public.whatsapp_accounts TO chatcuy_api_login;

-- Login butuh membaca flag platform admin (sebelumnya grant ad hoc di DB).
GRANT SELECT (is_platform_admin) ON public.app_users TO chatcuy_auth_owner;

COMMIT;
