BEGIN;

GRANT SELECT, INSERT
ON TABLE public.app_users
TO chatcuy_app;

COMMIT;
