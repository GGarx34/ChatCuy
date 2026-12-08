BEGIN;

-- =====================================================
-- Limit paket + pengelolaan staf.
--
-- Produk: jumlah baris produk per bisnis dibatasi product_limit paket.
-- Staf: jumlah anggota non-owner dibatasi staff_limit paket.
-- Keduanya dijaga trigger, bukan kode aplikasi, supaya tidak bisa dilewati.
-- =====================================================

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

    -- Bisnis lama tanpa langganan: tidak dibatasi.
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

DROP TRIGGER IF EXISTS products_enforce_limit ON public.products;
CREATE TRIGGER products_enforce_limit
BEFORE INSERT ON public.products
FOR EACH ROW EXECUTE FUNCTION public.enforce_product_limit();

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
    -- Owner tidak dihitung sebagai staf.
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

DROP TRIGGER IF EXISTS business_users_enforce_staff_limit ON public.business_users;
CREATE TRIGGER business_users_enforce_staff_limit
BEFORE INSERT ON public.business_users
FOR EACH ROW EXECUTE FUNCTION public.enforce_staff_limit();

-- Hanya pemicu yang butuh akses lintas baris.
ALTER FUNCTION public.enforce_product_limit() OWNER TO chatcuy_billing_owner;
ALTER FUNCTION public.enforce_staff_limit() OWNER TO chatcuy_billing_owner;

-- =====================================================
-- Daftar anggota. chatcuy_app hanya boleh melihat barisnya sendiri,
-- jadi daftar staf dibaca lewat fungsi security definer.
-- =====================================================

CREATE OR REPLACE FUNCTION public.list_business_members(p_business_id UUID)
RETURNS TABLE (
    user_id TEXT,
    email TEXT,
    full_name TEXT,
    role TEXT,
    joined_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id TEXT := public.current_user_id();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.business_users bu
        WHERE bu.business_id = p_business_id AND bu.user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'NOT_A_MEMBER' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
        SELECT bu.user_id, u.email, u.full_name, bu.role, bu.created_at
        FROM public.business_users bu
        JOIN public.app_users u ON u.id = bu.user_id
        WHERE bu.business_id = p_business_id
        ORDER BY
            CASE bu.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
            bu.created_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_business_member(
    p_business_id UUID,
    p_email TEXT,
    p_role TEXT
)
RETURNS TABLE (user_id TEXT, role TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id TEXT := public.current_user_id();
    v_target TEXT;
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

    SELECT u.id INTO v_target
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
      AND u.status = 'active';

    IF v_target IS NULL THEN
        RAISE EXCEPTION 'USER_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.business_users (business_id, user_id, role)
    VALUES (p_business_id, v_target, p_role);

    RETURN QUERY SELECT v_target, p_role;
END;
$$;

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

    UPDATE public.business_users
    SET role = p_role
    WHERE business_id = p_business_id AND user_id = p_user_id;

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

    DELETE FROM public.business_users
    WHERE business_id = p_business_id AND user_id = p_user_id;

    RETURN TRUE;
END;
$$;

ALTER FUNCTION public.list_business_members(UUID) OWNER TO chatcuy_billing_owner;
ALTER FUNCTION public.add_business_member(UUID, TEXT, TEXT) OWNER TO chatcuy_billing_owner;
ALTER FUNCTION public.update_business_member_role(UUID, TEXT, TEXT) OWNER TO chatcuy_billing_owner;
ALTER FUNCTION public.remove_business_member(UUID, TEXT) OWNER TO chatcuy_billing_owner;

REVOKE ALL ON FUNCTION public.list_business_members(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_business_member(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_business_member_role(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_business_member(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.list_business_members(UUID) TO chatcuy_app;
GRANT EXECUTE ON FUNCTION public.add_business_member(UUID, TEXT, TEXT) TO chatcuy_app;
GRANT EXECUTE ON FUNCTION public.update_business_member_role(UUID, TEXT, TEXT) TO chatcuy_app;
GRANT EXECUTE ON FUNCTION public.remove_business_member(UUID, TEXT) TO chatcuy_app;

COMMIT;
