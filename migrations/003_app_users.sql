BEGIN;

CREATE TABLE public.app_users (
    id text PRIMARY KEY,
    email text NOT NULL,
    password_hash text NOT NULL,
    status text NOT NULL DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT app_users_status_check
        CHECK (status IN ('active', 'suspended'))
);

-- Email tetap unik meskipun huruf besar/kecil berbeda.
CREATE UNIQUE INDEX app_users_email_unique
    ON public.app_users (lower(email));

CREATE INDEX idx_app_users_status
    ON public.app_users (status);

COMMIT;