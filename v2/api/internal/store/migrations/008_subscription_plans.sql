-- Subscription packages (SaaS tiers) — admin-configurable

CREATE TABLE IF NOT EXISTS subscription_plans (
    slug VARCHAR(32) PRIMARY KEY,
    display_name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_usd_cents INT NOT NULL DEFAULT 0 CHECK (price_usd_cents >= 0),
    price_bdt_cents INT NOT NULL DEFAULT 0 CHECK (price_bdt_cents >= 0),
    max_telegram_accounts INT NOT NULL DEFAULT 1 CHECK (max_telegram_accounts > 0),
    features JSONB NOT NULL DEFAULT '[]'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT true,
    highlighted BOOLEAN NOT NULL DEFAULT false,
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_plans_enabled ON subscription_plans (enabled, sort_order);

-- Remove hard-coded plan enum; plans are validated in application code
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_plan_check;

INSERT INTO subscription_plans (
    slug, display_name, description,
    price_usd_cents, price_bdt_cents, max_telegram_accounts,
    features, sort_order, enabled, highlighted, is_default
) VALUES
(
    'free',
    'Free',
    'Get started with one linked Telegram account.',
    0, 0, 1,
    '["1 Telegram account","Web file browser","Upload & download"]'::jsonb,
    0, true, false, true
),
(
    'pro',
    'Pro',
    'For power users managing multiple channels.',
    999, 99900, 5,
    '["5 Telegram accounts","Folder uploads","Document previews","Priority-friendly limits"]'::jsonb,
    1, true, true, false
),
(
    'team',
    'Team',
    'Higher limits for small teams and agencies.',
    2999, 499900, 20,
    '["20 Telegram accounts","Everything in Pro","Team-scale storage workflow"]'::jsonb,
    2, true, false, false
)
ON CONFLICT (slug) DO NOTHING;
