BEGIN;

GRANT INSERT (
    id,
    user_id,
    token_hash,
    expires_at
)
ON TABLE public.email_verification_tokens
TO chatcuy_auth_owner;

COMMIT;
