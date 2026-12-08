-- 039_ai_instructions_and_tier_limits.sql
-- Tambah kustomisasi prompt AI per tier dan batas token platform

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS ai_custom_instructions TEXT;

ALTER TABLE public.subscription_plans
  ADD COLUMN IF NOT EXISTS ai_max_tokens INTEGER NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS ai_custom_prompt_allowed BOOLEAN NOT NULL DEFAULT false;

-- Atur limit tier bawaan
UPDATE public.subscription_plans
SET ai_max_tokens = 120, ai_custom_prompt_allowed = false
WHERE code LIKE 'starter%';

UPDATE public.subscription_plans
SET ai_max_tokens = 250, ai_custom_prompt_allowed = true
WHERE code LIKE 'growth%';

UPDATE public.subscription_plans
SET ai_max_tokens = 400, ai_custom_prompt_allowed = true
WHERE code LIKE 'pro%';

-- Izinkan app mengupdate ai_custom_instructions di businesses
GRANT UPDATE(ai_custom_instructions) ON TABLE public.businesses TO chatcuy_app;

-- Izinkan platform admin mengupdate limit AI di subscription_plans
GRANT UPDATE ON TABLE public.subscription_plans TO chatcuy_api_login;
