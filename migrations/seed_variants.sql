-- Insert varian contoh untuk produk Chatcuy
DO $$
DECLARE
  v_prod_id uuid;
  v_biz_id uuid;
BEGIN
  SELECT id, business_id INTO v_prod_id, v_biz_id
  FROM public.products
  WHERE name ILIKE '%chatcuy%'
  LIMIT 1;

  IF v_prod_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_prod_id) THEN
      INSERT INTO public.product_variants (product_id, business_id, label, price, stock, sort_order)
      VALUES
        (v_prod_id, v_biz_id, 'Kapasitas 1 Bulan (100 Pesan)', 50000, 20, 1),
        (v_prod_id, v_biz_id, 'Kapasitas 3 Bulan (500 Pesan)', 135000, 15, 2),
        (v_prod_id, v_biz_id, 'Kapasitas 1 Tahun (Unlimited)', 480000, 10, 3);
      RAISE NOTICE 'Varian berhasil ditambahkan ke produk %', v_prod_id;
    ELSE
      RAISE NOTICE 'Varian sudah ada';
    END IF;
  ELSE
    RAISE NOTICE 'Produk tidak ditemukan';
  END IF;
END $$;
