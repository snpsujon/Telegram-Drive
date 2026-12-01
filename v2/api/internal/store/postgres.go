package store

import (
	"context"
	"fmt"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type DB struct {
	pool *pgxpool.Pool
}

func NewPostgres(ctx context.Context, databaseURL string) (*DB, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, err
	}
	cfg.MaxConns = 10
	cfg.MinConns = 1

	timeout := 15 * time.Second
	if s := os.Getenv("DATABASE_CONNECT_TIMEOUT"); s != "" {
		if d, err := time.ParseDuration(s); err == nil && d > 0 {
			timeout = d
		}
	}

	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, wrapPostgresErr(databaseURL, err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, wrapPostgresErr(databaseURL, err)
	}
	return &DB{pool: pool}, nil
}

func wrapPostgresErr(databaseURL string, err error) error {
	if err == nil {
		return nil
	}
	host := postgresHost(databaseURL)
	msg := fmt.Sprintf("postgres at %s: %v", host, err)
	if strings.Contains(err.Error(), "deadline exceeded") || strings.Contains(err.Error(), "timeout") {
		msg += "\n  → Remote DB unreachable? Start local Postgres: cd v2/infra && docker compose up -d postgres"
		msg += "\n  → Then set DATABASE_URL=postgres://tgdrive:tgdrive@localhost:5433/telegram_drive_v2?sslmode=disable in v2/.env"
	}
	return fmt.Errorf("%s", msg)
}

func postgresHost(databaseURL string) string {
	u, err := url.Parse(databaseURL)
	if err != nil || u.Host == "" {
		return "(invalid DATABASE_URL)"
	}
	return u.Host
}

func (db *DB) Ping(ctx context.Context) error {
	if db == nil || db.pool == nil {
		return context.Canceled
	}
	return db.pool.Ping(ctx)
}

func (db *DB) Close() {
	if db != nil && db.pool != nil {
		db.pool.Close()
	}
}

func (db *DB) Pool() *pgxpool.Pool {
	if db == nil {
		return nil
	}
	return db.pool
}
