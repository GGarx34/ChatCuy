BEGIN;

-- Kontak owner untuk notifikasi billing (email + WhatsApp).
GRANT SELECT (business_id, user_id, role)
ON public.business_users TO chatcuy_billing_owner;

GRANT SELECT (id, email)
ON public.app_users TO chatcuy_billing_owner;

GRANT SELECT (id, business_id, status, grace_ends_at, suspended_at,
              scheduled_deletion_at, owner_phone)
ON public.business_subscriptions TO chatcuy_billing_owner;

CREATE OR REPLACE FUNCTION public.get_business_owner_contact(
    p_business_id UUID
)
RETURNS TABLE (
    email TEXT,
    owner_phone TEXT,
    business_name TEXT,
    status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT
        u.email,
        s.owner_phone,
        b.name,
        s.status
    FROM public.business_subscriptions s
    JOIN public.businesses b ON b.id = s.business_id
    LEFT JOIN public.business_users bu
           ON bu.business_id = s.business_id AND bu.role = 'owner'
    LEFT JOIN public.app_users u ON u.id = bu.user_id
    WHERE s.business_id = p_business_id
    LIMIT 1;
$$;

ALTER FUNCTION public.get_business_owner_contact(UUID) OWNER TO chatcuy_billing_owner;

REVOKE ALL ON FUNCTION public.get_business_owner_contact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_business_owner_contact(UUID) TO chatcuy_app;

COMMIT;
