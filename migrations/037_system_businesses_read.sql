-- Konteks sistem juga perlu membaca businesses (lookup owner, nama,
-- automation_enabled, status) saat webhook WAHA menyimpan pesan.
DROP POLICY IF EXISTS webhook_system_businesses ON public.businesses;
CREATE POLICY webhook_system_businesses ON public.businesses
  FOR SELECT TO chatcuy_api_login
  USING (public.is_system());
