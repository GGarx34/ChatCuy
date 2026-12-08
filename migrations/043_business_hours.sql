-- 043_business_hours.sql
-- Tambah jam operasional & hari buka ke tabel businesses

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS operating_hours JSONB DEFAULT '{"open": "09:00", "close": "21:00"}'::jsonb,
  ADD COLUMN IF NOT EXISTS operating_days JSONB DEFAULT '[1,2,3,4,5,6,7]'::jsonb;

COMMENT ON COLUMN public.businesses.operating_hours IS 'JSON: {"open": "HH:mm", "close": "HH:mm"} waktu lokal (timezone kolom timezone)';
COMMENT ON COLUMN public.businesses.operating_days IS 'JSON array hari (1=Senin ... 7=Minggu)';