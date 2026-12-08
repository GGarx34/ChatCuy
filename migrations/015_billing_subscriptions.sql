BEGIN;

-- Billing tidak mengambil nomor 014; nomor itu dicadangkan untuk patch komunikasi.
CREATE TABLE public.subscription_plans (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    billing_interval TEXT NOT NULL
        CHECK (billing_interval IN ('month', 'year')),
    price_idr INTEGER NOT NULL CHECK (price_idr >= 0),
    product_limit INTEGER NOT NULL CHECK (product_limit > 0),
    staff_limit INTEGER NOT NULL CHECK (staff_limit >= 0),
    whatsapp_account_limit INTEGER NOT NULL CHECK (whatsapp_account_limit >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.subscription_plans
    (code, name, billing_interval, price_idr, product_limit, staff_limit, whatsapp_account_limit)
VALUES
    ('starter_monthly', 'Starter', 'month', 49000, 100, 1, 1),
    ('starter_yearly', 'Starter', 'year', 490000, 100, 1, 1),
    ('growth_monthly', 'Growth', 'month', 99000, 1000, 3, 1),
    ('growth_yearly', 'Growth', 'year', 990000, 1000, 3, 1),
    ('pro_monthly', 'Pro', 'month', 199000, 10000, 10, 3),
    ('pro_yearly', 'Pro', 'year', 1990000, 10000, 10, 3)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE public.business_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE RESTRICT,
    plan_code TEXT NOT NULL REFERENCES public.subscription_plans(code),
    status TEXT NOT NULL
        CHECK (status IN ('trialing', 'active', 'grace', 'suspended', 'scheduled_for_deletion', 'cancelled')),
    trial_ends_at TIMESTAMPTZ,
    current_period_starts_at TIMESTAMPTZ,
    current_period_ends_at TIMESTAMPTZ,
    grace_ends_at TIMESTAMPTZ,
    suspended_at TIMESTAMPTZ,
    scheduled_deletion_at TIMESTAMPTZ,
    owner_phone TEXT NOT NULL CHECK (owner_phone ~ '^\+[1-9][0-9]{7,14}$'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (status = 'trialing' AND trial_ends_at IS NOT NULL)
        OR status <> 'trialing'
    )
);

CREATE INDEX idx_business_subscriptions_status
ON public.business_subscriptions (status, trial_ends_at, current_period_ends_at, grace_ends_at);

CREATE TABLE public.subscription_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    subscription_id UUID NOT NULL REFERENCES public.business_subscriptions(id) ON DELETE RESTRICT,
    plan_code TEXT NOT NULL REFERENCES public.subscription_plans(code),
    provider TEXT NOT NULL DEFAULT 'midtrans',
    provider_invoice_id TEXT UNIQUE,
    status TEXT NOT NULL
        CHECK (status IN ('pending', 'paid', 'expired', 'cancelled', 'failed')),
    amount_idr INTEGER NOT NULL CHECK (amount_idr >= 0),
    currency TEXT NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
    payment_url TEXT,
    expires_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    provider_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscription_invoices_business_created
ON public.subscription_invoices (business_id, created_at DESC);

CREATE TABLE public.business_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
    body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_business_notifications_unread
ON public.business_notifications (business_id, read_at, created_at DESC);

ALTER TABLE public.business_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_subscriptions_tenant_access
ON public.business_subscriptions
FOR ALL TO chatcuy_app
USING (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
)
WITH CHECK (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
);

CREATE POLICY subscription_invoices_tenant_access
ON public.subscription_invoices
FOR ALL TO chatcuy_app
USING (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
)
WITH CHECK (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
);

CREATE POLICY business_notifications_tenant_access
ON public.business_notifications
FOR ALL TO chatcuy_app
USING (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
)
WITH CHECK (
    business_id = public.current_business_id()
    AND public.is_business_member(public.current_business_id())
);

GRANT SELECT ON public.subscription_plans TO chatcuy_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_subscriptions, public.subscription_invoices, public.business_notifications TO chatcuy_app;

COMMIT;
