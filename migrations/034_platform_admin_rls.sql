-- Platform admin (superuser) boleh melihat dan mengubah semua akun & bisnis.
-- Penanda admin dibaca dari GUC yang di-set API setelah verifikasi JWT platform.
CREATE OR REPLACE FUNCTION public.is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(current_setting('app.is_platform_admin', true) = 'true', false);
$$;

DROP POLICY IF EXISTS platform_read_app_users ON public.app_users;
CREATE POLICY platform_read_app_users ON public.app_users
  FOR SELECT TO chatcuy_api_login
  USING (public.is_platform_admin() = true);

CREATE POLICY platform_update_app_users ON public.app_users
  FOR UPDATE TO chatcuy_api_login
  USING (public.is_platform_admin() = true)
  WITH CHECK (public.is_platform_admin() = true);

DROP POLICY IF EXISTS platform_write_businesses ON public.businesses;
CREATE POLICY platform_write_businesses ON public.businesses
  FOR UPDATE TO chatcuy_api_login
  USING (public.is_platform_admin() = true)
  WITH CHECK (public.is_platform_admin() = true);
