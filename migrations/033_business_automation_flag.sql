-- Toggle automasi per bisnis: superuser platform bisa mematikan/menyalakan
-- balasan otomatis (n8n) per bisnis tanpa menyentuh workflow.
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS automation_enabled boolean NOT NULL DEFAULT true;
