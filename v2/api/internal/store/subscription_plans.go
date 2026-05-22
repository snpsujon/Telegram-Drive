package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"
)

var ErrPlanNotFound = errors.New("subscription plan not found")
var ErrPlanSlugTaken = errors.New("plan slug already exists")
var ErrPlanInUse = errors.New("plan is assigned to users")
var ErrInvalidPlanSlug = errors.New("invalid plan slug")

var planSlugRe = regexp.MustCompile(`^[a-z][a-z0-9_-]{0,31}$`)

type SubscriptionPlan struct {
	Slug                string    `json:"slug"`
	DisplayName         string    `json:"display_name"`
	Description         string    `json:"description"`
	PriceUSDCents       int       `json:"price_usd_cents"`
	PriceBDTCents       int       `json:"price_bdt_cents"`
	MaxTelegramAccounts int       `json:"max_telegram_accounts"`
	Features            []string  `json:"features"`
	SortOrder           int       `json:"sort_order"`
	Enabled             bool      `json:"enabled"`
	Highlighted         bool      `json:"highlighted"`
	IsDefault           bool      `json:"is_default"`
}

type SubscriptionPlanRepository struct {
	db *DB
}

func NewSubscriptionPlanRepository(db *DB) *SubscriptionPlanRepository {
	return &SubscriptionPlanRepository{db: db}
}

func NormalizePlanSlug(slug string) (string, error) {
	slug = strings.ToLower(strings.TrimSpace(slug))
	if !planSlugRe.MatchString(slug) {
		return "", ErrInvalidPlanSlug
	}
	return slug, nil
}

func (r *SubscriptionPlanRepository) List(ctx context.Context, activeOnly bool) ([]SubscriptionPlan, error) {
	q := `
		SELECT slug, display_name, description, price_usd_cents, price_bdt_cents,
			max_telegram_accounts, features, sort_order, enabled, highlighted, is_default
		FROM subscription_plans`
	if activeOnly {
		q += ` WHERE enabled = true`
	}
	q += ` ORDER BY sort_order ASC, slug ASC`

	rows, err := r.db.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanPlans(rows)
}

func (r *SubscriptionPlanRepository) GetBySlug(ctx context.Context, slug string) (*SubscriptionPlan, error) {
	slug = strings.ToLower(strings.TrimSpace(slug))
	var p SubscriptionPlan
	var raw []byte
	err := r.db.pool.QueryRow(ctx, `
		SELECT slug, display_name, description, price_usd_cents, price_bdt_cents,
			max_telegram_accounts, features, sort_order, enabled, highlighted, is_default
		FROM subscription_plans WHERE slug = $1
	`, slug).Scan(
		&p.Slug, &p.DisplayName, &p.Description, &p.PriceUSDCents, &p.PriceBDTCents,
		&p.MaxTelegramAccounts, &raw, &p.SortOrder, &p.Enabled, &p.Highlighted, &p.IsDefault,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrPlanNotFound
	}
	if err != nil {
		return nil, err
	}
	p.Features = decodeFeatures(raw)
	return &p, nil
}

func (r *SubscriptionPlanRepository) GetDefaultSlug(ctx context.Context) (string, error) {
	var slug string
	err := r.db.pool.QueryRow(ctx, `
		SELECT slug FROM subscription_plans
		WHERE is_default = true AND enabled = true
		ORDER BY sort_order LIMIT 1
	`).Scan(&slug)
	if errors.Is(err, pgx.ErrNoRows) {
		return "free", nil
	}
	return slug, err
}

func (r *SubscriptionPlanRepository) Create(ctx context.Context, p SubscriptionPlan) error {
	slug, err := NormalizePlanSlug(p.Slug)
	if err != nil {
		return err
	}
	p.Slug = slug
	raw, err := json.Marshal(p.Features)
	if err != nil {
		return err
	}
	tx, err := r.db.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if p.IsDefault {
		if _, err := tx.Exec(ctx, `UPDATE subscription_plans SET is_default = false`); err != nil {
			return err
		}
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO subscription_plans (
			slug, display_name, description, price_usd_cents, price_bdt_cents,
			max_telegram_accounts, features, sort_order, enabled, highlighted, is_default
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
	`, p.Slug, p.DisplayName, p.Description, p.PriceUSDCents, p.PriceBDTCents,
		p.MaxTelegramAccounts, raw, p.SortOrder, p.Enabled, p.Highlighted, p.IsDefault)
	if err != nil {
		if strings.Contains(err.Error(), "subscription_plans_pkey") {
			return ErrPlanSlugTaken
		}
		return err
	}
	return tx.Commit(ctx)
}

func (r *SubscriptionPlanRepository) Update(ctx context.Context, slug string, p SubscriptionPlan) error {
	slug = strings.ToLower(strings.TrimSpace(slug))
	raw, err := json.Marshal(p.Features)
	if err != nil {
		return err
	}
	tx, err := r.db.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if p.IsDefault {
		if _, err := tx.Exec(ctx, `UPDATE subscription_plans SET is_default = false`); err != nil {
			return err
		}
	}
	tag, err := tx.Exec(ctx, `
		UPDATE subscription_plans SET
			display_name = $2,
			description = $3,
			price_usd_cents = $4,
			price_bdt_cents = $5,
			max_telegram_accounts = $6,
			features = $7,
			sort_order = $8,
			enabled = $9,
			highlighted = $10,
			is_default = $11,
			updated_at = NOW()
		WHERE slug = $1
	`, slug, p.DisplayName, p.Description, p.PriceUSDCents, p.PriceBDTCents,
		p.MaxTelegramAccounts, raw, p.SortOrder, p.Enabled, p.Highlighted, p.IsDefault)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrPlanNotFound
	}
	return tx.Commit(ctx)
}

func (r *SubscriptionPlanRepository) Delete(ctx context.Context, slug string) error {
	slug = strings.ToLower(strings.TrimSpace(slug))
	var n int
	if err := r.db.pool.QueryRow(ctx, `SELECT COUNT(*)::int FROM users WHERE plan = $1`, slug).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return ErrPlanInUse
	}
	p, err := r.GetBySlug(ctx, slug)
	if err != nil {
		return err
	}
	if p.IsDefault {
		return fmt.Errorf("cannot delete the default plan")
	}
	tag, err := r.db.pool.Exec(ctx, `DELETE FROM subscription_plans WHERE slug = $1`, slug)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrPlanNotFound
	}
	return nil
}

func (r *SubscriptionPlanRepository) SlugsExist(ctx context.Context, slug string) (bool, error) {
	var ok bool
	err := r.db.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM subscription_plans WHERE slug = $1)`, slug).Scan(&ok)
	return ok, err
}

func scanPlans(rows pgx.Rows) ([]SubscriptionPlan, error) {
	var list []SubscriptionPlan
	for rows.Next() {
		var p SubscriptionPlan
		var raw []byte
		if err := rows.Scan(
			&p.Slug, &p.DisplayName, &p.Description, &p.PriceUSDCents, &p.PriceBDTCents,
			&p.MaxTelegramAccounts, &raw, &p.SortOrder, &p.Enabled, &p.Highlighted, &p.IsDefault,
		); err != nil {
			return nil, err
		}
		p.Features = decodeFeatures(raw)
		list = append(list, p)
	}
	return list, rows.Err()
}

func decodeFeatures(raw []byte) []string {
	if len(raw) == 0 {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal(raw, &out); err != nil {
		return []string{}
	}
	return out
}
