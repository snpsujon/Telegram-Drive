package telegram

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gotd/td/session"
	"github.com/gotd/td/telegram"
	"github.com/gotd/td/telegram/dcs"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
	"golang.org/x/net/proxy"
)

// ErrTelegramUnreachable means the gotd client never finished connecting to a
// Telegram data center (network block, firewall, or a dead proxy).
var ErrTelegramUnreachable = errors.New("could not connect to Telegram")

// ErrInvalidAPICredentials means Telegram rejected the account's api_id/api_hash.
var ErrInvalidAPICredentials = errors.New("Telegram rejected this account's API ID / API hash (API_ID_INVALID); check them at my.telegram.org")

var errConnectTimeout = errors.New("telegram connect timeout")

// connectTimeout bounds how long we wait for the MTProto session to become
// ready before the callback runs. gotd otherwise retries forever (until the
// outer deadline), which surfaced as a bare "context deadline exceeded".
func connectTimeout() time.Duration {
	if s := os.Getenv("TELEGRAM_CONNECT_TIMEOUT_SEC"); s != "" {
		if n, err := strconv.Atoi(s); err == nil && n > 0 {
			return time.Duration(n) * time.Second
		}
	}
	return 30 * time.Second
}

// connErrRecorder keeps the last error gotd logged while (re)connecting, so a
// connect timeout can say why it never got ready.
type connErrRecorder struct {
	mu   sync.Mutex
	last error
}

func (r *connErrRecorder) set(err error) {
	r.mu.Lock()
	r.last = err
	r.mu.Unlock()
}

func (r *connErrRecorder) get() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.last
}

type recordCore struct {
	zapcore.LevelEnabler
	rec    *connErrRecorder
	fields []zapcore.Field
}

func (c *recordCore) With(fs []zapcore.Field) zapcore.Core {
	merged := make([]zapcore.Field, 0, len(c.fields)+len(fs))
	merged = append(merged, c.fields...)
	merged = append(merged, fs...)
	return &recordCore{LevelEnabler: c.LevelEnabler, rec: c.rec, fields: merged}
}

func (c *recordCore) Check(e zapcore.Entry, ce *zapcore.CheckedEntry) *zapcore.CheckedEntry {
	if c.Enabled(e.Level) {
		return ce.AddCore(e, c)
	}
	return ce
}

func (c *recordCore) Write(_ zapcore.Entry, fs []zapcore.Field) error {
	for _, f := range append(append([]zapcore.Field{}, c.fields...), fs...) {
		if f.Type == zapcore.ErrorType {
			if err, ok := f.Interface.(error); ok && err != nil && !errors.Is(err, context.Canceled) {
				c.rec.set(err)
			}
		}
	}
	return nil
}

func (c *recordCore) Sync() error { return nil }

// newClient builds a gotd client with connection-error capture and optional
// SOCKS5 proxy support (TELEGRAM_PROXY=socks5://[user:pass@]host:port).
func newClient(apiID int, apiHash string, storage session.Storage) (*telegram.Client, *connErrRecorder, error) {
	rec := &connErrRecorder{}
	opts := telegram.Options{
		SessionStorage: storage,
		Logger:         zap.New(&recordCore{LevelEnabler: zapcore.InfoLevel, rec: rec}),
		DialTimeout:    15 * time.Second,
	}

	if raw := strings.TrimSpace(os.Getenv("TELEGRAM_PROXY")); raw != "" {
		u, err := url.Parse(raw)
		if err != nil {
			return nil, nil, fmt.Errorf("invalid TELEGRAM_PROXY: %w", err)
		}
		d, err := proxy.FromURL(u, proxy.Direct)
		if err != nil {
			return nil, nil, fmt.Errorf("invalid TELEGRAM_PROXY: %w", err)
		}
		cd, ok := d.(proxy.ContextDialer)
		if !ok {
			return nil, nil, errors.New("TELEGRAM_PROXY dialer does not support contexts")
		}
		opts.Resolver = dcs.Plain(dcs.PlainOptions{Dial: cd.DialContext})
	}

	return telegram.NewClient(apiID, apiHash, opts), rec, nil
}

// runWithConnectTimeout runs fn once the client is ready. If the client is not
// ready within connectTimeout(), it gives up with a descriptive error instead
// of waiting out the whole operation timeout.
func runWithConnectTimeout(
	ctx context.Context,
	client *telegram.Client,
	rec *connErrRecorder,
	total time.Duration,
	fn func(ctx context.Context) error,
) error {
	connCtx, cancelConn := context.WithCancelCause(ctx)
	defer cancelConn(nil)
	runCtx, cancel := context.WithTimeout(connCtx, total)
	defer cancel()

	wait := connectTimeout()
	var started atomic.Bool
	timer := time.AfterFunc(wait, func() {
		if !started.Load() {
			cancelConn(errConnectTimeout)
		}
	})
	defer timer.Stop()

	err := client.Run(runCtx, func(ctx context.Context) error {
		started.Store(true)
		timer.Stop()
		return fn(ctx)
	})

	if !started.Load() && errors.Is(context.Cause(connCtx), errConnectTimeout) {
		cerr := describeConnectFailure(rec.get(), wait)
		log.Printf("telegram: connect failed after %s: %v (last client error: %v)", wait, cerr, rec.get())
		return cerr
	}
	return err
}

func describeConnectFailure(last error, wait time.Duration) error {
	if last == nil {
		return fmt.Errorf("%w: no response from Telegram servers within %s. This network may be blocking Telegram; set TELEGRAM_PROXY=socks5://host:port for the API", ErrTelegramUnreachable, wait)
	}
	msg := last.Error()
	if strings.Contains(msg, "API_ID_INVALID") || strings.Contains(msg, "API_ID_PUBLISHED_FLOOD") {
		return ErrInvalidAPICredentials
	}
	return fmt.Errorf("%w: %v", ErrTelegramUnreachable, last)
}
