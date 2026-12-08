BEGIN;

-- =====================================================
-- Akses baca platform admin untuk dashboard pemilik platform.
--
-- Semua tabel ber-RLS hanya punya policy untuk role chatcuy_app, sehingga
-- chatcuy_api_login (user pool API) membaca 0 baris. Halaman /platform/*
-- memakai pool langsung dengan guard is_platform_admin di level handler,
-- jadi role pool butuh policy baca sendiri.
--
-- Policy ini hanya SELECT dan hanya untuk chatcuy_api_login; isolasi tenant
-- untuk chatcuy_app tidak berubah.
-- =====================================================

SET ROLE chatcuy_admin;

CREATE POLICY platform_read_app_users ON public.app_users
  FOR SELECT TO chatcuy_api_login USING (is_platform_admin = true);

CREATE POLICY platform_read_businesses ON public.businesses
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_business_users ON public.business_users
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_business_subscriptions ON public.business_subscriptions
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_subscription_invoices ON public.subscription_invoices
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_subscription_plans ON public.subscription_plans
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_whatsapp_accounts ON public.whatsapp_accounts
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_conversations ON public.conversations
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_messages ON public.messages
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_customers ON public.customers
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_products ON public.products
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_orders ON public.orders
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_business_payment_methods ON public.business_payment_methods
  FOR SELECT TO chatcuy_api_login USING (true);

CREATE POLICY platform_read_business_notifications ON public.business_notifications
  FOR SELECT TO chatcuy_api_login USING (true);

RESET ROLE;

COMMIT;
