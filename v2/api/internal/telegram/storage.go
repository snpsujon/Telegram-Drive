package telegram

import (
	"context"
	"encoding/json"

	"telegram-drive/v2/api/internal/crypto"
	"telegram-drive/v2/api/internal/store"

	"github.com/google/uuid"
)

type sessionMode int

const (
	modePending sessionMode = iota
	modeLinked
)

// AccountSessionStorage persists gotd sessions per telegram_accounts row.
type AccountSessionStorage struct {
	repo      *store.TelegramAccountRepository
	accountID uuid.UUID
	key       []byte
	mode      sessionMode
}

func NewPendingStorage(repo *store.TelegramAccountRepository, accountID uuid.UUID, key []byte) *AccountSessionStorage {
	return &AccountSessionStorage{repo: repo, accountID: accountID, key: key, mode: modePending}
}

func NewLinkedStorage(repo *store.TelegramAccountRepository, accountID uuid.UUID, key []byte) *AccountSessionStorage {
	return &AccountSessionStorage{repo: repo, accountID: accountID, key: key, mode: modeLinked}
}

func (s *AccountSessionStorage) LoadSession(ctx context.Context) ([]byte, error) {
	if s.mode == modeLinked {
		enc, err := s.repo.GetSessionEncrypted(ctx, s.accountID)
		if err != nil {
			return nil, err
		}
		if len(enc) == 0 {
			return nil, nil
		}
		return crypto.Decrypt(s.key, enc)
	}

	state, err := s.loadPending(ctx)
	if err != nil {
		return nil, err
	}
	if state == nil {
		return nil, nil
	}
	return state.Session, nil
}

func (s *AccountSessionStorage) StoreSession(ctx context.Context, data []byte) error {
	if s.mode == modeLinked {
		enc, err := crypto.Encrypt(s.key, data)
		if err != nil {
			return err
		}
		return s.repo.SetSessionEncrypted(ctx, s.accountID, enc)
	}

	state, err := s.loadPending(ctx)
	if err != nil {
		return err
	}
	if state == nil {
		state = &PendingState{}
	}
	state.Session = data
	return s.savePending(ctx, state)
}

func (s *AccountSessionStorage) loadPending(ctx context.Context) (*PendingState, error) {
	enc, err := s.repo.GetPendingAuthEncrypted(ctx, s.accountID)
	if err != nil {
		return nil, err
	}
	if len(enc) == 0 {
		return nil, nil
	}
	raw, err := crypto.Decrypt(s.key, enc)
	if err != nil {
		return nil, err
	}
	var state PendingState
	if err := json.Unmarshal(raw, &state); err != nil {
		return nil, err
	}
	return &state, nil
}

func (s *AccountSessionStorage) savePending(ctx context.Context, state *PendingState) error {
	raw, err := json.Marshal(state)
	if err != nil {
		return err
	}
	enc, err := crypto.Encrypt(s.key, raw)
	if err != nil {
		return err
	}
	return s.repo.SetPendingAuthEncrypted(ctx, s.accountID, enc)
}

func (s *AccountSessionStorage) SetPendingMeta(ctx context.Context, phone, phoneCodeHash string) error {
	state, err := s.loadPending(ctx)
	if err != nil {
		return err
	}
	if state == nil {
		state = &PendingState{}
	}
	state.Phone = phone
	state.PhoneCodeHash = phoneCodeHash
	return s.savePending(ctx, state)
}

func (s *AccountSessionStorage) GetPendingMeta(ctx context.Context) (phone, phoneCodeHash string, err error) {
	state, err := s.loadPending(ctx)
	if err != nil || state == nil {
		return "", "", err
	}
	return state.Phone, state.PhoneCodeHash, nil
}

func (s *AccountSessionStorage) ClearPending(ctx context.Context) error {
	return s.repo.SetPendingAuthEncrypted(ctx, s.accountID, nil)
}
