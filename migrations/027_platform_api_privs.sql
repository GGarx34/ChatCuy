BEGIN;

-- =====================================================
-- Izin chatcuy_api_login untuk API platform (super admin).
-- Rute platform menggunakan pool langsung (tanpa konteks tenant),
-- jadi peran ini butuh SELECT pada tabel inti.
-- =====================================================

GRANT SELECT ON public.app_users TO chatcuy_api_login;
GRANT SELECT ON public.businesses TO chatcuy_api_login;
GRANT SELECT ON public.business_users TO chatcuy_api_login;
GRANT SELECT ON public.business_subscriptions TO chatcuy_api_login;
GRANT SELECT ON public.subscription_plans TO chatcuy_api_login;
GRANT SELECT ON public.products TO chatcuy_api_login;
GRANT SELECT ON public.orders TO chatcuy_api_login;

-- UPDATE hanya diperlukan untuk mengubah status bisnis dan user
GRANT UPDATE (status, updated_at) ON public.businesses TO chatcuy_api_login;
GRANT UPDATE (status, updated_at) ON public.app_users TO chatcuy_api_login;

COMMIT;
