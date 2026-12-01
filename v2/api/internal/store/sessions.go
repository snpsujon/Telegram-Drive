package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var ErrSessionNotFound = errors.New("session not found")

type Session struct {
	ID               uuid.UUID
	UserID           uuid.UUID
	RefreshTokenHash string
	ExpiresAt        time.Time
	UserAgent        string
	IPAddress        string
	LastUsedAt       time.Time
	CreatedAt        time.Time
}

type SessionRepository struct {
	db *DB
}

func NewSessionRepository(db *DB) *SessionRepository {
	return &SessionRepository{db: db}
}

func (r *SessionRepository) Create(ctx context.Context, userID uuid.UUID, refreshHash string, expiresAt time.Time, userAgent, ip string) (*Session, error) {
	var s Session
	err := r.db.pool.QueryRow(ctx, `
		INSERT INTO sessions (user_id, refresh_token_hash, expires_at, user_agent, ip_address)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, user_id, refresh_token_hash, expires_at, COALESCE(user_agent,''), COALESCE(ip_address,''), last_used_at, created_at
	`, userID, refreshHash, expiresAt, userAgent, ip).Scan(
		&s.ID, &s.UserID, &s.RefreshTokenHash, &s.ExpiresAt, &s.UserAgent, &s.IPAddress, &s.LastUsedAt, &s.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *SessionRepository) Touch(ctx context.Context, refreshHash string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE sessions SET last_used_at = NOW() WHERE refresh_token_hash = $1 AND revoked_at IS NULL
	`, refreshHash)
	return err
}

func (r *SessionRepository) GetValidByRefreshHash(ctx context.Context, refreshHash string) (*Session, error) {
	var s Session
	err := r.db.pool.QueryRow(ctx, `
		SELECT id, user_id, refresh_token_hash, expires_at
		FROM sessions
		WHERE refresh_token_hash = $1
		  AND revoked_at IS NULL
		  AND expires_at > NOW()
	`, refreshHash).Scan(&s.ID, &s.UserID, &s.RefreshTokenHash, &s.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrSessionNotFound
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *SessionRepository) Revoke(ctx context.Context, refreshHash string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE sessions SET revoked_at = NOW()
		WHERE refresh_token_hash = $1 AND revoked_at IS NULL
	`, refreshHash)
	return err
}

func (r *SessionRepository) RevokeAllForUser(ctx context.Context, userID uuid.UUID) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE sessions SET revoked_at = NOW()
		WHERE user_id = $1 AND revoked_at IS NULL
	`, userID)
	return err
}

type SessionListItem struct {
	ID         string    `json:"id"`
	UserAgent  string    `json:"user_agent"`
	IPAddress  string    `json:"ip_address"`
	LastUsedAt time.Time `json:"last_used_at"`
	CreatedAt  time.Time `json:"created_at"`
	Current    bool      `json:"current"`
}

func (r *SessionRepository) ListActiveForUser(ctx context.Context, userID uuid.UUID) ([]SessionListItem, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, COALESCE(user_agent,''), COALESCE(ip_address,''), last_used_at, created_at
		FROM sessions
		WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
		ORDER BY last_used_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []SessionListItem
	for rows.Next() {
		var s SessionListItem
		var id uuid.UUID
		if err := rows.Scan(&id, &s.UserAgent, &s.IPAddress, &s.LastUsedAt, &s.CreatedAt); err != nil {
			return nil, err
		}
		s.ID = id.String()
		list = append(list, s)
	}
	return list, rows.Err()
}

func (r *SessionRepository) RevokeByID(ctx context.Context, userID, sessionID uuid.UUID) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE sessions SET revoked_at = NOW()
		WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
	`, sessionID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrSessionNotFound
	}
	return nil
}
