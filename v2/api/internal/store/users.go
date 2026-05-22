package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var ErrUserNotFound = errors.New("user not found")
var ErrEmailTaken = errors.New("email already registered")
var ErrUserSuspended = errors.New("user suspended")

type User struct {
	ID                      uuid.UUID
	Email                   string
	PasswordHash            string
	Plan                    string
	Role                    string
	TgAccountLimitOverride  *int
	SuspendedAt             *time.Time
	CreatedAt               time.Time
}

type UserListFilter struct {
	Search   string // email contains
	Plan     string // exact slug, empty = any
	Status   string // active | suspended | all
	Role     string // role slug, empty = any
	Page     int
	PerPage  int
}

type UserListResult struct {
	Users      []UserListItem `json:"users"`
	Total      int            `json:"total"`
	Page       int            `json:"page"`
	PerPage    int            `json:"per_page"`
	TotalPages int            `json:"total_pages"`
}

const userSelectCols = `id, email, password_hash, plan, role, tg_account_limit_override, suspended_at, created_at`

type UserRepository struct {
	db *DB
}

func NewUserRepository(db *DB) *UserRepository {
	return &UserRepository{db: db}
}

func (r *UserRepository) Create(ctx context.Context, email, passwordHash string) (*User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	var u User
	err := r.db.pool.QueryRow(ctx, `
		INSERT INTO users (email, password_hash)
		VALUES ($1, $2)
		RETURNING ` + userSelectCols + `
	`, email, passwordHash).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.Plan, &u.Role, &u.TgAccountLimitOverride, &u.SuspendedAt, &u.CreatedAt,
	)
	if err != nil {
		if strings.Contains(err.Error(), "users_email_unique") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	return &u, nil
}

func (r *UserRepository) GetByEmail(ctx context.Context, email string) (*User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	var u User
	err := r.db.pool.QueryRow(ctx, `
		SELECT ` + userSelectCols + ` FROM users WHERE email = $1
	`, email).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.Plan, &u.Role, &u.TgAccountLimitOverride, &u.SuspendedAt, &u.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

type UserListItem struct {
	ID                      uuid.UUID  `json:"id"`
	Email                   string     `json:"email"`
	Plan                    string     `json:"plan"`
	Role                    string     `json:"role"`
	Suspended               bool       `json:"suspended"`
	TgAccounts              int        `json:"tg_account_count"`
	TgAccountLimit          int        `json:"tg_account_limit"`
	TgAccountLimitOverride  *int       `json:"tg_account_limit_override,omitempty"`
	PlanTgLimit             int        `json:"plan_tg_limit"`
	CreatedAt               time.Time  `json:"created_at"`
}

func (r *UserRepository) ListPaginated(ctx context.Context, f UserListFilter) (UserListResult, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.PerPage < 1 {
		f.PerPage = 20
	}
	if f.PerPage > 100 {
		f.PerPage = 100
	}
	f.Search = strings.TrimSpace(strings.ToLower(f.Search))
	f.Plan = strings.TrimSpace(strings.ToLower(f.Plan))
	f.Status = strings.TrimSpace(strings.ToLower(f.Status))
	f.Role = strings.TrimSpace(strings.ToLower(f.Role))

	var conds []string
	var args []any
	n := 1

	if f.Search != "" {
		conds = append(conds, fmt.Sprintf("LOWER(u.email) LIKE $%d", n))
		args = append(args, "%"+f.Search+"%")
		n++
	}
	if f.Plan != "" && f.Plan != "all" {
		conds = append(conds, fmt.Sprintf("u.plan = $%d", n))
		args = append(args, f.Plan)
		n++
	}
	if f.Status == "active" {
		conds = append(conds, "u.suspended_at IS NULL")
	} else if f.Status == "suspended" {
		conds = append(conds, "u.suspended_at IS NOT NULL")
	}
	if f.Role != "" && f.Role != "all" {
		conds = append(conds, fmt.Sprintf("u.role = $%d", n))
		args = append(args, f.Role)
		n++
	}

	where := ""
	if len(conds) > 0 {
		where = "WHERE " + strings.Join(conds, " AND ")
	}

	var total int
	countQ := `SELECT COUNT(*)::int FROM users u ` + where
	if err := r.db.pool.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return UserListResult{}, err
	}

	offset := (f.Page - 1) * f.PerPage
	listArgs := append(args, f.PerPage, offset)
	limitParam := n
	offsetParam := n + 1

	rows, err := r.db.pool.Query(ctx, fmt.Sprintf(`
		SELECT u.id, u.email, u.plan, u.role, (u.suspended_at IS NOT NULL), u.created_at,
			u.tg_account_limit_override,
			(SELECT COUNT(*)::int FROM telegram_accounts t WHERE t.user_id = u.id),
			COALESCE(sp.max_telegram_accounts, 1)
		FROM users u
		LEFT JOIN subscription_plans sp ON sp.slug = u.plan
		%s
		ORDER BY u.created_at DESC
		LIMIT $%d OFFSET $%d`, where, limitParam, offsetParam), listArgs...)
	if err != nil {
		return UserListResult{}, err
	}
	defer rows.Close()

	var list []UserListItem
	for rows.Next() {
		var u UserListItem
		var override *int
		if err := rows.Scan(
			&u.ID, &u.Email, &u.Plan, &u.Role, &u.Suspended, &u.CreatedAt,
			&override, &u.TgAccounts, &u.PlanTgLimit,
		); err != nil {
			return UserListResult{}, err
		}
		u.TgAccountLimitOverride = override
		if override != nil && *override > 0 {
			u.TgAccountLimit = *override
		} else {
			u.TgAccountLimit = u.PlanTgLimit
		}
		list = append(list, u)
	}
	if err := rows.Err(); err != nil {
		return UserListResult{}, err
	}

	totalPages := total / f.PerPage
	if total%f.PerPage != 0 {
		totalPages++
	}
	if totalPages < 1 {
		totalPages = 1
	}

	return UserListResult{
		Users:      list,
		Total:      total,
		Page:       f.Page,
		PerPage:    f.PerPage,
		TotalPages: totalPages,
	}, nil
}

