-- API login butuh UPDATE penuh pada businesses untuk fitur platform
-- (status + automation_enabled). RLS policy dari 034 membatasi UPDATE
-- hanya untuk platform admin.
GRANT UPDATE ON TABLE public.businesses TO chatcuy_api_login;
