-- Per-user monthly bandwidth cap override in GB (NULL = use subscription plan default)
ALTER TABLE users ADD COLUMN IF NOT EXISTS bandwidth_gb_month_override INT;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_bandwidth_override_check;
ALTER TABLE users ADD CONSTRAINT users_bandwidth_override_check
    CHECK (bandwidth_gb_month_override IS NULL OR bandwidth_gb_month_override >= 0);
