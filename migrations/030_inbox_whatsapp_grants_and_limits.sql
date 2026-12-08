BEGIN;

-- =====================================================
-- Inbox WhatsApp: izin tabel dan batas nomor per paket.
--
-- Tabel chat dibuat di 001 dan RLS-nya di 007, tetapi grant untuk role
-- aplikasi (chatcuy_app) sebelumnya hanya dipasang ad hoc di database lokal.
-- Migrasi ini menuliskannya supaya bisa direproduksi di environment baru.
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.whatsapp_accounts, public.customers, public.conversations, public.messages
  TO chatcuy_app;


-- -----------------------------------------------------
-- Batas nomor WhatsApp mengikuti whatsapp_account_limit paket.
-- Dijaga trigger, sama seperti produk dan staf, supaya tidak bisa dilewati.
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_whatsapp_account_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_limit INTEGER;
    v_count INTEGER;
BEGIN
    SELECT p.whatsapp_account_limit INTO v_limit
    FROM public.business_subscriptions s
    JOIN public.subscription_plans p ON p.code = s.plan_code
    WHERE s.business_id = NEW.business_id;

    -- Bisnis lama tanpa langganan: tidak dibatasi.
    IF v_limit IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT count(*) INTO v_count
    FROM public.whatsapp_accounts
    WHERE business_id = NEW.business_id;

    IF v_count >= v_limit THEN
        RAISE EXCEPTION 'WHATSAPP_ACCOUNT_LIMIT_REACHED'
            USING ERRCODE = '23514',
                  DETAIL = format('limit=%s', v_limit);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS whatsapp_accounts_enforce_limit ON public.whatsapp_accounts;
CREATE TRIGGER whatsapp_accounts_enforce_limit
BEFORE INSERT ON public.whatsapp_accounts
FOR EACH ROW EXECUTE FUNCTION public.enforce_whatsapp_account_limit();

COMMIT;
