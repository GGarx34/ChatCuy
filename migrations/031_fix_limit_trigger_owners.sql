BEGIN;

-- =====================================================
-- Perbaikan: produk gagal ditambah (403 / "permission denied for table products").
--
-- Trigger enforce_product_limit dan enforce_staff_limit dibuat sebagai
-- SECURITY DEFINER, jadi berjalan sebagai PEMILIK fungsi. Keduanya dimiliki
-- chatcuy_billing_owner, yang hanya punya SELECT pada subscription_plans.
-- Akibatnya SELECT count(*) pada products / business_subscriptions /
-- business_users ditolak, INSERT dibatalkan, dan API mengirim 403.
--
-- Fungsi dibuat ulang sebagai chatcuy_admin (punya hak penuh pada tabel yang
-- dibaca), lalu trigger dipasang ulang supaya menunjuk fungsi baru.
-- =====================================================

SET ROLE chatcuy_admin;

CREATE OR REPLACE FUNCTION public.enforce_product_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_limit INTEGER;
    v_count INTEGER;
BEGIN
    SELECT p.product_limit INTO v_limit
    FROM public.business_subscriptions s
    JOIN public.subscription_plans p ON p.code = s.plan_code
    WHERE s.business_id = NEW.business_id;

    IF v_limit IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT count(*) INTO v_count
    FROM public.products
    WHERE business_id = NEW.business_id;

    IF v_count >= v_limit THEN
        RAISE EXCEPTION 'PRODUCT_LIMIT_REACHED'
            USING ERRCODE = '23514',
                  DETAIL = format('limit=%s', v_limit);
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_staff_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_limit INTEGER;
    v_count INTEGER;
BEGIN
    IF NEW.role = 'owner' THEN
        RETURN NEW;
    END IF;

    SELECT p.staff_limit INTO v_limit
    FROM public.business_subscriptions s
    JOIN public.subscription_plans p ON p.code = s.plan_code
    WHERE s.business_id = NEW.business_id;

    IF v_limit IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT count(*) INTO v_count
    FROM public.business_users
    WHERE business_id = NEW.business_id
      AND role <> 'owner';

    IF v_count >= v_limit THEN
        RAISE EXCEPTION 'STAFF_LIMIT_REACHED'
            USING ERRCODE = '23514',
                  DETAIL = format('limit=%s', v_limit);
    END IF;

    RETURN NEW;
END;
$$;

-- Trigger lama sudah menunjuk nama fungsi yang sama, tetapi CREATE OR REPLACE
-- mempertahankan OID, jadi pemilik tetap. Paksa pemilik baru secara eksplisit.
ALTER FUNCTION public.enforce_product_limit() OWNER TO chatcuy_admin;
ALTER FUNCTION public.enforce_staff_limit() OWNER TO chatcuy_admin;

GRANT EXECUTE ON FUNCTION public.enforce_product_limit() TO chatcuy_app;
GRANT EXECUTE ON FUNCTION public.enforce_staff_limit() TO chatcuy_app;

RESET ROLE;

COMMIT;
