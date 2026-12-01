INSERT INTO system_settings (key, enabled)
VALUES ('site_settings', true)
ON CONFLICT (key) DO NOTHING;
