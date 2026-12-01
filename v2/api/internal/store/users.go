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
	TgAccountLimitOverride      *int
	BandwidthGBMonthOverride  *int
	GoogleID                  *string
	EmailVerifiedAt         *time.Time
	TOTPEnabled             bool
	SuspendedAt             *time.Time
	CreatedAt               time.Time
	BytesUploadedMonth      int64
	BytesDownloadedMonth    int64
	UsageMonth              string
}

type UserListFilter struct {
	Search   string // email contains
	Plan     string // exact slug, empty = any
	Status   string // active | suspended | all
	Role     string // role slug, empty = any
	Verified string // verified | unverified | all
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

const userSelectCols = `id, email, password_hash, plan, role, tg_account_limit_override, bandwidth_gb_month_override, email_verified_at, totp_enabled, suspended_at, created_at, bytes_uploaded_month, bytes_downloaded_month, usage_month, google_id`

type UserRepository struct {
	db *DB
}

func NewUserRepository(db *DB) *UserRepository {
	return &UserRepository{db: db}
}

func scanUser(row interface {
	Scan(dest ...any) error
}) (*User, error) {
	var u User
	err := row.Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.Plan, &u.Role, &u.TgAccountLimitOverride, &u.BandwidthGBMonthOverride,
		&u.EmailVerifiedAt, &u.TOTPEnabled, &u.SuspendedAt, &u.CreatedAt,
		&u.BytesUploadedMonth, &u.BytesDownloadedMonth, &u.UsageMonth, &u.GoogleID,
	)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (u *User) EmailVerified() bool {
	return u.EmailVerifiedAt != nil
}

func (r *UserRepository) Create(ctx context.Context, email, passwordHash string) (*User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	row := r.db.pool.QueryRow(ctx, `
		INSERT INTO users (email, password_hash)
		VALUES ($1, $2)
		RETURNING `+userSelectCols, email, passwordHash)
	u, err := scanUser(row)
	if err != nil {
		if strings.Contains(err.Error(), "users_email_unique") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	return u, nil
}

func (r *UserRepository) GetByGoogleID(ctx context.Context, googleID string) (*User, error) {
	row := r.db.pool.QueryRow(ctx, `SELECT `+userSelectCols+` FROM users WHERE google_id = $1`, googleID)
	u, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

// FindOrCreateGoogleUser links Google to an existing email account or creates a new one.
func (r *UserRepository) FindOrCreateGoogleUser(ctx context.Context, googleID, email string) (*User, error) {
	if u, err := r.GetByGoogleID(ctx, googleID); err == nil {
		return u, nil
	} else if !errors.Is(err, ErrUserNotFound) {
		return nil, err
	}

	existing, err := r.GetByEmail(ctx, email)
	if err == nil {
		if existing.GoogleID != nil && *existing.GoogleID != googleID {
			return nil, ErrEmailTaken
		}
		if existing.GoogleID == nil {
			_, err = r.db.pool.Exec(ctx, `
				UPDATE users SET google_id = $2, email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
				WHERE id = $1`, existing.ID, googleID)
			if err != nil {
				return nil, err
			}
		}
		return r.GetByID(ctx, existing.ID)
	}
	if !errors.Is(err, ErrUserNotFound) {
		return nil, err
	}

	row := r.db.pool.QueryRow(ctx, `
		INSERT INTO users (email, password_hash, google_id, email_verified_at)
		VALUES ($1, NULL, $2, NOW())
		RETURNING `+userSelectCols, email, googleID)
	return scanUser(row)
}

func (r *UserRepository) GetByEmail(ctx context.Context, email string) (*User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	row := r.db.pool.QueryRow(ctx, `SELECT `+userSelectCols+` FROM users WHERE email = $1`, email)
	u, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

type UserListItem struct {
	ID                         uuid.UUID `json:"id"`
	Email                      string    `json:"email"`
	Plan                       string    `json:"plan"`
	Role                       string    `json:"role"`
	Suspended                  bool      `json:"suspended"`
	EmailVerified              bool       `json:"email_verified"`
	EmailVerifiedAt            *time.Time `json:"email_verified_at,omitempty"`
	GoogleLinked               bool       `json:"google_linked"`
	HasPassword                bool       `json:"has_password"`
	TOTPEnabled                bool       `json:"totp_enabled"`
	TgAccounts                 int       `json:"tg_account_count"`
	TgAccountLimit             int       `json:"tg_account_limit"`
	TgAccountLimitOverride     *int      `json:"tg_account_limit_override,omitempty"`
	PlanTgLimit                int       `json:"plan_tg_limit"`
	BytesUploadedMonth         int64     `json:"bytes_uploaded_month"`
	BytesDownloadedMonth       int64     `json:"bytes_downloaded_month"`
	UsageMonth                 string    `json:"usage_month,omitempty"`
	BandwidthGBMonth           int       `json:"bandwidth_gb_month"`
	BandwidthGBMonthOverride   *int      `json:"bandwidth_gb_month_override,omitempty"`
	PlanBandwidthGBMonth       int       `json:"plan_bandwidth_gb_month"`
	CreatedAt                  time.Time `json:"created_at"`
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
	f.Verified = strings.TrimSpace(strings.ToLower(f.Verified))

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
	if f.Verified == "verified" {
		conds = append(conds, "u.email_verified_at IS NOT NULL")
	} else if f.Verified == "unverified" {
		conds = append(conds, "u.email_verified_at IS NULL")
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
			COALESCE(sp.max_telegram_accounts, 1),
			u.bytes_uploaded_month, u.bytes_downloaded_month, COALESCE(u.usage_month, ''),
			u.bandwidth_gb_month_override,
			COALESCE(sp.max_bandwidth_gb_month, 10),
			u.email_verified_at, (u.google_id IS NOT NULL),
			(u.password_hash IS NOT NULL AND u.password_hash <> ''), u.totp_enabled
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
		var tgOverride, bwOverride *int
		if err := rows.Scan(
			&u.ID, &u.Email, &u.Plan, &u.Role, &u.Suspended, &u.CreatedAt,
			&tgOverride, &u.TgAccounts, &u.PlanTgLimit,
			&u.BytesUploadedMonth, &u.BytesDownloadedMonth, &u.UsageMonth,
			&bwOverride, &u.PlanBandwidthGBMonth,
			&u.EmailVerifiedAt, &u.GoogleLinked, &u.HasPassword, &u.TOTPEnabled,
		); err != nil {
			return UserListResult{}, err
		}
		u.EmailVerified = u.EmailVerifiedAt != nil
		u.TgAccountLimitOverride = tgOverride
		if tgOverride != nil && *tgOverride > 0 {
			u.TgAccountLimit = *tgOverride
		} else {
			u.TgAccountLimit = u.PlanTgLimit
		}
		u.BandwidthGBMonthOverride = bwOverride
		if bwOverride != nil {
			u.BandwidthGBMonth = *bwOverride
		} else {
			u.BandwidthGBMonth = u.PlanBandwidthGBMonth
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

func (r *UserRepository) SetBandwidthGBMonthOverride(ctx context.Context, id uuid.UUID, limitGB *int) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET bandwidth_gb_month_override = $2, updated_at = NOW() WHERE id = $1
	`, id, limitGB)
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
	row := r.db.pool.QueryRow(ctx, `SELECT `+userSelectCols+` FROM users WHERE id = $1`, id)
	u, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *UserRepository) SetEmailVerified(ctx context.Context, id uuid.UUID) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

// SetEmailVerifiedState marks a user's email verified (keeping an existing timestamp) or clears it.
func (r *UserRepository) SetEmailVerifiedState(ctx context.Context, id uuid.UUID, verified bool) error {
	q := `UPDATE users SET email_verified_at = NULL, updated_at = NOW() WHERE id = $1`
	if verified {
		q = `UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW() WHERE id = $1`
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

func (r *UserRepository) UpdateRole(ctx context.Context, id uuid.UUID, role string) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET role = $2, updated_at = NOW() WHERE id = $1`, id, role)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) AddUsageBytes(ctx context.Context, id uuid.UUID, uploaded, downloaded int64) error {
	month := time.Now().UTC().Format("2006-01")
	_, err := r.db.pool.Exec(ctx, `
		UPDATE users SET
			usage_month = $2,
			bytes_uploaded_month = CASE WHEN usage_month = $2 THEN bytes_uploaded_month + $3 ELSE $3 END,
			bytes_downloaded_month = CASE WHEN usage_month = $2 THEN bytes_downloaded_month + $4 ELSE $4 END,
			updated_at = NOW()
		WHERE id = $1
	`, id, month, uploaded, downloaded)
	return err
}

type UsageSummary struct {
	Plan                  string `json:"plan"`
	BytesUploadedMonth    int64  `json:"bytes_uploaded_month"`
	BytesDownloadedMonth  int64  `json:"bytes_downloaded_month"`
	MaxBandwidthGBMonth   int    `json:"max_bandwidth_gb_month"`
	MaxTelegramAccounts   int    `json:"max_telegram_accounts"`
	UsageMonth            string `json:"usage_month"`
}

func (r *UserRepository) GetUsageSummary(ctx context.Context, id uuid.UUID) (*UsageSummary, error) {
	var s UsageSummary
	err := r.db.pool.QueryRow(ctx, `
		SELECT u.plan, u.bytes_uploaded_month, u.bytes_downloaded_month, COALESCE(u.usage_month,''),
			COALESCE(u.bandwidth_gb_month_override, sp.max_bandwidth_gb_month, 10),
			COALESCE(sp.max_telegram_accounts, 1)
		FROM users u
		LEFT JOIN subscription_plans sp ON sp.slug = u.plan
		WHERE u.id = $1
	`, id).Scan(&s.Plan, &s.BytesUploadedMonth, &s.BytesDownloadedMonth, &s.UsageMonth, &s.MaxBandwidthGBMonth, &s.MaxTelegramAccounts)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrUserNotFound
	}
	return &s, err
}

func (r *UserRepository) SetTOTPSecret(ctx context.Context, id uuid.UUID, secretEncrypted []byte, enabled bool) error {
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE users SET totp_secret_encrypted = $2, totp_enabled = $3, updated_at = NOW() WHERE id = $1
	`, id, secretEncrypted, enabled)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *UserRepository) GetTOTPSecretEncrypted(ctx context.Context, id uuid.UUID) ([]byte, bool, error) {
	var blob []byte
	var enabled bool
	err := r.db.pool.QueryRow(ctx, `
		SELECT totp_secret_encrypted, totp_enabled FROM users WHERE id = $1`, id).Scan(&blob, &enabled)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, ErrUserNotFound
	}
	if err != nil {
		return nil, false, err
	}
	return blob, enabled, nil
}
