-- Encrypted per-gateway credentials (managed from admin panel, not only .env)

ALTER TABLE payment_gateways
    ADD COLUMN IF NOT EXISTS config_encrypted BYTEA;
