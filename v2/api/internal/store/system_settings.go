package store

import (
	"context"
	"fmt"
)

type SystemSettingsRepository struct {
	db *DB
}

func NewSystemSettingsRepository(db *DB) *SystemSettingsRepository {
	return &SystemSettingsRepository{db: db}
}

func (r *SystemSettingsRepository) GetEncrypted(ctx context.Context, key string) ([]byte, bool, error) {
	var blob []byte
	err := r.db.pool.QueryRow(ctx, `
		SELECT config_encrypted FROM system_settings WHERE key = $1`, key).Scan(&blob)
	if err != nil {
		return nil, false, err
	}
	if len(blob) == 0 {
		return nil, false, nil
	}
	return blob, true, nil
}

func (r *SystemSettingsRepository) SaveEncrypted(ctx context.Context, key string, blob []byte) error {
	tag, err := r.db.pool.Exec(ctx, `
		INSERT INTO system_settings (key, config_encrypted, updated_at)
		VALUES ($1, $2, NOW())
		ON CONFLICT (key) DO UPDATE SET config_encrypted = EXCLUDED.config_encrypted, updated_at = NOW()
	`, key, blob)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("settings not saved")
	}
	return nil
}

func (r *SystemSettingsRepository) ClearEncrypted(ctx context.Context, key string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE system_settings SET config_encrypted = NULL, updated_at = NOW() WHERE key = $1`, key)
	return err
}

func (r *SystemSettingsRepository) EnsureKey(ctx context.Context, key string, defaultEnabled bool) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO system_settings (key, enabled) VALUES ($1, $2)
		ON CONFLICT (key) DO NOTHING
	`, key, defaultEnabled)
	return err
}

func (r *SystemSettingsRepository) IsEnabled(ctx context.Context, key string) (bool, error) {
	var enabled bool
	err := r.db.pool.QueryRow(ctx, `
		SELECT enabled FROM system_settings WHERE key = $1
	`, key).Scan(&enabled)
	if err != nil {
		return false, err
	}
	return enabled, nil
}

func (r *SystemSettingsRepository) SetEnabled(ctx context.Context, key string, enabled bool) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO system_settings (key, enabled, updated_at)
		VALUES ($1, $2, NOW())
		ON CONFLICT (key) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()
	`, key, enabled)
	return err
}
