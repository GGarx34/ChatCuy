-- 042_webhook_system_orders: Izinkan konteks sistem (WAHA webhook) membaca & membuat pesanan langsung dari WhatsApp
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'orders' AND policyname = 'webhook_system_orders'
  ) THEN
    CREATE POLICY webhook_system_orders ON public.orders
      FOR ALL TO chatcuy_api_login
      USING (public.is_system())
      WITH CHECK (public.is_system());
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'order_items' AND policyname = 'webhook_system_order_items'
  ) THEN
    CREATE POLICY webhook_system_order_items ON public.order_items
      FOR ALL TO chatcuy_api_login
      USING (public.is_system())
      WITH CHECK (public.is_system());
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'business_payment_methods' AND policyname = 'webhook_system_payment_methods'
  ) THEN
    CREATE POLICY webhook_system_payment_methods ON public.business_payment_methods
      FOR SELECT TO chatcuy_api_login
      USING (public.is_system());
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'business_subscriptions' AND policyname = 'webhook_system_business_subscriptions'
  ) THEN
    CREATE POLICY webhook_system_business_subscriptions ON public.business_subscriptions
      FOR SELECT TO chatcuy_api_login
      USING (public.is_system());
  END IF;
END $$;

GRANT INSERT, UPDATE, SELECT ON TABLE public.orders TO chatcuy_api_login;
GRANT INSERT, UPDATE, SELECT ON TABLE public.order_items TO chatcuy_api_login;
GRANT SELECT ON TABLE public.business_payment_methods TO chatcuy_api_login;
GRANT SELECT ON TABLE public.business_subscriptions TO chatcuy_api_login;
