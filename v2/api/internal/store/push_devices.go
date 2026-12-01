package store

import (
	"context"

	"github.com/google/uuid"
)

type PushDeviceRepository struct {
	db *DB
}

func NewPushDeviceRepository(db *DB) *PushDeviceRepository {
	return &PushDeviceRepository{db: db}
}

func (r *PushDeviceRepository) Register(ctx context.Context, userID uuid.UUID, token, platform string) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO push_devices (user_id, token, platform, enabled)
		VALUES ($1, $2, $3, true)
		ON CONFLICT (token) DO UPDATE SET
			user_id = EXCLUDED.user_id,
			platform = EXCLUDED.platform,
			enabled = true,
			updated_at = NOW(),
			last_seen_at = NOW()
	`, userID, token, platform)
	return err
}

func (r *PushDeviceRepository) Delete(ctx context.Context, userID uuid.UUID, token string) error {
	_, err := r.db.pool.Exec(ctx, `
		DELETE FROM push_devices WHERE user_id = $1 AND token = $2
	`, userID, token)
	return err
}

func (r *PushDeviceRepository) IsRegistered(ctx context.Context, userID uuid.UUID) (bool, error) {
	var registered bool
	err := r.db.pool.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM push_devices WHERE user_id = $1 AND enabled = true
		)
	`, userID).Scan(&registered)
	return registered, err
}

func (r *PushDeviceRepository) EnabledTokens(ctx context.Context, userID uuid.UUID) ([]string, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT token FROM push_devices
		WHERE user_id = $1 AND enabled = true
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var tokens []string
	for rows.Next() {
		var token string
		if err := rows.Scan(&token); err != nil {
			return nil, err
		}
		tokens = append(tokens, token)
	}
	return tokens, rows.Err()
}
