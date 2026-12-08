BEGIN;

-- =====================================================
-- 1. Fungsi untuk membaca konteks user dan bisnis
-- =====================================================

CREATE OR REPLACE FUNCTION public.current_user_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.user_id', true), '');
$$;

CREATE OR REPLACE FUNCTION public.current_business_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.business_id', true), '')::UUID;
$$;


-- =====================================================
-- 2. Pemeriksaan keanggotaan bisnis
-- =====================================================

CREATE OR REPLACE FUNCTION public.is_business_member(
    p_business_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.business_users bu
        WHERE bu.business_id = p_business_id
          AND bu.user_id = public.current_user_id()
    );
$$;


-- =====================================================
-- 3. Aktifkan RLS pada seluruh tabel tenant
-- =====================================================

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;


-- =====================================================
-- 4. Hapus policy lama jika ada
-- =====================================================

DROP POLICY IF EXISTS businesses_tenant_select
ON public.businesses;

DROP POLICY IF EXISTS business_users_tenant_select
ON public.business_users;


-- =====================================================
-- 5. User hanya melihat bisnis tempat ia terdaftar
-- =====================================================

CREATE POLICY businesses_member_select
ON public.businesses
FOR SELECT
TO chatcuy_app
USING (
    public.is_business_member(id)
);


-- =====================================================
-- 6. User hanya melihat membership miliknya sendiri
-- =====================================================

CREATE POLICY business_users_self_select
ON public.business_users
FOR SELECT
TO chatcuy_app
USING (
    user_id = public.current_user_id()
);


-- =====================================================
-- 7. Batasi perubahan bisnis dan membership
-- =====================================================

REVOKE INSERT, UPDATE, DELETE
ON public.businesses
FROM chatcuy_app;

REVOKE INSERT, UPDATE, DELETE
ON public.business_users
FROM chatcuy_app;

GRANT SELECT
ON public.businesses, public.business_users
TO chatcuy_app;


-- =====================================================
-- 8. Policy untuk seluruh tabel tenant
-- =====================================================

CREATE POLICY products_tenant_access
ON public.products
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


CREATE POLICY whatsapp_accounts_tenant_access
ON public.whatsapp_accounts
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


CREATE POLICY customers_tenant_access
ON public.customers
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


CREATE POLICY conversations_tenant_access
ON public.conversations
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


CREATE POLICY messages_tenant_access
ON public.messages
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


CREATE POLICY orders_tenant_access
ON public.orders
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


CREATE POLICY order_items_tenant_access
ON public.order_items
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


-- =====================================================
-- 9. Fungsi khusus membuat bisnis dan owner pertama
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_business_for_current_user(
    p_name TEXT,
    p_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id TEXT;
    v_business_id UUID;
BEGIN
    v_user_id := public.current_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'User context tidak tersedia'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.app_users
        WHERE id = v_user_id
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'User tidak aktif atau tidak ditemukan'
            USING ERRCODE = '42501';
    END IF;

    IF p_name IS NULL OR btrim(p_name) = '' THEN
        RAISE EXCEPTION 'Nama bisnis wajib diisi'
            USING ERRCODE = '22023';
    END IF;

    IF p_slug IS NULL OR btrim(p_slug) = '' THEN
        RAISE EXCEPTION 'Slug bisnis wajib diisi'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.businesses (name, slug)
    VALUES (btrim(p_name), lower(btrim(p_slug)))
    RETURNING id INTO v_business_id;

    INSERT INTO public.business_users (
        business_id,
        user_id,
        role
    )
    VALUES (
        v_business_id,
        v_user_id,
        'owner'
    );

    RETURN v_business_id;
END;
$$;


-- Batasi pemanggilan fungsi khusus ini
REVOKE ALL
ON FUNCTION public.create_business_for_current_user(TEXT, TEXT)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.create_business_for_current_user(TEXT, TEXT)
TO chatcuy_app;


COMMIT;
