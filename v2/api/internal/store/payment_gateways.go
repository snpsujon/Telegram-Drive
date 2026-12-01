package store

import (
	"context"
	"fmt"
	"time"

	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/payment"

	"github.com/google/uuid"
)

type PaymentGateway struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
	Provider    string `json:"provider"`
	Region      string `json:"region"`
	Enabled     bool   `json:"enabled"`
	Configured  bool   `json:"configured"`
	Sandbox     bool   `json:"sandbox"`
	SortOrder   int    `json:"sort_order"`
	ConfigHint  string `json:"config_hint,omitempty"`
}

type PaymentGatewayRepository struct {
	db *DB
}

func NewPaymentGatewayRepository(db *DB) *PaymentGatewayRepository {
	return &PaymentGatewayRepository{db: db}
}

func (r *PaymentGatewayRepository) List(ctx context.Context) ([]PaymentGateway, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, display_name, provider, region, enabled, configured, sandbox, sort_order, COALESCE(config_hint,'')
		FROM payment_gateways ORDER BY sort_order, id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []PaymentGateway
	for rows.Next() {
		var g PaymentGateway
		if err := rows.Scan(&g.ID, &g.DisplayName, &g.Provider, &g.Region, &g.Enabled, &g.Configured, &g.Sandbox, &g.SortOrder, &g.ConfigHint); err != nil {
			return nil, err
		}
		list = append(list, g)
	}
	return list, rows.Err()
}

func (r *PaymentGatewayRepository) SetEnabled(ctx context.Context, id string, enabled bool) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE payment_gateways SET enabled = $2, updated_at = NOW() WHERE id = $1`, id, enabled)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("gateway not found")
	}
	return nil
}

func (r *PaymentGatewayRepository) GetEncryptedConfig(ctx context.Context, id string) ([]byte, bool, error) {
	var blob []byte
	err := r.db.pool.QueryRow(ctx, `
		SELECT config_encrypted FROM payment_gateways WHERE id = $1`, id).Scan(&blob)
	if err != nil {
		return nil, false, err
	}
	if len(blob) == 0 {
		return nil, false, nil
	}
	return blob, true, nil
}

func (r *PaymentGatewayRepository) SaveEncryptedConfig(ctx context.Context, id string, blob []byte, sandbox bool) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE payment_gateways SET config_encrypted = $2, sandbox = $3, updated_at = NOW() WHERE id = $1`,
		id, blob, sandbox)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("gateway not found")
	}
	return nil
}

func (r *PaymentGatewayRepository) ClearEncryptedConfig(ctx context.Context, id string) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE payment_gateways SET config_encrypted = NULL, configured = false, updated_at = NOW() WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("gateway not found")
	}
	return nil
}

