-- Hanya untuk pengujian lokal. Membuat dua bisnis terisolasi dengan owner berbeda.
-- Jalankan sebagai chatcuy_admin. Aman diulang (pakai ON CONFLICT).
BEGIN;

INSERT INTO public.app_users (id, email, password_hash, status, email_verified_at)
VALUES
    ('11111111-1111-4111-8111-111111111111', 'owner-a@test.local', '!test-no-password', 'active', NOW()),
    ('22222222-2222-4222-8222-222222222222', 'owner-b@test.local', '!test-no-password', 'active', NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.businesses (id, name, slug, status)
VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Toko Uji A', 'toko-uji-a', 'active'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Toko Uji B', 'toko-uji-b', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.business_users (business_id, user_id, role)
VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'owner')
ON CONFLICT (business_id, user_id) DO NOTHING;

-- Langganan dibuat dalam kondisi suspended agar bug ubah tidak menghalangi uji.
INSERT INTO public.business_subscriptions
    (business_id, plan_code, status, suspended_at, purge_after, owner_phone)
VALUES
    (
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'starter_monthly',
        'suspended',
        NOW() - INTERVAL '65 days',
        NOW() - INTERVAL '5 days',
        '+628111111111'
    ),
    (
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'starter_monthly',
        'suspended',
        NOW() - INTERVAL '5 days',
        NOW() + INTERVAL '25 days',
        '+628222222222'
    )
ON CONFLICT (business_id) DO UPDATE
SET status = EXCLUDED.status,
    suspended_at = EXCLUDED.suspended_at,
    purge_after = EXCLUDED.purge_after,
    scheduled_deletion_at = NULL,
    grace_ends_at = NULL;

COMMIT;
