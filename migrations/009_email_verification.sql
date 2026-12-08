ALTER TABLE public.app_users
ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.email_verification_tokens (
    id UUID PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_email_verification_user
ON public.email_verification_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_email_verification_expiry
ON public.email_verification_tokens(expires_at);

ALTER TABLE public.email_verification_tokens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.email_verification_tokens FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.email_verification_tokens TO chatcuy_app;