package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var ErrShareLinkNotFound = errors.New("share link not found")

type ShareLink struct {
	ID                uuid.UUID  `json:"id"`
	UserID            uuid.UUID  `json:"-"`
	TelegramAccountID uuid.UUID  `json:"telegram_account_id"`
	MessageID         int64      `json:"message_id"`
	FolderID          *int64     `json:"folder_id,omitempty"`
	FileName          string     `json:"file_name"`
	TokenHash         string     `json:"-"`
	PasswordHash      *string    `json:"-"`
	ExpiresAt         *time.Time `json:"expires_at,omitempty"`
	MaxDownloads      *int       `json:"max_downloads,omitempty"`
	DownloadCount     int        `json:"download_count"`
}

type ShareLinkRepository struct {
	db *DB
}

func NewShareLinkRepository(db *DB) *ShareLinkRepository {
	return &ShareLinkRepository{db: db}
}

func (r *ShareLinkRepository) Create(ctx context.Context, link ShareLink) (*ShareLink, error) {
	var out ShareLink
	err := r.db.pool.QueryRow(ctx, `
		INSERT INTO share_links (user_id, telegram_account_id, message_id, folder_id, file_name, token_hash, password_hash, expires_at, max_downloads)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, user_id, telegram_account_id, message_id, folder_id, file_name, token_hash, password_hash, expires_at, max_downloads, download_count
	`, link.UserID, link.TelegramAccountID, link.MessageID, link.FolderID, link.FileName, link.TokenHash, link.PasswordHash, link.ExpiresAt, link.MaxDownloads,
	).Scan(&out.ID, &out.UserID, &out.TelegramAccountID, &out.MessageID, &out.FolderID, &out.FileName, &out.TokenHash, &out.PasswordHash, &out.ExpiresAt, &out.MaxDownloads, &out.DownloadCount)
	return &out, err
}

func (r *ShareLinkRepository) GetByTokenHash(ctx context.Context, tokenHash string) (*ShareLink, error) {
	var link ShareLink
	err := r.db.pool.QueryRow(ctx, `
		SELECT id, user_id, telegram_account_id, message_id, folder_id, file_name, token_hash, password_hash, expires_at, max_downloads, download_count
		FROM share_links WHERE token_hash = $1
	`, tokenHash).Scan(&link.ID, &link.UserID, &link.TelegramAccountID, &link.MessageID, &link.FolderID, &link.FileName, &link.TokenHash, &link.PasswordHash, &link.ExpiresAt, &link.MaxDownloads, &link.DownloadCount)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrShareLinkNotFound
	}
	return &link, err
}

func (r *ShareLinkRepository) IncrementDownload(ctx context.Context, id uuid.UUID) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE share_links SET download_count = download_count + 1 WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrShareLinkNotFound
	}
	return nil
}

func (r *ShareLinkRepository) ListForUser(ctx context.Context, userID uuid.UUID) ([]ShareLink, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, user_id, telegram_account_id, message_id, folder_id, file_name, token_hash, password_hash, expires_at, max_downloads, download_count
		FROM share_links WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []ShareLink
	for rows.Next() {
		var link ShareLink
		if err := rows.Scan(&link.ID, &link.UserID, &link.TelegramAccountID, &link.MessageID, &link.FolderID, &link.FileName, &link.TokenHash, &link.PasswordHash, &link.ExpiresAt, &link.MaxDownloads, &link.DownloadCount); err != nil {
			return nil, err
		}
		list = append(list, link)
	}
	return list, rows.Err()
}

func (r *ShareLinkRepository) Delete(ctx context.Context, userID, id uuid.UUID) error {
	tag, err := r.db.pool.Exec(ctx, `DELETE FROM share_links WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrShareLinkNotFound
	}
	return nil
}
