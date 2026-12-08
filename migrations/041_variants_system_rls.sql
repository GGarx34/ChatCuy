-- Tambahkan policy RLS system bypass untuk product_variants agar dibaca oleh webhook bot
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'product_variants' AND policyname = 'system_webhook_read'
  ) THEN
    CREATE POLICY system_webhook_read ON public.product_variants
      FOR SELECT
      USING (current_setting('app.system', true) = 'true');
  END IF;
END $$;
