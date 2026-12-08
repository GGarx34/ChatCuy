-- 040_product_variants: Varian produk (ukuran/kapasitas/warna) dengan harga berbeda per varian.
-- Idempoten: gunakan IF NOT EXISTS dan DO block.

CREATE TABLE IF NOT EXISTS public.product_variants (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  business_id   uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  label         text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 100),
  price         numeric(14,2) NOT NULL CHECK (price >= 0),
  stock         integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active     boolean NOT NULL DEFAULT true,
  sort_order    integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Pastikan label unik per produk
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_product_label_uniq'
  ) THEN
    ALTER TABLE public.product_variants
      ADD CONSTRAINT product_variants_product_label_uniq UNIQUE (product_id, label);
  END IF;
END $$;

-- Index untuk query cepat per produk dan per bisnis
CREATE INDEX IF NOT EXISTS product_variants_product_id_idx ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS product_variants_business_id_idx ON public.product_variants(business_id);

-- RLS: ikuti pola bisnis — tenant hanya lihat datanya sendiri
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'product_variants' AND policyname = 'tenant_isolation'
  ) THEN
    CREATE POLICY tenant_isolation ON public.product_variants
      USING (business_id = current_setting('app.current_business_id', true)::uuid);
  END IF;
END $$;

-- Grant ke role app
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_variants TO chatcuy_app;

-- Tambah kolom variant_label ke order_items sebagai snapshot (nullable — order lama tidak punya varian)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'order_items' AND column_name = 'variant_label'
  ) THEN
    ALTER TABLE public.order_items ADD COLUMN variant_label text;
  END IF;
END $$;

-- Grant system role untuk bot read variants
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'chatcuy_system') THEN
    GRANT SELECT ON public.product_variants TO chatcuy_system;
  END IF;
END $$;
