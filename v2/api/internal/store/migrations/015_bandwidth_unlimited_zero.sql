-- 0 = unlimited monthly bandwidth (override or plan)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_bandwidth_override_check;
ALTER TABLE users ADD CONSTRAINT users_bandwidth_override_check
    CHECK (bandwidth_gb_month_override IS NULL OR bandwidth_gb_month_override >= 0);
