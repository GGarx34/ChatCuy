-- 045_whatsapp_account_detach.sql
-- Nomor WhatsApp dengan percakapan sebelumnya tidak bisa dilepas (FK NO ACTION + NOT NULL).
-- Sekarang percakapan tetap tersimpan sebagai riwayat; hanya tautan nomornya dikosongkan.
-- Idempoten.

BEGIN;

ALTER TABLE public.conversations
  ALTER COLUMN whatsapp_account_id DROP NOT NULL;

ALTER TABLE public.conversations
  DROP CONSTRAINT IF EXISTS conversations_business_id_whatsapp_account_id_fkey;

ALTER TABLE public.conversations
  ADD CONSTRAINT conversations_business_id_whatsapp_account_id_fkey
  FOREIGN KEY (business_id, whatsapp_account_id)
  REFERENCES public.whatsapp_accounts (business_id, id)
  ON DELETE SET NULL (whatsapp_account_id);

COMMIT;
