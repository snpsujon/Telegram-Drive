package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const (
	TokenPurposeVerify = "verify_email"
	TokenPurposeReset  = "reset_password"
)

var ErrEmailTokenInvalid = errors.New("invalid or expired token")

type EmailTokenRepository struct {
	db *DB
}

func NewEmailTokenRepository(db *DB) *EmailTokenRepository {
	return &EmailTokenRepository{db: db}
}

func (r *EmailTokenRepository) Create(ctx context.Context, userID uuid.UUID, tokenHash, purpose string, expiresAt time.Time) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO email_tokens (user_id, token_hash, purpose, expires_at)
		VALUES ($1, $2, $3, $4)
	`, userID, tokenHash, purpose, expiresAt)
	return err
}

func (r *EmailTokenRepository) Consume(ctx context.Context, tokenHash, purpose string) (uuid.UUID, error) {
	var userID uuid.UUID
	err := r.db.pool.QueryRow(ctx, `
		UPDATE email_tokens SET used_at = NOW()
		WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
		RETURNING user_id
	`, tokenHash, purpose).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, ErrEmailTokenInvalid
	}
	return userID, err
}

func (r *EmailTokenRepository) InvalidatePurpose(ctx context.Context, userID uuid.UUID, purpose string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE email_tokens SET used_at = NOW()
		WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL
	`, userID, purpose)
	return err
}
