BEGIN;

-- 013 di DB lokal belum pernah dijalankan. Jalankan skrip 013 apa adanya
-- (idempoten), lalu tambahkan kolom gambar QRIS di sini.

CREATE TABLE IF NOT EXISTS public.business_payment_methods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id),
    method_type TEXT NOT NULL
        CHECK (method_type IN ('bank_transfer', 'qris', 'cod', 'cash', 'other')),
    label TEXT NOT NULL
        CHECK (char_length(btrim(label)) BETWEEN 2 AND 100),
    instructions TEXT NOT NULL
        CHECK (char_length(btrim(instructions)) BETWEEN 2 AND 2000),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (business_id, id)
);

CREATE INDEX IF NOT EXISTS idx_business_payment_methods_business
ON public.business_payment_methods (business_id, is_active, created_at DESC);

-- Gambar QRIS milik bisnis. NULL = mode kirim manual (owner/admin kirim foto
-- QRIS ke customer lewat WhatsApp). Terisi = ditampilkan di dashboard.
ALTER TABLE public.business_payment_methods
    ADD COLUMN IF NOT EXISTS qris_image_path TEXT;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS payment_method_id UUID,
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid',
    ADD COLUMN IF NOT EXISTS payment_reference TEXT,
    ADD COLUMN IF NOT EXISTS payment_note TEXT,
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS payment_verified_by TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_payment_status_check'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE public.orders
            ADD CONSTRAINT orders_payment_status_check
            CHECK (payment_status IN ('unpaid', 'reported', 'verified', 'rejected', 'not_required'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_payment_method_fk'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE public.orders
            ADD CONSTRAINT orders_payment_method_fk
            FOREIGN KEY (business_id, payment_method_id)
            REFERENCES public.business_payment_methods (business_id, id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_payment_verified_by_fk'
          AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE public.orders
            ADD CONSTRAINT orders_payment_verified_by_fk
            FOREIGN KEY (payment_verified_by)
            REFERENCES public.app_users (id);
    END IF;
END;
$$;

ALTER TABLE public.business_payment_methods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS business_payment_methods_tenant_access
ON public.business_payment_methods;

CREATE POLICY business_payment_methods_tenant_access
ON public.business_payment_methods
FOR ALL
TO chatcuy_app
USING (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
)
WITH CHECK (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
);

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.business_payment_methods
TO chatcuy_app;

-- Rute platform membaca jumlah metode bayar per bisnis.
GRANT SELECT ON public.business_payment_methods TO chatcuy_api_login;

COMMIT;
