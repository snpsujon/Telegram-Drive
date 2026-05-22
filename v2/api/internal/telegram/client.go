package telegram

import (
	"context"
	"errors"
	"sync"
	"time"

	"telegram-drive/v2/api/internal/store"

	"github.com/google/uuid"
	"github.com/gotd/td/telegram"
	"github.com/gotd/td/tg"
)

// One Telegram client per linked account at a time (parallel RunLinked breaks sessions).
var accountRunMu sync.Map // uuid.UUID -> *sync.Mutex

func withAccountLock(accountID uuid.UUID) func() {
	v, _ := accountRunMu.LoadOrStore(accountID, &sync.Mutex{})
	mu := v.(*sync.Mutex)
	mu.Lock()
	return mu.Unlock
}

var ErrNotLinked = errors.New("telegram account is not linked")

// RunLinked starts a gotd client using the stored linked session.
func RunLinked(
	ctx context.Context,
	accounts *store.TelegramAccountRepository,
	key []byte,
	accountID, userID uuid.UUID,
	fn func(ctx context.Context, api *tg.Client) error,
) error {
	acc, err := accounts.GetByIDForUser(ctx, accountID, userID)
	if err != nil {
		return err
	}
	if acc.Status != store.StatusLinked {
		return ErrNotLinked
	}

	apiID := int(acc.APIID)
	if apiID <= 0 || apiID > 1<<31-1 {
		return errors.New("invalid api_id on account")
	}

	storage := NewLinkedStorage(accounts, accountID, key)
	client := telegram.NewClient(apiID, acc.APIHash, telegram.Options{
		SessionStorage: storage,
	})

	unlock := withAccountLock(accountID)
	defer unlock()
	return runClient(ctx, client, 3*time.Minute, fn)
}

// RunLinkedLong runs with a longer timeout for uploads/downloads.
func RunLinkedLong(
	ctx context.Context,
	accounts *store.TelegramAccountRepository,
	key []byte,
	accountID, userID uuid.UUID,
	fn func(ctx context.Context, api *tg.Client) error,
) error {
	acc, err := accounts.GetByIDForUser(ctx, accountID, userID)
	if err != nil {
		return err
	}
	if acc.Status != store.StatusLinked {
		return ErrNotLinked
	}

	apiID := int(acc.APIID)
	if apiID <= 0 || apiID > 1<<31-1 {
		return errors.New("invalid api_id on account")
	}

	storage := NewLinkedStorage(accounts, accountID, key)
	client := telegram.NewClient(apiID, acc.APIHash, telegram.Options{
		SessionStorage: storage,
	})

	unlock := withAccountLock(accountID)
	defer unlock()
	return runClient(ctx, client, 30*time.Minute, fn)
}

func runClient(
	ctx context.Context,
	client *telegram.Client,
	timeout time.Duration,
	fn func(ctx context.Context, api *tg.Client) error,
) error {
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	return client.Run(runCtx, func(ctx context.Context) error {
		return fn(ctx, client.API())
	})
}
