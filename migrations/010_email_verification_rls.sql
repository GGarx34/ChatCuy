CREATE POLICY email_verification_select_own
ON public.email_verification_tokens
FOR SELECT
TO chatcuy_app
USING (
    user_id = public.current_user_id()
);

CREATE POLICY email_verification_insert_own
ON public.email_verification_tokens
FOR INSERT
TO chatcuy_app
WITH CHECK (
    user_id = public.current_user_id()
);

CREATE POLICY email_verification_update_own
ON public.email_verification_tokens
FOR UPDATE
TO chatcuy_app
USING (
    user_id = public.current_user_id()
)
WITH CHECK (
    user_id = public.current_user_id()
);

CREATE POLICY email_verification_delete_own
ON public.email_verification_tokens
FOR DELETE
TO chatcuy_app
USING (
    user_id = public.current_user_id()
);