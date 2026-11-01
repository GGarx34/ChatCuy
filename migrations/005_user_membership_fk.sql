BEGIN;

ALTER TABLE public.business_users
    ADD CONSTRAINT business_users_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES public.app_users(id)
    ON DELETE RESTRICT;

COMMIT;
