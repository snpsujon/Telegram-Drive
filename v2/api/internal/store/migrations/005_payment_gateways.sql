-- Payment gateways (dynamic enable/disable) + checkout audit

CREATE TABLE IF NOT EXISTS payment_gateways (
    id VARCHAR(32) PRIMARY KEY,
    display_name VARCHAR(120) NOT NULL,
    provider VARCHAR(32) NOT NULL,
    region VARCHAR(32) NOT NULL DEFAULT 'global',
    enabled BOOLEAN NOT NULL DEFAULT false,
    configured BOOLEAN NOT NULL DEFAULT false,
    sandbox BOOLEAN NOT NULL DEFAULT true,
    sort_order INT NOT NULL DEFAULT 100,
    config_hint TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_checkouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    gateway_id VARCHAR(32) NOT NULL REFERENCES payment_gateways(id),
    plan VARCHAR(16) NOT NULL,
    amount_cents INT NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'USD',
    external_id VARCHAR(128),
    status VARCHAR(24) NOT NULL DEFAULT 'pending',
    checkout_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_checkouts_user ON payment_checkouts(user_id);

-- Seed known gateways (enabled only when API env creds exist — synced at startup)
INSERT INTO payment_gateways (id, display_name, provider, region, enabled, configured, sandbox, sort_order, config_hint) VALUES
    ('stripe', 'Stripe', 'stripe', 'global', false, false, true, 10, 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET'),
    ('paypal', 'PayPal', 'paypal', 'global', false, false, true, 20, 'PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET'),
    ('paddle', 'Paddle', 'paddle', 'global', false, false, true, 30, 'PADDLE_API_KEY, PADDLE_VENDOR_ID'),
    ('razorpay', 'Razorpay', 'razorpay', 'IN', false, false, true, 40, 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET'),
    ('sslcommerz', 'SSLCommerz', 'sslcommerz', 'BD', false, false, true, 50, 'SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD (sandbox: testbox/qwerty)'),
    ('bkash', 'bKash', 'bkash', 'BD', false, false, true, 60, 'BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD'),
    ('nagad', 'Nagad', 'nagad', 'BD', false, false, true, 70, 'NAGAD_MERCHANT_ID, NAGAD_MERCHANT_NUMBER, NAGAD_PUBLIC_KEY, NAGAD_PRIVATE_KEY')
ON CONFLICT (id) DO NOTHING;
