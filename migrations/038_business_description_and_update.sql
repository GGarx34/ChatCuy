-- 038_business_description_and_update.sql
-- Tambah kolom description pada businesses dan izinkan owner/admin mengupdate profil bisnis

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS description TEXT;

GRANT UPDATE(name, description, updated_at) ON TABLE public.businesses TO chatcuy_app;

DROP POLICY IF EXISTS businesses_owner_update ON public.businesses;
CREATE POLICY businesses_owner_update ON public.businesses
  FOR UPDATE
  TO chatcuy_app
  USING (
    id = current_business_id() AND
    EXISTS (
      SELECT 1 FROM public.business_users bu
      WHERE bu.business_id = public.businesses.id
        AND bu.user_id = current_user_id()
        AND bu.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    id = current_business_id() AND
    EXISTS (
      SELECT 1 FROM public.business_users bu
      WHERE bu.business_id = public.businesses.id
        AND bu.user_id = current_user_id()
        AND bu.role IN ('owner', 'admin')
    )
  );
