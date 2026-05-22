package telegram

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"telegram-drive/v2/api/internal/store"

	"github.com/google/uuid"
	"github.com/gotd/td/telegram"
	"github.com/gotd/td/telegram/auth"
	"github.com/gotd/td/tg"
)

var (
	ErrAlreadyLinked     = errors.New("account already linked")
	ErrNotPending        = errors.New("account is not pending link")
	ErrCodeNotRequested  = errors.New("request a login code first")
	ErrPasswordRequired  = errors.New("password required")
)

type LinkResult struct {
	Success  bool   `json:"success"`
	NextStep string `json:"next_step,omitempty"`
	Message  string `json:"message,omitempty"`
}

type LinkService struct {
	accounts *store.TelegramAccountRepository
	key      []byte
	mu       sync.Map // accountID string -> *sync.Mutex
}

func NewLinkService(accounts *store.TelegramAccountRepository, encKey []byte) *LinkService {
	return &LinkService{accounts: accounts, key: encKey}
}

func (s *LinkService) lockAccount(id uuid.UUID) func() {
	v, _ := s.mu.LoadOrStore(id.String(), &sync.Mutex{})
	m := v.(*sync.Mutex)
	m.Lock()
	return m.Unlock
}

func (s *LinkService) RequestCode(ctx context.Context, userID, accountID uuid.UUID, phone string) error {
	unlock := s.lockAccount(accountID)
	defer unlock()

	phone = strings.TrimSpace(phone)
	if len(phone) < 8 {
		return errors.New("invalid phone number")
	}

	acc, err := s.accounts.GetByIDForUser(ctx, accountID, userID)
	if err != nil {
		return err
	}
	if acc.Status == store.StatusLinked {
		return ErrAlreadyLinked
	}

	if err := s.accounts.ResetLinkState(ctx, accountID); err != nil {
		return err
	}
	if err := s.accounts.UpdatePhone(ctx, accountID, phone); err != nil {
		return err
	}

	storage := NewPendingStorage(s.accounts, accountID, s.key)
	apiID := int(acc.APIID)
	if apiID <= 0 || apiID > 1<<31-1 {
		return errors.New("invalid api_id on account")
	}

	return s.runClient(ctx, apiID, acc.APIHash, storage, func(ctx context.Context, authClient *auth.Client) error {
		sent, err := authClient.SendCode(ctx, phone, auth.SendCodeOptions{})
		if err != nil {
			return mapTelegramErr(err)
		}
		sentCode, ok := sent.(*tg.AuthSentCode)
		if !ok {
			return errors.New("unexpected response from Telegram")
		}
		return storage.SetPendingMeta(ctx, phone, sentCode.PhoneCodeHash)
	})
}

func (s *LinkService) SignIn(ctx context.Context, userID, accountID uuid.UUID, code string) (*LinkResult, error) {
	unlock := s.lockAccount(accountID)
	defer unlock()

	code = strings.TrimSpace(code)
	if code == "" {
		return nil, errors.New("code is required")
	}

	acc, err := s.accounts.GetByIDForUser(ctx, accountID, userID)
	if err != nil {
		return nil, err
	}
	if acc.Status == store.StatusLinked {
		return nil, ErrAlreadyLinked
	}

	storage := NewPendingStorage(s.accounts, accountID, s.key)
	phone, hash, err := storage.GetPendingMeta(ctx)
	if err != nil || phone == "" || hash == "" {
		return nil, ErrCodeNotRequested
	}

	apiID := int(acc.APIID)
	var linkErr error
	var needsPassword bool

	runErr := s.runClient(ctx, apiID, acc.APIHash, storage, func(ctx context.Context, authClient *auth.Client) error {
		_, err := authClient.SignIn(ctx, phone, code, hash)
		if errors.Is(err, auth.ErrPasswordAuthNeeded) {
			needsPassword = true
			return nil
		}
		if err != nil {
			linkErr = mapTelegramErr(err)
			return linkErr
		}
		return nil
	})
	if runErr != nil {
		return nil, runErr
	}
	if needsPassword {
		return &LinkResult{Success: false, NextStep: "password"}, nil
	}
	if linkErr != nil {
		return nil, linkErr
	}

	return s.finalizeLink(ctx, accountID, phone, storage)
}

func (s *LinkService) Password(ctx context.Context, userID, accountID uuid.UUID, password string) (*LinkResult, error) {
	unlock := s.lockAccount(accountID)
	defer unlock()

	if password == "" {
		return nil, errors.New("password is required")
	}

	acc, err := s.accounts.GetByIDForUser(ctx, accountID, userID)
	if err != nil {
		return nil, err
	}
	if acc.Status == store.StatusLinked {
		return nil, ErrAlreadyLinked
	}

	storage := NewPendingStorage(s.accounts, accountID, s.key)
	phone, _, err := storage.GetPendingMeta(ctx)
	if err != nil || phone == "" {
		return nil, ErrCodeNotRequested
	}

	apiID := int(acc.APIID)
	var linkErr error

	runErr := s.runClient(ctx, apiID, acc.APIHash, storage, func(ctx context.Context, authClient *auth.Client) error {
		_, err := authClient.Password(ctx, password)
		if err != nil {
			if errors.Is(err, auth.ErrPasswordInvalid) {
				linkErr = errors.New("invalid password")
				return linkErr
			}
			linkErr = mapTelegramErr(err)
			return linkErr
		}
		return nil
	})
	if runErr != nil {
		return nil, runErr
	}
	if linkErr != nil {
		return nil, linkErr
	}

	return s.finalizeLink(ctx, accountID, phone, storage)
}

func (s *LinkService) finalizeLink(ctx context.Context, accountID uuid.UUID, phone string, pending *AccountSessionStorage) (*LinkResult, error) {
	sessionData, err := pending.LoadSession(ctx)
	if err != nil {
		return nil, err
	}
	if len(sessionData) == 0 {
		return nil, errors.New("session empty after login")
	}

	linkedStorage := NewLinkedStorage(s.accounts, accountID, s.key)
	if err := linkedStorage.StoreSession(ctx, sessionData); err != nil {
		return nil, err
	}

	msg := "Connected to Telegram"
	if err := s.accounts.MarkLinked(ctx, accountID, phone, msg); err != nil {
		return nil, err
	}

	return &LinkResult{
		Success:  true,
		NextStep: "linked",
		Message:  msg,
	}, nil
}

func (s *LinkService) runClient(
	ctx context.Context,
	apiID int,
	apiHash string,
	storage *AccountSessionStorage,
	fn func(ctx context.Context, authClient *auth.Client) error,
) error {
	client := telegram.NewClient(apiID, apiHash, telegram.Options{
		SessionStorage: storage,
	})

	runCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	return client.Run(runCtx, func(ctx context.Context) error {
		return fn(ctx, client.Auth())
	})
}

func mapTelegramErr(err error) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	if strings.Contains(msg, "FLOOD_WAIT") {
		return fmt.Errorf("telegram rate limit: %w", err)
	}
	return fmt.Errorf("telegram: %w", err)
}
