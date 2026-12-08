BEGIN;

-- =====================================================
-- Perbaikan fungsi anggota.
--
-- Di plpgsql, kolom RETURN TABLE (user_id, role) membayangi kolom
-- tabel dengan nama sama. Query DML harus mengkualifikasi kolom tabel
-- dengan alias, bukan nama telanjang.
-- =====================================================

CREATE OR REPLACE FUNCTION public.update_business_member_role(
    p_business_id UUID,
    p_user_id TEXT,
    p_role TEXT
)
RETURNS TABLE (user_id TEXT, role TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id TEXT := public.current_user_id();
    v_current TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '42501';
    END IF;

    IF p_role NOT IN ('admin', 'staff') THEN
        RAISE EXCEPTION 'INVALID_ROLE' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.business_users bu
        WHERE bu.business_id = p_business_id AND bu.user_id = v_user_id AND bu.role = 'owner'
    ) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE' USING ERRCODE = '42501';
    END IF;

    SELECT bu.role INTO v_current
    FROM public.business_users bu
    WHERE bu.business_id = p_business_id AND bu.user_id = p_user_id;

    IF v_current IS NULL THEN
        RAISE EXCEPTION 'MEMBER_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;

    IF v_current = 'owner' THEN
        RAISE EXCEPTION 'CANNOT_CHANGE_OWNER' USING ERRCODE = '42501';
    END IF;

    UPDATE public.business_users bu
    SET role = p_role
    WHERE bu.business_id = p_business_id AND bu.user_id = p_user_id;

    RETURN QUERY SELECT p_user_id, p_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_business_member(
    p_business_id UUID,
    p_user_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id TEXT := public.current_user_id();
    v_role TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.business_users bu
        WHERE bu.business_id = p_business_id AND bu.user_id = v_user_id AND bu.role = 'owner'
    ) THEN
        RAISE EXCEPTION 'FORBIDDEN_ROLE' USING ERRCODE = '42501';
    END IF;

    SELECT bu.role INTO v_role
    FROM public.business_users bu
    WHERE bu.business_id = p_business_id AND bu.user_id = p_user_id;

    IF v_role IS NULL THEN
        RETURN FALSE;
    END IF;

    IF v_role = 'owner' THEN
        RAISE EXCEPTION 'CANNOT_REMOVE_OWNER' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.business_users bu
    WHERE bu.business_id = p_business_id AND bu.user_id = p_user_id;

    RETURN TRUE;
END;
$$;

ALTER FUNCTION public.update_business_member_role(UUID, TEXT, TEXT) OWNER TO chatcuy_billing_owner;
ALTER FUNCTION public.remove_business_member(UUID, TEXT) OWNER TO chatcuy_billing_owner;

REVOKE ALL ON FUNCTION public.update_business_member_role(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_business_member(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_business_member_role(UUID, TEXT, TEXT) TO chatcuy_app;
GRANT EXECUTE ON FUNCTION public.remove_business_member(UUID, TEXT) TO chatcuy_app;

COMMIT;