func (r *PaymentGatewayRepository) SetSandbox(ctx context.Context, id string, sandbox bool) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE payment_gateways SET sandbox = $2, updated_at = NOW() WHERE id = $1`, id, sandbox)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("gateway not found")
	}
	return nil
}

// MergeEnvFromDB overlays stored gateway credentials onto env (DB wins over env per gateway).
func (r *PaymentGatewayRepository) MergeEnvFromDB(ctx context.Context, base payment.EnvConfig, encKey []byte) (payment.EnvConfig, error) {
	env := base
	rows, err := r.db.pool.Query(ctx, `
		SELECT id, config_encrypted, sandbox FROM payment_gateways
		WHERE config_encrypted IS NOT NULL AND length(config_encrypted) > 0`)
	if err != nil {
		return env, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var blob []byte
		var sandbox bool
		if err := rows.Scan(&id, &blob, &sandbox); err != nil {
			return env, err
		}
		plain, err := crypto.Decrypt(encKey, blob)
		if err != nil {
			return env, fmt.Errorf("decrypt %s: %w", id, err)
		}
		cfg, err := payment.ParseGatewayDBConfig(plain)
		if err != nil {
			return env, fmt.Errorf("parse %s: %w", id, err)
		}
		if !cfg.Sandbox {
			cfg.Sandbox = sandbox
		}
		payment.ApplyGatewayConfig(id, cfg, &env)
	}
	return env, rows.Err()
}

func (r *PaymentGatewayRepository) LoadGatewayDBConfig(ctx context.Context, id string, encKey []byte) (*payment.GatewayDBConfig, error) {
	blob, ok, err := r.GetEncryptedConfig(ctx, id)
	if err != nil || !ok {
		return nil, err
	}
	plain, err := crypto.Decrypt(encKey, blob)
	if err != nil {
		return nil, err
	}
	cfg, err := payment.ParseGatewayDBConfig(plain)
	if err != nil {
		return nil, err
	}
	return &cfg, nil
}

func (r *PaymentGatewayRepository) SaveGatewayDBConfig(ctx context.Context, id string, cfg payment.GatewayDBConfig, encKey []byte) error {
	raw, err := cfg.Marshal()
	if err != nil {
		return err
	}
	blob, err := crypto.Encrypt(encKey, raw)
	if err != nil {
		return err
	}
	return r.SaveEncryptedConfig(ctx, id, blob, cfg.Sandbox)
}

// ImportEnvCredentials stores .env credentials into DB for gateways that have no DB config yet.
func (r *PaymentGatewayRepository) ImportEnvCredentials(ctx context.Context, env payment.EnvConfig, encKey []byte) (int, error) {
	gateways, err := r.List(ctx)
	if err != nil {
		return 0, err
	}
	imported := 0
	for _, g := range gateways {
		_, has, err := r.GetEncryptedConfig(ctx, g.ID)
		if err != nil || has {
			continue
		}
		cfg := payment.EnvToGatewayConfig(g.ID, env, g.Sandbox)
		if !gatewayHasAnyValue(g.ID, cfg) {
			continue
		}
		if err := r.SaveGatewayDBConfig(ctx, g.ID, cfg, encKey); err != nil {
			return imported, err
		}
		imported++
	}
	return imported, nil
}

func gatewayHasAnyValue(gatewayID string, cfg payment.GatewayDBConfig) bool {
	for _, def := range payment.SchemaForGateway(gatewayID) {
		if cfg.Fields[def.Key] != "" {
			return true
		}
	}
	return false
}

func (r *PaymentGatewayRepository) SyncConfigured(ctx context.Context, configured map[string]bool) error {
	for id, ok := range configured {
		_, err := r.db.pool.Exec(ctx, `
			UPDATE payment_gateways SET configured = $2, updated_at = NOW() WHERE id = $1`, id, ok)
		if err != nil {
			return err
		}
	}
	return nil
}

func (r *PaymentGatewayRepository) Get(ctx context.Context, id string) (PaymentGateway, error) {
	var g PaymentGateway
	err := r.db.pool.QueryRow(ctx, `
		SELECT id, display_name, provider, region, enabled, configured, sandbox, sort_order, COALESCE(config_hint,'')
		FROM payment_gateways WHERE id = $1`, id).Scan(
		&g.ID, &g.DisplayName, &g.Provider, &g.Region, &g.Enabled, &g.Configured, &g.Sandbox, &g.SortOrder, &g.ConfigHint)
	return g, err
}

type PaymentCheckout struct {
	ID          string
	UserID      string
	GatewayID   string
	Plan        string
	AmountCents int
	Currency    string
	ExternalID  string
	Status      string
	CheckoutURL string
	TranID      string
}

type PaymentCheckoutRow struct {
	ID          string `json:"id"`
	UserID      string `json:"user_id"`
	UserEmail   string `json:"user_email,omitempty"`
	GatewayID   string `json:"gateway_id"`
	Plan        string `json:"plan"`
	AmountCents int    `json:"amount_cents"`
	Currency    string `json:"currency"`
	Status      string `json:"status"`
	CheckoutURL string `json:"checkout_url,omitempty"`
	CreatedAt   string `json:"created_at"`
}

func (r *PaymentGatewayRepository) ListCheckouts(ctx context.Context, limit int) ([]PaymentCheckoutRow, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := r.db.pool.Query(ctx, `
		SELECT c.id::text, c.user_id::text, u.email, c.gateway_id, c.plan, c.amount_cents, c.currency,
			c.status, COALESCE(c.checkout_url,''), c.created_at
		FROM payment_checkouts c
		JOIN users u ON u.id = c.user_id
		ORDER BY c.created_at DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []PaymentCheckoutRow
	for rows.Next() {
		var row PaymentCheckoutRow
		var created time.Time
		if err := rows.Scan(&row.ID, &row.UserID, &row.UserEmail, &row.GatewayID, &row.Plan,
			&row.AmountCents, &row.Currency, &row.Status, &row.CheckoutURL, &created); err != nil {
			return nil, err
		}
		row.CreatedAt = created.UTC().Format(time.RFC3339)
		list = append(list, row)
	}
	return list, rows.Err()
}

func (r *PaymentGatewayRepository) CreateCheckout(ctx context.Context, c PaymentCheckout) error {
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO payment_checkouts (id, user_id, gateway_id, plan, amount_cents, currency, external_id, status, checkout_url, tran_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		c.ID, c.UserID, c.GatewayID, c.Plan, c.AmountCents, c.Currency, c.ExternalID, c.Status, c.CheckoutURL, c.TranID)
	return err
}

func (r *PaymentGatewayRepository) CompleteCheckout(ctx context.Context, externalID, tranID string) (userID uuid.UUID, plan string, err error) {
	err = r.db.pool.QueryRow(ctx, `
		UPDATE payment_checkouts SET status = 'paid'
		WHERE status = 'pending' AND (external_id = $1 OR tran_id = $2)
		RETURNING user_id, plan
	`, externalID, tranID).Scan(&userID, &plan)
	return userID, plan, err
}

func (r *PaymentGatewayRepository) MarkCheckoutFailed(ctx context.Context, externalID string) error {
	_, err := r.db.pool.Exec(ctx, `
		UPDATE payment_checkouts SET status = 'failed' WHERE external_id = $1 AND status = 'pending'
	`, externalID)
	return err
}
