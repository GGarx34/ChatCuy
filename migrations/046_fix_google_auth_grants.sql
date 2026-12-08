-- 046_fix_google_auth_grants.sql
-- Perbaiki izin chatcuy_auth_owner pada app_users & email_verification_tokens,
-- dan perbarui link_google_user agar mengembalikan is_platform_admin serta
-- mengizinkan auto-link akun yang email-nya sudah terverifikasi.
-- Idempoten.

BEGIN;

-- 1. Pastikan pemilik fungsi SECURITY DEFINER (chatcuy_auth_owner) punya hak baca/tulis auth tables
GRANT SELECT, INSERT, UPDATE ON public.app_users TO chatcuy_auth_owner;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_verification_tokens TO chatcuy_auth_owner;

-- 2. Perbarui return signature link_google_user (tambahkan is_platform_admin)
DROP FUNCTION IF EXISTS public.link_google_user(text, text, text, text);

CREATE FUNCTION public.link_google_user(
    p_id text,
    p_email text,
    p_google_sub text,
    p_full_name text
)
RETURNS TABLE(
    id text,
    email text,
    status text,
    is_platform_admin boolean,
    onboarding_completed_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE
    v_user public.app_users;
BEGIN
    -- 1. Cek berdasarkan google_sub (login user Google yang sudah terhubung)
    SELECT * INTO v_user
    FROM public.app_users u
    WHERE u.google_sub = p_google_sub
    LIMIT 1;

    IF FOUND THEN
        RETURN QUERY
        SELECT u.id, u.email, u.status, u.is_platform_admin, u.onboarding_completed_at
        FROM public.app_users u WHERE u.id = v_user.id;
        RETURN;
    END IF;

    -- 2. Cek berdasarkan email (akun yang sudah terdaftar)
    SELECT * INTO v_user
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
    LIMIT 1;

    IF FOUND THEN
        -- Bila email sudah terhubung ke google_sub berbeda, tolak
        IF v_user.google_sub IS NOT NULL AND v_user.google_sub <> p_google_sub THEN
            RAISE EXCEPTION 'GOOGLE_ACCOUNT_MISMATCH' USING ERRCODE = '42501';
        END IF;

        -- Cegah pre-hijacking untuk akun password yang email-nya BELUM terverifikasi
        IF v_user.google_sub IS NULL
           AND v_user.password_hash <> '!google-oauth-no-password'
           AND v_user.email_verified_at IS NULL THEN
            RAISE EXCEPTION 'ACCOUNT_LINK_REQUIRED' USING ERRCODE = '42501';
        END IF;

        -- Akun sudah terverifikasi (atau akun Google): tautkan google_sub secara aman
        UPDATE public.app_users
        SET google_sub = p_google_sub,
            email_verified_at = COALESCE(email_verified_at, NOW()),
            full_name = COALESCE(full_name, p_full_name),
            updated_at = NOW()
        WHERE public.app_users.id = v_user.id;

        RETURN QUERY
        SELECT u.id, u.email, u.status, u.is_platform_admin, u.onboarding_completed_at
        FROM public.app_users u WHERE u.id = v_user.id;
        RETURN;
    END IF;

    -- 3. Daftar baru via Google (otomatis terverifikasi email, onboarding_completed_at = NULL -> arahkan ke /onboarding)
    INSERT INTO public.app_users
        (id, email, password_hash, google_sub, full_name, email_verified_at)
    VALUES
        (p_id, lower(btrim(p_email)), '!google-oauth-no-password', p_google_sub, p_full_name, NOW());

    RETURN QUERY
    SELECT u.id, u.email, u.status, u.is_platform_admin, u.onboarding_completed_at
    FROM public.app_users u WHERE u.id = p_id;
END;
$function$;

ALTER FUNCTION public.link_google_user(text, text, text, text) OWNER TO chatcuy_auth_owner;
REVOKE ALL ON FUNCTION public.link_google_user(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_google_user(text, text, text, text) TO chatcuy_api_login;

COMMIT;
