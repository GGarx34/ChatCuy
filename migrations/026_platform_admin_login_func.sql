BEGIN;

-- =====================================================
-- Tambah is_platform_admin ke fungsi find_app_user_for_login
-- agar JWT token dapat membawa flag platform admin.
-- =====================================================

DROP FUNCTION IF EXISTS public.find_app_user_for_login(TEXT);

CREATE OR REPLACE FUNCTION public.find_app_user_for_login(
    p_email TEXT
)
RETURNS TABLE (
    id TEXT,
    email TEXT,
    password_hash TEXT,
    status TEXT,
    email_verified_at TIMESTAMPTZ,
    is_platform_admin BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        u.id,
        u.email,
        u.password_hash,
        u.status,
        u.email_verified_at,
        u.is_platform_admin
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
    LIMIT 1;
$$;

ALTER FUNCTION public.find_app_user_for_login(TEXT) OWNER TO chatcuy_auth_owner;

REVOKE ALL ON FUNCTION public.find_app_user_for_login(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_app_user_for_login(TEXT) TO chatcuy_app;

COMMIT;
