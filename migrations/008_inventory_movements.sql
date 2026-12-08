CREATE TABLE IF NOT EXISTS public.inventory_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    business_id UUID NOT NULL,
    product_id UUID NOT NULL,

    quantity_change INTEGER NOT NULL
        CHECK (quantity_change <> 0),

    previous_stock INTEGER NOT NULL
        CHECK (previous_stock >= 0),

    new_stock INTEGER NOT NULL
        CHECK (new_stock >= 0),

    reason TEXT NOT NULL,

    created_by TEXT NOT NULL
        REFERENCES public.app_users(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT inventory_movements_stock_check
        CHECK (new_stock = previous_stock + quantity_change),

    CONSTRAINT inventory_movements_product_fk
        FOREIGN KEY (business_id, product_id)
        REFERENCES public.products (business_id, id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_product
ON public.inventory_movements (business_id, product_id, created_at DESC);

ALTER TABLE public.inventory_movements
ENABLE ROW LEVEL SECURITY;

CREATE POLICY inventory_movements_select
ON public.inventory_movements
FOR SELECT
TO chatcuy_app
USING (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
);

CREATE POLICY inventory_movements_insert
ON public.inventory_movements
FOR INSERT
TO chatcuy_app
WITH CHECK (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
    AND created_by = public.current_user_id()
);

GRANT SELECT, INSERT
ON public.inventory_movements
TO chatcuy_app;