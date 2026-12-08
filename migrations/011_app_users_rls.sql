BEGIN;

-- =====================================================
-- 1. ROLE KHUSUS FUNGSI AUTENTIKASI
-- =====================================================

CREATE ROLE chatcuy_auth_owner
    NOLOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT
    BYPASSRLS;

GRANT USAGE, CREATE ON SCHEMA public
TO chatcuy_auth_owner;

-- Hak minimum untuk fungsi autentikasi.
GRANT SELECT (
    id, email, password_hash, status, email_verified_at
)
ON public.app_users TO chatcuy_auth_owner;

GRANT INSERT (
    id, email, password_hash
)
ON public.app_users TO chatcuy_auth_owner;

GRANT INSERT (
    id, user_id, token_hash, expires_at
)
ON public.email_verification_tokens TO chatcuy_auth_owner;


-- =====================================================
-- 2. FUNGSI REGISTRASI AKUN DAN TOKEN
-- =====================================================

CREATE OR REPLACE FUNCTION public.register_app_user_with_verification(
    p_id TEXT,
    p_email TEXT,
    p_password_hash TEXT,
    p_token_id UUID,
    p_token_hash TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    INSERT INTO public.app_users (id, email, password_hash)
    VALUES (p_id, p_email, p_password_hash);

    INSERT INTO public.email_verification_tokens (
        id, user_id, token_hash, expires_at
    )
    VALUES (
        p_token_id,
        p_id,
        p_token_hash,
        NOW() + INTERVAL '30 minutes'
    );
END;
$$;


-- =====================================================
-- 3. FUNGSI PENCARIAN AKUN UNTUK LOGIN
-- =====================================================

CREATE OR REPLACE FUNCTION public.find_app_user_for_login(
    p_email TEXT
)
RETURNS TABLE (
    id TEXT,
    email TEXT,
    password_hash TEXT,
    status TEXT,
    email_verified_at TIMESTAMPTZ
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
        u.email_verified_at
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
    LIMIT 1;
$$;


-- =====================================================
-- 4. FUNGSI PENCARIAN UNTUK RESEND VERIFICATION
-- =====================================================

CREATE OR REPLACE FUNCTION public.find_app_user_for_resend(
    p_email TEXT
)
RETURNS TABLE (
    id TEXT,
    email_verified_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        u.id,
        u.email_verified_at
    FROM public.app_users u
    WHERE lower(u.email) = lower(btrim(p_email))
      AND u.status = 'active'
    LIMIT 1;
$$;


-- =====================================================
-- 5. PINDAHKAN KEPEMILIKAN FUNGSI
--    JANGAN BIARKAN SUPERUSER MEMILIKINYA
-- =====================================================

ALTER FUNCTION public.register_app_user_with_verification(
    TEXT, TEXT, TEXT, UUID, TEXT
) OWNER TO chatcuy_auth_owner;

ALTER FUNCTION public.find_app_user_for_login(TEXT)
OWNER TO chatcuy_auth_owner;

ALTER FUNCTION public.find_app_user_for_resend(TEXT)
OWNER TO chatcuy_auth_owner;


-- =====================================================
-- 6. BATASI EKSEKUSI FUNGSI
-- =====================================================

REVOKE ALL ON FUNCTION
    public.register_app_user_with_verification(
        TEXT, TEXT, TEXT, UUID, TEXT
    )
FROM PUBLIC;

REVOKE ALL ON FUNCTION
    public.find_app_user_for_login(TEXT)
FROM PUBLIC;

REVOKE ALL ON FUNCTION
    public.find_app_user_for_resend(TEXT)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    public.register_app_user_with_verification(
        TEXT, TEXT, TEXT, UUID, TEXT
    )
TO chatcuy_app;

GRANT EXECUTE ON FUNCTION
    public.find_app_user_for_login(TEXT)
TO chatcuy_app;

GRANT EXECUTE ON FUNCTION
    public.find_app_user_for_resend(TEXT)
TO chatcuy_app;


-- CREATE hanya diperlukan sementara untuk transfer ownership.
REVOKE CREATE ON SCHEMA public FROM chatcuy_auth_owner;


-- =====================================================
-- 7. AKTIFKAN RLS PADA APP_USERS
-- =====================================================

ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_users_select_own
ON public.app_users;

CREATE POLICY app_users_select_own
ON public.app_users
FOR SELECT
TO chatcuy_app
USING (
    id = public.current_user_id()
);

DROP POLICY IF EXISTS app_users_update_own
ON public.app_users;

CREATE POLICY app_users_update_own
ON public.app_users
FOR UPDATE
TO chatcuy_app
USING (
    id = public.current_user_id()
)
WITH CHECK (
    id = public.current_user_id()
);


-- =====================================================
-- 8. CABUT HAK CRUD LANGSUNG YANG TERLALU LUAS
-- =====================================================

REVOKE ALL ON TABLE public.app_users
FROM chatcuy_app;

GRANT SELECT (
    id, email, status, email_verified_at
)
ON public.app_users TO chatcuy_app;

GRANT UPDATE (
    email_verified_at
)
ON public.app_users TO chatcuy_app;

COMMIT;
