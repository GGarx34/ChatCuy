BEGIN;

-- Fungsi konteks bisnis untuk kebijakan RLS.
-- Nilai kosong atau tidak valid akan menghasilkan NULL.
CREATE OR REPLACE FUNCTION public.current_business_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.business_id', true), '')::uuid;
$$;

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_users ENABLE ROW LEVEL SECURITY;

-- Pengguna hanya melihat baris bisnis yang sesuai konteks.
CREATE POLICY businesses_tenant_select
ON public.businesses
FOR SELECT
TO chatcuy_app
USING (id = public.current_business_id());

-- Pengguna hanya melihat keanggotaan bisnis dalam konteks yang sama.
CREATE POLICY business_users_tenant_select
ON public.business_users
FOR SELECT
TO chatcuy_app
USING (business_id = public.current_business_id());

COMMIT;