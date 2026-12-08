-- Webhook WAHA (pesan masuk) menulis tanpa user tenant. Gunakan konteks
-- sistem: API set GUC app.system=true dalam transaksi eksplisit.
CREATE OR REPLACE FUNCTION public.is_system() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(current_setting('app.system', true) = 'true', false);
$$;

-- Policy konteks sistem: WAHA webhook insert/update tanpa user.
DROP POLICY IF EXISTS webhook_system_messages ON public.messages;
CREATE POLICY webhook_system_messages ON public.messages
  FOR ALL TO chatcuy_api_login
  USING (public.is_system())
  WITH CHECK (public.is_system());

DROP POLICY IF EXISTS webhook_system_conversations ON public.conversations;
CREATE POLICY webhook_system_conversations ON public.conversations
  FOR ALL TO chatcuy_api_login
  USING (public.is_system())
  WITH CHECK (public.is_system());

DROP POLICY IF EXISTS webhook_system_customers ON public.customers;
CREATE POLICY webhook_system_customers ON public.customers
  FOR ALL TO chatcuy_api_login
  USING (public.is_system())
  WITH CHECK (public.is_system());

DROP POLICY IF EXISTS webhook_system_whatsapp_accounts ON public.whatsapp_accounts;
CREATE POLICY webhook_system_whatsapp_accounts ON public.whatsapp_accounts
  FOR ALL TO chatcuy_api_login
  USING (public.is_system())
  WITH CHECK (public.is_system());

-- Grant tulis untuk alur webhook.
GRANT INSERT, UPDATE ON TABLE public.messages TO chatcuy_api_login;
GRANT INSERT, UPDATE, SELECT ON TABLE public.conversations TO chatcuy_api_login;
GRANT INSERT, UPDATE, SELECT ON TABLE public.customers TO chatcuy_api_login;
GRANT UPDATE ON TABLE public.whatsapp_accounts TO chatcuy_api_login;
