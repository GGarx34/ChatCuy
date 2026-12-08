BEGIN;

ALTER TABLE public.app_users
    ADD COLUMN IF NOT EXISTS google_sub TEXT,
    ADD COLUMN IF NOT EXISTS full_name TEXT,
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_google_sub_unique
    ON public.app_users (google_sub)
    WHERE google_sub IS NOT NULL;

-- Role auth hanya butuh kolom ini untuk login Google.
GRANT SELECT (
    id, email, status, email_verified_at, google_sub,
    full_name, phone, onboarding_completed_at
)
ON public.app_users TO chatcuy_auth_owner;

GRANT INSERT (
    id, email, password_hash, google_sub, full_name,
    status, email_verified_at
)
ON public.app_users TO chatcuy_auth_owner;

GRANT UPDATE (
    google_sub, full_name, phone, onboarding_completed_at, email_verified_at
)
ON public.app_users TO chatcuy_auth_owner;

CREATE OR REPLACE FUNCTION public.find_app_user_by_google_sub(
    p_google_sub TEXT
)
RETURNS TABLE (
    id TEXT,
    email TEXT,
    status TEXT,
    email_verified_at TIMESTAMPTZ,
    full_name TEXT,
    phone TEXT,
    onboarding_completed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        u.id, u.email, u.status, u.email_verified_at,
        u.full_name, u.phone, u.onboarding_completed_at
    FROM public.app_users u
    WHERE u.google_sub = p_google_sub
    LIMIT 1;
$$;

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
    -- Email yang sudah punya akun password tidak boleh otomatis diambil alih.
    SELECT * INTO v_user
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
    LIMIT 1;

    IF FOUND THEN
        IF v_user.google_sub IS NOT NULL AND v_user.google_sub <> p_google_sub THEN
            RAISE EXCEPTION 'GOOGLE_ACCOUNT_MISMATCH' USING ERRCODE = '42501';
        END IF;

        UPDATE public.app_users
        SET google_sub = COALESCE(google_sub, p_google_sub),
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

ALTER FUNCTION public.find_app_user_by_google_sub(TEXT) OWNER TO chatcuy_auth_owner;
ALTER FUNCTION public.link_google_user(TEXT, TEXT, TEXT, TEXT) OWNER TO chatcuy_auth_owner;

REVOKE ALL ON FUNCTION public.find_app_user_by_google_sub(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_google_user(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.find_app_user_by_google_sub(TEXT) TO chatcuy_app;
GRANT EXECUTE ON FUNCTION public.link_google_user(TEXT, TEXT, TEXT, TEXT) TO chatcuy_app;

-- Onboarding mengisi profil sendiri; RLS app_users_select_own/update_own tetap berlaku.
GRANT UPDATE (full_name, phone, onboarding_completed_at)
ON public.app_users TO chatcuy_app;

COMMIT;