func (r *UserRepository) SetTgAccountLimitOverride(ctx context.Context, id uuid.UUID, limit *int) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET tg_account_limit_override = $2, updated_at = NOW() WHERE id = $1
	`, id, limit)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) UpdatePlan(ctx context.Context, id uuid.UUID, plan string) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET plan = $2, updated_at = NOW() WHERE id = $1`, id, plan)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) SetSuspended(ctx context.Context, id uuid.UUID, suspend bool) error {
	var q string
	if suspend {
		q = `UPDATE users SET suspended_at = NOW(), updated_at = NOW() WHERE id = $1`
	} else {
		q = `UPDATE users SET suspended_at = NULL, updated_at = NOW() WHERE id = $1`
	}
	tag, err := r.db.pool.Exec(ctx, q, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) Count(ctx context.Context) (int, error) {
	var n int
	err := r.db.pool.QueryRow(ctx, `SELECT COUNT(*)::int FROM users`).Scan(&n)
	return n, err
}

func (r *UserRepository) UpdateEmail(ctx context.Context, id uuid.UUID, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET email = $2, updated_at = NOW() WHERE id = $1
	`, id, email)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return ErrEmailTaken
		}
		if strings.Contains(err.Error(), "users_email_unique") {
			return ErrEmailTaken
		}
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) UpdatePasswordHash(ctx context.Context, id uuid.UUID, passwordHash string) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1
	`, id, passwordHash)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) GetByID(ctx context.Context, id uuid.UUID) (*User, error) {
	var u User
	err := r.db.pool.QueryRow(ctx, `
		SELECT `+userSelectCols+` FROM users WHERE id = $1
	`, id).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.Plan, &u.Role, &u.TgAccountLimitOverride, &u.SuspendedAt, &u.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}
