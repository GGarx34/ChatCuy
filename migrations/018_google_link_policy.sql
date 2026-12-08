BEGIN;

-- 1. Nomor telepon owner ikut disimpan di profil user (dipakai onboarding).
GRANT UPDATE (full_name, phone, onboarding_completed_at)
ON public.app_users TO chatcuy_app;

-- 2. Link Google otomatis tanpa pengambilalihan akun password.
--    Akun lama yang belum punya google_sub ditolak, harus login password dulu.
CREATE OR REPLACE FUNCTION public.link_google_user(
    p_id TEXT,
    p_email TEXT,
    p_google_sub TEXT,
    p_full_name TEXT
)
RETURNS TABLE (
    id TEXT,
    email TEXT,
    status TEXT,
    onboarding_completed_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_user public.app_users;
BEGIN
    SELECT * INTO v_user
    FROM public.app_users u
    WHERE u.google_sub = p_google_sub
    LIMIT 1;

    IF FOUND THEN
        RETURN QUERY
        SELECT u.id, u.email, u.status, u.onboarding_completed_at
        FROM public.app_users u WHERE u.id = v_user.id;
        RETURN;
    END IF;

    SELECT * INTO v_user
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
    LIMIT 1;

    IF FOUND THEN
        -- Akun password lama tidak boleh diambil alih lewat Google.
        IF v_user.google_sub IS NULL AND v_user.password_hash <> '!google-oauth-no-password' THEN
            RAISE EXCEPTION 'ACCOUNT_LINK_REQUIRED' USING ERRCODE = '42501';
        END IF;

        UPDATE public.app_users
        SET google_sub = p_google_sub,
            email_verified_at = COALESCE(email_verified_at, NOW()),
            full_name = COALESCE(full_name, p_full_name),
            updated_at = NOW()
        WHERE id = v_user.id;

        RETURN QUERY
        SELECT u.id, u.email, u.status, u.onboarding_completed_at
        FROM public.app_users u WHERE u.id = v_user.id;
        RETURN;
    END IF;

    INSERT INTO public.app_users
        (id, email, password_hash, google_sub, full_name, email_verified_at)
    VALUES
        (p_id, lower(btrim(p_email)), '!google-oauth-no-password', p_google_sub, p_full_name, NOW());

    RETURN QUERY
    SELECT u.id, u.email, u.status, u.onboarding_completed_at
    FROM public.app_users u WHERE u.id = p_id;
END;
$$;

ALTER FUNCTION public.link_google_user(TEXT, TEXT, TEXT, TEXT) OWNER TO chatcuy_auth_owner;

REVOKE ALL ON FUNCTION public.link_google_user(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_google_user(TEXT, TEXT, TEXT, TEXT) TO chatcuy_app;

COMMIT;
