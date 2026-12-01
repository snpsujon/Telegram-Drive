package telegram

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/gotd/td/tgerr"
)

// ErrRateLimited is returned when Telegram FLOOD_WAIT exceeds the auto-wait budget.
var ErrRateLimited = errors.New("telegram rate limit")

// FloodWaitError carries required wait seconds for API/UI (FLOOD_WAIT_N format).
type FloodWaitError struct {
	Seconds int
	Inner   error
}

func (e *FloodWaitError) Error() string {
	if e.Seconds > 0 {
		return fmt.Sprintf("FLOOD_WAIT_%d", e.Seconds)
	}
	return "telegram rate limit"
}

func (e *FloodWaitError) Unwrap() error { return e.Inner }

var (
	maxAutoFloodWait time.Duration = 60 * time.Second
	maxFloodRetries  int           = 5
	rpcThrottleDelay time.Duration = 350 * time.Millisecond
	floodConfigOnce  sync.Once
)

func loadFloodConfig() {
	floodConfigOnce.Do(func() {
		if s := os.Getenv("TELEGRAM_MAX_FLOOD_WAIT_SEC"); s != "" {
			if n, err := strconv.Atoi(s); err == nil && n > 0 {
				maxAutoFloodWait = time.Duration(n) * time.Second
			}
		}
		if s := os.Getenv("TELEGRAM_FLOOD_MAX_RETRIES"); s != "" {
			if n, err := strconv.Atoi(s); err == nil && n > 0 {
				maxFloodRetries = n
			}
		}
		if s := os.Getenv("TELEGRAM_RPC_THROTTLE_MS"); s != "" {
			if n, err := strconv.Atoi(s); err == nil && n >= 0 {
				rpcThrottleDelay = time.Duration(n) * time.Millisecond
			}
		}
	})
}

// FloodWaitSeconds extracts wait seconds from a Telegram RPC or mapped error.
func FloodWaitSeconds(err error) (int, bool) {
	if err == nil {
		return 0, false
	}
	var fw *FloodWaitError
	if errors.As(err, &fw) && fw.Seconds > 0 {
		return fw.Seconds, true
	}
	if d, ok := tgerr.AsFloodWait(err); ok {
		sec := int(d.Seconds())
		if sec < 1 {
			sec = 1
		}
		return sec, true
	}
	return 0, false
}

// IsFloodWait reports rate-limit errors (typed or raw RPC).
func IsFloodWait(err error) bool {
	_, ok := FloodWaitSeconds(err)
	return ok
}

// ThrottleRPC pauses between bulk Telegram calls to reduce FLOOD_WAIT risk.
func ThrottleRPC(ctx context.Context) error {
	loadFloodConfig()
	if rpcThrottleDelay <= 0 {
		return nil
	}
	t := time.NewTimer(rpcThrottleDelay)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// Invoke runs fn with automatic FLOOD_WAIT sleep-and-retry (capped by TELEGRAM_MAX_FLOOD_WAIT_SEC).
func Invoke(ctx context.Context, fn func() error) error {
	loadFloodConfig()
	var lastErr error
	for attempt := 0; attempt < maxFloodRetries; attempt++ {
		lastErr = fn()
		if lastErr == nil {
			return nil
		}
		wait, ok := tgerr.AsFloodWait(lastErr)
		if !ok {
			return MapError(lastErr)
		}
		sec := int(wait.Seconds())
		if sec < 1 {
			sec = 1
		}
		if wait > maxAutoFloodWait {
			return &FloodWaitError{Seconds: sec, Inner: lastErr}
		}
		retried, err := tgerr.FloodWait(ctx, lastErr)
		if err != nil {
			return MapError(err)
		}
		if !retried {
			return MapError(lastErr)
		}
	}
	if sec, ok := FloodWaitSeconds(lastErr); ok {
		return &FloodWaitError{Seconds: sec, Inner: lastErr}
	}
	return fmt.Errorf("telegram: too many flood wait retries: %w", lastErr)
}

// InvokeResult is Invoke for RPC calls that return a value.
func InvokeResult[T any](ctx context.Context, fn func() (T, error)) (T, error) {
	var v T
	err := Invoke(ctx, func() error {
		var inner error
		v, inner = fn()
		return inner
	})
	return v, err
}

// MapError normalizes Telegram errors; flood waits become FloodWaitError with seconds.
func MapError(err error) error {
	if err == nil {
		return nil
	}
	if _, ok := err.(*FloodWaitError); ok {
		return err
	}
	if sec, ok := FloodWaitSeconds(err); ok {
		return &FloodWaitError{Seconds: sec, Inner: err}
	}
	return err
}

// isBenignRPC returns true when Telegram reports success/no-op for an optional follow-up call.
func isBenignRPC(err error, types ...string) bool {
	if err == nil {
		return true
	}
	return tgerr.Is(err, types...)
}
