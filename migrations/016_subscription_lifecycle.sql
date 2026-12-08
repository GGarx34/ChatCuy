BEGIN;

-- Fungsi lifecycle langganan: trial -> grace 24 jam -> suspended -> tag deletion 30 hari.
-- Catatan: fungsi berjalan sebagai chatcuy_billing_owner (BYPASSRLS) dengan grants
-- minimum hanya pada kolom/tabel billing. Pola sama dengan chatcuy_auth_owner
-- pada migration 011 dan wajib diaudit sebelum production.

CREATE ROLE chatcuy_billing_owner
    NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION BYPASSRLS;

GRANT USAGE ON SCHEMA public TO chatcuy_billing_owner;

GRANT SELECT (id, business_id, plan_code, status, trial_ends_at,
              current_period_ends_at, grace_ends_at, suspended_at,
              scheduled_deletion_at, owner_phone)
ON public.business_subscriptions TO chatcuy_billing_owner;

GRANT UPDATE (status, grace_ends_at, suspended_at, scheduled_deletion_at, updated_at)
ON public.business_subscriptions TO chatcuy_billing_owner;

GRANT SELECT, INSERT ON public.business_notifications TO chatcuy_billing_owner;

CREATE OR REPLACE FUNCTION public.run_subscription_lifecycle()
RETURNS TABLE (
    grace_business_ids UUID[],
    suspended_business_ids UUID[],
    deletion_business_ids UUID[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_grace UUID[] := ARRAY[]::UUID[];
    v_suspended UUID[] := ARRAY[]::UUID[];
    v_deletion UUID[] := ARRAY[]::UUID[];
    r RECORD;
BEGIN
    -- 1. Trial / periode aktif habis -> grace 24 jam.
    FOR r IN
        UPDATE public.business_subscriptions s
        SET status = 'grace',
            grace_ends_at = COALESCE(s.current_period_ends_at, s.trial_ends_at) + INTERVAL '24 hours',
            updated_at = NOW()
        WHERE s.status IN ('trialing', 'active')
          AND COALESCE(s.current_period_ends_at, s.trial_ends_at) <= NOW()
        RETURNING s.business_id, s.grace_ends_at
    LOOP
        v_grace := array_append(v_grace, r.business_id);

        INSERT INTO public.business_notifications (business_id, type, title, body)
        VALUES (
            r.business_id,
            'grace_started',
            'Pembayaran diperlukan',
            'Masa aktif berakhir. Layanan masih dapat digunakan sampai '
            || to_char(r.grace_ends_at, 'DD Mon YYYY HH24:MI') || ' WIB. Segera selesaikan pembayaran.'
        );
    END LOOP;

    -- 2. Grace habis -> suspended (data tidak dihapus).
    FOR r IN
        UPDATE public.business_subscriptions s
        SET status = 'suspended',
            suspended_at = NOW(),
            updated_at = NOW()
        WHERE s.status = 'grace'
          AND s.grace_ends_at IS NOT NULL
          AND s.grace_ends_at <= NOW()
        RETURNING s.business_id
    LOOP
        v_suspended := array_append(v_suspended, r.business_id);

        INSERT INTO public.business_notifications (business_id, type, title, body)
        VALUES (
            r.business_id,
            'suspended',
            'Layanan dinonaktifkan',
            'Langganan tidak dibayar. Data tetap tersimpan dan dapat diaktifkan kembali setelah pembayaran. '
            || 'Data akan ditandai untuk penghapusan setelah 30 hari.'
        );
    END LOOP;

    -- 3. Suspended 30 hari -> tandai untuk penghapusan manual admin.
    FOR r IN
        UPDATE public.business_subscriptions s
        SET status = 'scheduled_for_deletion',
            scheduled_deletion_at = COALESCE(s.suspended_at, NOW()) + INTERVAL '30 days',
            updated_at = NOW()
        WHERE s.status = 'suspended'
          AND s.suspended_at IS NOT NULL
          AND s.suspended_at + INTERVAL '30 days' <= NOW()
        RETURNING s.business_id, s.scheduled_deletion_at
    LOOP
        v_deletion := array_append(v_deletion, r.business_id);

        INSERT INTO public.business_notifications (business_id, type, title, body)
        VALUES (
            r.business_id,
            'scheduled_for_deletion',
            'Data dijadwalkan untuk penghapusan',
            'Data bisnis ini ditandai untuk penghapusan manual oleh admin. '
            || 'Hubungi admin ChatCuy sebelum '
            || to_char(r.scheduled_deletion_at, 'DD Mon YYYY') || ' WIB bila ingin memulihkan layanan.'
        );
    END LOOP;

    RETURN QUERY SELECT v_grace, v_suspended, v_deletion;
END;
$$;

ALTER FUNCTION public.run_subscription_lifecycle() OWNER TO chatcuy_billing_owner;

REVOKE ALL ON FUNCTION public.run_subscription_lifecycle() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.run_subscription_lifecycle() TO chatcuy_app;

-- =====================================================
-- Penyelesaian invoice dari webhook provider (Midtrans).
-- Dijalankan lintas tenant, jadi dipisah dari route tenant biasa.
-- =====================================================

GRANT SELECT, UPDATE ON public.subscription_invoices TO chatcuy_billing_owner;
GRANT SELECT ON public.subscription_plans TO chatcuy_billing_owner;

CREATE OR REPLACE FUNCTION public.settle_subscription_invoice(
    p_order_id TEXT,
    p_outcome TEXT,
    p_payload JSONB
)
RETURNS TABLE (
    result TEXT,
    business_id UUID,
    plan_code TEXT,
    provider_invoice_id TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_invoice public.subscription_invoices;
    v_interval TEXT;
BEGIN
    IF p_outcome NOT IN ('pending', 'paid', 'expired', 'failed') THEN
        RAISE EXCEPTION 'INVALID_OUTCOME' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_invoice
    FROM public.subscription_invoices i
    WHERE i.provider_invoice_id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, p_order_id;
        RETURN;
    END IF;

    IF v_invoice.status = 'paid' THEN
        RETURN QUERY SELECT 'duplicate'::TEXT, v_invoice.business_id, v_invoice.plan_code, p_order_id;
        RETURN;
    END IF;

    IF p_outcome = 'pending' THEN
        RETURN QUERY SELECT 'pending'::TEXT, v_invoice.business_id, v_invoice.plan_code, p_order_id;
        RETURN;
    END IF;

    UPDATE public.subscription_invoices
    SET status = p_outcome,
        paid_at = CASE WHEN p_outcome = 'paid' THEN NOW() ELSE paid_at END,
        provider_payload = p_payload,
        updated_at = NOW()
    WHERE id = v_invoice.id;

    IF p_outcome = 'paid' THEN
        SELECT CASE WHEN p.billing_interval = 'year'
                    THEN '1 year' ELSE '1 month' END
        INTO v_interval
        FROM public.subscription_plans p
        WHERE p.code = v_invoice.plan_code;

        UPDATE public.business_subscriptions s
        SET status = 'active',
            current_period_starts_at = NOW(),
            current_period_ends_at = NOW() + v_interval::INTERVAL,
            grace_ends_at = NULL,
            suspended_at = NULL,
            scheduled_deletion_at = NULL,
            updated_at = NOW()
        WHERE s.id = v_invoice.subscription_id;

        INSERT INTO public.business_notifications (business_id, type, title, body)
        VALUES (
            v_invoice.business_id,
            'payment_succeeded',
            'Pembayaran berhasil',
            'Langganan ChatCuy aktif. Terima kasih.'
        );
    END IF;

    RETURN QUERY SELECT p_outcome::TEXT, v_invoice.business_id, v_invoice.plan_code, p_order_id;
END;
$$;

ALTER FUNCTION public.settle_subscription_invoice(TEXT, TEXT, JSONB)
OWNER TO chatcuy_billing_owner;

REVOKE ALL ON FUNCTION public.settle_subscription_invoice(TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.settle_subscription_invoice(TEXT, TEXT, JSONB) TO chatcuy_app;

-- =====================================================
-- Catatan operasional penghapusan manual:
-- admin menghapus business beserta data terkait (products, inventory_movements,
-- whatsapp_accounts, customers, conversations, messages, orders, order_items,
-- business_payment_methods, business_bot_settings, business_knowledge_articles,
-- business_automations, business_subscriptions, subscription_invoices,
-- business_notifications, business_users) setelah status scheduled_for_deletion.
-- =====================================================

COMMIT;
