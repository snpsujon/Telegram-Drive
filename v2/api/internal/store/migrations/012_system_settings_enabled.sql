-- Per-feature enable flags for admin panel (SMTP, Google OAuth, email verification)

ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT false;

INSERT INTO system_settings (key, enabled) VALUES ('email_verification', true)
ON CONFLICT (key) DO NOTHING;
