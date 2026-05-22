package store

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type AdminAuditRepository struct {
	db *DB
}

func NewAdminAuditRepository(db *DB) *AdminAuditRepository {
	return &AdminAuditRepository{db: db}
}

func (r *AdminAuditRepository) Log(ctx context.Context, action string, targetUserID *uuid.UUID, adminLabel string, metadata map[string]any) error {
	var meta []byte
	if metadata != nil {
		var err error
		meta, err = json.Marshal(metadata)
		if err != nil {
			return err
		}
	}
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO admin_audit_log (action, target_user_id, admin_label, metadata)
		VALUES ($1, $2, $3, $4)`,
		action, targetUserID, adminLabel, meta)
	return err
}

type AuditEntry struct {
	ID           string         `json:"id"`
	Action       string         `json:"action"`
	TargetUserID *string        `json:"target_user_id,omitempty"`
	AdminLabel   string         `json:"admin_label"`
	Metadata     map[string]any `json:"metadata,omitempty"`
	CreatedAt    string         `json:"created_at"`
}

func (r *AdminAuditRepository) ListRecent(ctx context.Context, limit int) ([]AuditEntry, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, action, target_user_id::text, admin_label, metadata, created_at
		FROM admin_audit_log ORDER BY created_at DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []AuditEntry
	for rows.Next() {
		var e AuditEntry
		var target *string
		var meta []byte
		var created time.Time
		if err := rows.Scan(&e.ID, &e.Action, &target, &e.AdminLabel, &meta, &created); err != nil {
			return nil, err
		}
		e.TargetUserID = target
		if len(meta) > 0 {
			_ = json.Unmarshal(meta, &e.Metadata)
		}
		e.CreatedAt = created.UTC().Format(time.RFC3339)
		list = append(list, e)
	}
	return list, rows.Err()
}
