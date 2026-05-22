package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var ErrTelegramAccountNotFound = errors.New("telegram account not found")

type TelegramAccountStatus string

const (
	StatusPending TelegramAccountStatus = "pending"
	StatusLinked  TelegramAccountStatus = "linked"
	StatusError   TelegramAccountStatus = "error"
)

type TelegramAccount struct {
	ID            uuid.UUID
	UserID        uuid.UUID
	Label         string
	Phone         *string
	APIID         int64
	APIHash       string
	Status        TelegramAccountStatus
	StatusMessage *string
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

type TelegramAccountRepository struct {
	db *DB
}

func NewTelegramAccountRepository(db *DB) *TelegramAccountRepository {
	return &TelegramAccountRepository{db: db}
}

func (r *TelegramAccountRepository) CountByUserID(ctx context.Context, userID uuid.UUID) (int, error) {
	var n int
	err := r.db.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM telegram_accounts WHERE user_id = $1
	`, userID).Scan(&n)
	return n, err
}

func (r *TelegramAccountRepository) ListByUserID(ctx context.Context, userID uuid.UUID) ([]TelegramAccount, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, user_id, label, phone, api_id, api_hash, status, status_message, created_at, updated_at
		FROM telegram_accounts
		WHERE user_id = $1
		ORDER BY created_at ASC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []TelegramAccount
	for rows.Next() {
		var a TelegramAccount
		var status string
		if err := rows.Scan(
			&a.ID, &a.UserID, &a.Label, &a.Phone, &a.APIID, &a.APIHash,
			&status, &a.StatusMessage, &a.CreatedAt, &a.UpdatedAt,
		); err != nil {
			return nil, err
		}
		a.Status = TelegramAccountStatus(status)
		list = append(list, a)
	}
	return list, rows.Err()
}

func (r *TelegramAccountRepository) Create(
	ctx context.Context,
	userID uuid.UUID,
	label string,
	phone *string,
	apiID int64,
	apiHash string,
) (*TelegramAccount, error) {
	msg := "Awaiting phone login (Step 4)"
	var a TelegramAccount
	var status string
	err := r.db.pool.QueryRow(ctx, `
		INSERT INTO telegram_accounts (user_id, label, phone, api_id, api_hash, status, status_message)
		VALUES ($1, $2, $3, $4, $5, 'pending', $6)
		RETURNING id, user_id, label, phone, api_id, api_hash, status, status_message, created_at, updated_at
	`, userID, label, phone, apiID, apiHash, msg).Scan(
		&a.ID, &a.UserID, &a.Label, &a.Phone, &a.APIID, &a.APIHash,
		&status, &a.StatusMessage, &a.CreatedAt, &a.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	a.Status = TelegramAccountStatus(status)
	return &a, nil
}

func (r *TelegramAccountRepository) GetByIDForUser(ctx context.Context, id, userID uuid.UUID) (*TelegramAccount, error) {
	var a TelegramAccount
	var status string
	err := r.db.pool.QueryRow(ctx, `
		SELECT id, user_id, label, phone, api_id, api_hash, status, status_message, created_at, updated_at
		FROM telegram_accounts
		WHERE id = $1 AND user_id = $2
	`, id, userID).Scan(
		&a.ID, &a.UserID, &a.Label, &a.Phone, &a.APIID, &a.APIHash,
		&status, &a.StatusMessage, &a.CreatedAt, &a.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrTelegramAccountNotFound
	}
	if err != nil {
		return nil, err
	}
	a.Status = TelegramAccountStatus(status)
	return &a, nil
}

func (r *TelegramAccountRepository) DeleteForUser(ctx context.Context, id, userID uuid.UUID) error {
	tag, err := r.db.pool.Exec(ctx, `
		DELETE FROM telegram_accounts WHERE id = $1 AND user_id = $2
	`, id, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrTelegramAccountNotFound
	}
	return nil
}

func (r *TelegramAccountRepository) GetPendingAuthEncrypted(ctx context.Context, id uuid.UUID) ([]byte, error) {
	var data []byte
	err := r.db.pool.QueryRow(ctx, `
		SELECT pending_auth_encrypted FROM telegram_accounts WHERE id = $1
	`, id).Scan(&data)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrTelegramAccountNotFound
	}
	return data, err
}

func (r *TelegramAccountRepository) SetPendingAuthEncrypted(ctx context.Context, id uuid.UUID, data []byte) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts SET pending_auth_encrypted = $2, updated_at = NOW() WHERE id = $1
	`, id, data)
	return err
}

func (r *TelegramAccountRepository) GetSessionEncrypted(ctx context.Context, id uuid.UUID) ([]byte, error) {
	var data []byte
	err := r.db.pool.QueryRow(ctx, `
		SELECT session_encrypted FROM telegram_accounts WHERE id = $1
	`, id).Scan(&data)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrTelegramAccountNotFound
	}
	return data, err
}

func (r *TelegramAccountRepository) SetSessionEncrypted(ctx context.Context, id uuid.UUID, data []byte) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts SET session_encrypted = $2, updated_at = NOW() WHERE id = $1
	`, id, data)
	return err
}

func (r *TelegramAccountRepository) UpdateLabel(ctx context.Context, id, userID uuid.UUID, label string) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts SET label = $3, updated_at = NOW()
		WHERE id = $1 AND user_id = $2
	`, id, userID, label)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrTelegramAccountNotFound
	}
	return nil
}

func (r *TelegramAccountRepository) UpdatePhone(ctx context.Context, id uuid.UUID, phone string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts SET phone = $2, updated_at = NOW() WHERE id = $1
	`, id, phone)
	return err
}

func (r *TelegramAccountRepository) UpdateStatus(ctx context.Context, id uuid.UUID, status TelegramAccountStatus, message string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts SET status = $2, status_message = $3, updated_at = NOW() WHERE id = $1
	`, id, string(status), message)
	return err
}

func (r *TelegramAccountRepository) ResetLinkState(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts
		SET session_encrypted = NULL, pending_auth_encrypted = NULL,
		    status = 'pending', status_message = 'Awaiting phone login',
		    updated_at = NOW()
		WHERE id = $1
	`, id)
	return err
}

func (r *TelegramAccountRepository) MarkLinked(ctx context.Context, id uuid.UUID, phone, message string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE telegram_accounts
		SET phone = $2, status = 'linked', status_message = $3,
		    pending_auth_encrypted = NULL, updated_at = NOW()
		WHERE id = $1
	`, id, phone, message)
	return err
}
