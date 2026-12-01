package store

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var ErrTeamNotFound = errors.New("team not found")

type Team struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	OwnerID   uuid.UUID `json:"owner_id"`
	CreatedAt time.Time `json:"created_at"`
}

type TeamMember struct {
	ID           uuid.UUID  `json:"id"`
	TeamID       uuid.UUID  `json:"team_id"`
	UserID       *uuid.UUID `json:"user_id,omitempty"`
	Role         string     `json:"role"`
	InvitedEmail string     `json:"invited_email,omitempty"`
	Status       string     `json:"status"`
	Email        string     `json:"email,omitempty"`
}

type TeamRepository struct {
	db *DB
}

func NewTeamRepository(db *DB) *TeamRepository {
	return &TeamRepository{db: db}
}

func (r *TeamRepository) Create(ctx context.Context, ownerID uuid.UUID, name string) (*Team, error) {
	var t Team
	err := r.db.pool.QueryRow(ctx, `
		INSERT INTO teams (name, owner_id) VALUES ($1, $2)
		RETURNING id, name, owner_id, created_at
	`, name, ownerID).Scan(&t.ID, &t.Name, &t.OwnerID, &t.CreatedAt)
	if err != nil {
		return nil, err
	}
	_, err = r.db.pool.Exec(ctx, `
		INSERT INTO team_members (team_id, user_id, role, status) VALUES ($1, $2, 'owner', 'active')
	`, t.ID, ownerID)
	return &t, err
}

func (r *TeamRepository) ListForUser(ctx context.Context, userID uuid.UUID) ([]Team, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT t.id, t.name, t.owner_id, t.created_at
		FROM teams t
		JOIN team_members m ON m.team_id = t.id
		WHERE m.user_id = $1 AND m.status = 'active'
		ORDER BY t.created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []Team
	for rows.Next() {
		var t Team
		if err := rows.Scan(&t.ID, &t.Name, &t.OwnerID, &t.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, t)
	}
	return list, rows.Err()
}

func (r *TeamRepository) Get(ctx context.Context, teamID, userID uuid.UUID) (*Team, error) {
	var t Team
	err := r.db.pool.QueryRow(ctx, `
		SELECT t.id, t.name, t.owner_id, t.created_at
		FROM teams t
		JOIN team_members m ON m.team_id = t.id AND m.user_id = $2 AND m.status = 'active'
		WHERE t.id = $1
	`, teamID, userID).Scan(&t.ID, &t.Name, &t.OwnerID, &t.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrTeamNotFound
	}
	return &t, err
}

func (r *TeamRepository) ListMembers(ctx context.Context, teamID uuid.UUID) ([]TeamMember, error) {
	rows, err := r.db.pool.Query(ctx, `
		SELECT m.id, m.team_id, m.user_id, m.role, COALESCE(m.invited_email,''), m.status, COALESCE(u.email,'')
		FROM team_members m
		LEFT JOIN users u ON u.id = m.user_id
		WHERE m.team_id = $1 ORDER BY m.created_at
	`, teamID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []TeamMember
	for rows.Next() {
		var m TeamMember
		var uid *uuid.UUID
		if err := rows.Scan(&m.ID, &m.TeamID, &uid, &m.Role, &m.InvitedEmail, &m.Status, &m.Email); err != nil {
			return nil, err
		}
		m.UserID = uid
		if m.Email == "" && m.InvitedEmail != "" {
			m.Email = m.InvitedEmail
		}
		list = append(list, m)
	}
	return list, rows.Err()
}

func (r *TeamRepository) InviteByEmail(ctx context.Context, teamID uuid.UUID, email, role string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	_, err := r.db.pool.Exec(ctx, `
		INSERT INTO team_members (team_id, invited_email, role, status)
		VALUES ($1, $2, $3, 'pending')
		ON CONFLICT (team_id, invited_email) DO NOTHING
	`, teamID, email, role)
	return err
}

func (r *TeamRepository) AcceptPending(ctx context.Context, teamID, userID uuid.UUID, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	tag, err := r.db.pool.Exec(ctx, `
		UPDATE team_members SET user_id = $3, status = 'active', invited_email = NULL
		WHERE team_id = $1 AND status = 'pending' AND LOWER(invited_email) = $2
	`, teamID, email, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	return nil
}

func (r *TeamRepository) AcceptAllPendingForUser(ctx context.Context, userID uuid.UUID, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	_, err := r.db.pool.Exec(ctx, `
		UPDATE team_members SET user_id = $1, status = 'active', invited_email = NULL
		WHERE status = 'pending' AND LOWER(invited_email) = $2
	`, userID, email)
	return err
}

func (r *TeamRepository) IsMember(ctx context.Context, teamID, userID uuid.UUID) (bool, error) {
	var n int
	err := r.db.pool.QueryRow(ctx, `
		SELECT 1 FROM team_members WHERE team_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1
	`, teamID, userID).Scan(&n)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return n == 1, err
}
