package store

import (
	"context"
	"time"

	"github.com/google/uuid"
)

type TransferLog struct {
	ID                uuid.UUID  `json:"id"`
	TelegramAccountID *uuid.UUID `json:"telegram_account_id,omitempty"`
	Kind              string     `json:"kind"`
	FileName          string     `json:"file_name"`
	Bytes             int64      `json:"bytes"`
	Status            string     `json:"status"`
	CreatedAt         time.Time  `json:"created_at"`
}

type RecentFile struct {
	ID                uuid.UUID `json:"id"`
	TelegramAccountID uuid.UUID `json:"telegram_account_id"`
	AccountLabel      string    `json:"account_label,omitempty"`
	MessageID         int64     `json:"message_id"`
	FolderID          *int64    `json:"folder_id"`
	FileName          string    `json:"file_name"`
	MimeType          string    `json:"mime_type"`
	Size              int64     `json:"size"`
	AccessedAt        time.Time `json:"accessed_at"`
}

type ActivityRepository struct {
	db *DB
}

func NewActivityRepository(db *DB) *ActivityRepository {
	return &ActivityRepository{db: db}
}

func (r *ActivityRepository) LogTransfer(ctx context.Context, userID uuid.UUID, accountID *uuid.UUID, kind, fileName, status string, bytes int64) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO transfer_logs (user_id, telegram_account_id, kind, file_name, bytes, status)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, userID, accountID, kind, fileName, bytes, status)
	return err
}

func (r *ActivityRepository) ListTransfers(ctx context.Context, userID uuid.UUID, limit int) ([]TransferLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, telegram_account_id, kind, file_name, bytes, status, created_at
		FROM transfer_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []TransferLog
	for rows.Next() {
		var t TransferLog
		if err := rows.Scan(&t.ID, &t.TelegramAccountID, &t.Kind, &t.FileName, &t.Bytes, &t.Status, &t.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, t)
	}
	return list, rows.Err()
}

func (r *ActivityRepository) UpsertRecent(ctx context.Context, userID, accountID uuid.UUID, messageID int64, folderID *int64, fileName, mimeType string, size int64) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO recent_files (user_id, telegram_account_id, message_id, folder_id, file_name, mime_type, size, accessed_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
		ON CONFLICT (user_id, telegram_account_id, message_id)
		DO UPDATE SET folder_id = EXCLUDED.folder_id, file_name = EXCLUDED.file_name,
			mime_type = EXCLUDED.mime_type, size = EXCLUDED.size, accessed_at = NOW()
	`, userID, accountID, messageID, folderID, fileName, mimeType, size)
	return err
}

func (r *ActivityRepository) ListRecent(ctx context.Context, userID uuid.UUID, limit int) ([]RecentFile, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	rows, err := r.db.pool.Query(ctx, `
		SELECT rf.id, rf.telegram_account_id, ta.label, rf.message_id, rf.folder_id,
			rf.file_name, rf.mime_type, rf.size, rf.accessed_at
		FROM recent_files rf
		JOIN telegram_accounts ta ON ta.id = rf.telegram_account_id
		WHERE rf.user_id = $1 AND ta.status = 'linked'
		ORDER BY rf.accessed_at DESC LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []RecentFile
	for rows.Next() {
		var rf RecentFile
		if err := rows.Scan(&rf.ID, &rf.TelegramAccountID, &rf.AccountLabel, &rf.MessageID, &rf.FolderID,
			&rf.FileName, &rf.MimeType, &rf.Size, &rf.AccessedAt); err != nil {
			return nil, err
		}
		list = append(list, rf)
	}
	return list, rows.Err()
}
