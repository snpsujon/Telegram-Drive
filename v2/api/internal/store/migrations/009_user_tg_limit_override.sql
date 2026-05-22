-- Per-user Telegram account limit override (NULL = use subscription plan default)
ALTER TABLE users ADD COLUMN IF NOT EXISTS tg_account_limit_override INT;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_tg_limit_override_check;
ALTER TABLE users ADD CONSTRAINT users_tg_limit_override_check
    CHECK (tg_account_limit_override IS NULL OR tg_account_limit_override > 0);
