-- Cek cepat setelah pengujian: pastikan tidak ada sisa data uji.
select 'test_businesses' as t, count(*) from public.businesses
where id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
)
union all select 'test_app_users', count(*) from public.app_users
where id in (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222'
)
union all select 'test_subscriptions', count(*) from public.business_subscriptions
where business_id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
)
order by 1;

select business_id, status, suspended_at, purge_after
from public.business_subscriptions
where business_id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
);
