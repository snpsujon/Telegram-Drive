package handler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type TelegramAccountHandler struct {
	accounts *store.TelegramAccountRepository
	users    *store.UserRepository
	billing  *billing.Service
}

func NewTelegramAccountHandler(
	accounts *store.TelegramAccountRepository,
	users *store.UserRepository,
	billingSvc *billing.Service,
) *TelegramAccountHandler {
	return &TelegramAccountHandler{accounts: accounts, users: users, billing: billingSvc}
}

type createTelegramAccountRequest struct {
	Label    string  `json:"label"`
	Phone    *string `json:"phone"`
	APIID    int64   `json:"api_id"`
	APIHash  string  `json:"api_hash"`
}

type telegramAccountResponse struct {
	ID            string  `json:"id"`
	Label         string  `json:"label"`
	Phone         *string `json:"phone,omitempty"`
	APIID         int64   `json:"api_id"`
	Status        string  `json:"status"`
	StatusMessage *string `json:"status_message,omitempty"`
	CreatedAt     string  `json:"created_at"`
}

func toTelegramAccountResponse(a *store.TelegramAccount) telegramAccountResponse {
	return telegramAccountResponse{
		ID:            a.ID.String(),
		Label:         a.Label,
		Phone:         a.Phone,
		APIID:         a.APIID,
		Status:        string(a.Status),
		StatusMessage: a.StatusMessage,
		CreatedAt:     a.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
}

func (h *TelegramAccountHandler) List(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	list, err := h.accounts.ListByUserID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not list accounts")
		return
	}

	plan, limit, err := h.planAndLimit(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load account limits")
		return
	}

	out := make([]telegramAccountResponse, 0, len(list))
	for i := range list {
		out = append(out, toTelegramAccountResponse(&list[i]))
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"accounts":       out,
		"plan":           plan,
		"account_limit":  limit,
		"account_count":  len(list),
	})
}

func (h *TelegramAccountHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req createTelegramAccountRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if err := validateTelegramAccountInput(req.Label, req.APIID, req.APIHash, req.Phone); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	plan, limit, err := h.planAndLimit(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not check account limit")
		return
	}
	count, err := h.accounts.CountByUserID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not check account limit")
		return
	}
	if count >= limit {
		writeErrorCode(w, http.StatusForbidden, "ACCOUNT_LIMIT",
			fmt.Sprintf("account limit reached (%s tier: %d Telegram account(s))", plan, limit))
		return
	}

	phone := normalizePhone(req.Phone)
	acc, err := h.accounts.Create(r.Context(), userID, strings.TrimSpace(req.Label), phone, req.APIID, strings.TrimSpace(req.APIHash))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create account")
		return
	}

	writeJSON(w, http.StatusCreated, toTelegramAccountResponse(acc))
}

func (h *TelegramAccountHandler) Patch(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid account id")
		return
	}

	var req struct {
		Label *string `json:"label"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.Label == nil {
		writeError(w, http.StatusBadRequest, "label required")
		return
	}
	label := strings.TrimSpace(*req.Label)
	if label == "" || len(label) > 120 {
		writeError(w, http.StatusBadRequest, "label is required (max 120 characters)")
		return
	}

	if err := h.accounts.UpdateLabel(r.Context(), id, userID, label); errors.Is(err, store.ErrTelegramAccountNotFound) {
		writeError(w, http.StatusNotFound, "account not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "could not update account")
		return
	}

	acc, err := h.accounts.GetByIDForUser(r.Context(), id, userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load account")
		return
	}
	writeJSON(w, http.StatusOK, toTelegramAccountResponse(acc))
}

func (h *TelegramAccountHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid account id")
		return
	}

	if err := h.accounts.DeleteForUser(r.Context(), id, userID); errors.Is(err, store.ErrTelegramAccountNotFound) {
		writeError(w, http.StatusNotFound, "account not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "could not delete account")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func validateTelegramAccountInput(label string, apiID int64, apiHash string, phone *string) error {
	label = strings.TrimSpace(label)
	if label == "" || len(label) > 120 {
		return errors.New("label is required (max 120 characters)")
	}
	if apiID <= 0 {
		return errors.New("api_id must be a positive number")
	}
	apiHash = strings.TrimSpace(apiHash)
	if len(apiHash) < 16 || len(apiHash) > 64 {
		return errors.New("api_hash looks invalid")
	}
	if phone != nil && strings.TrimSpace(*phone) != "" {
		p := strings.TrimSpace(*phone)
		if len(p) < 8 || len(p) > 32 {
			return errors.New("phone looks invalid")
		}
	}
	return nil
}

func (h *TelegramAccountHandler) planAndLimit(ctx context.Context, userID uuid.UUID) (plan string, limit int, err error) {
	return h.billing.AccountLimitForUser(ctx, userID)
}

func normalizePhone(phone *string) *string {
	if phone == nil {
		return nil
	}
	p := strings.TrimSpace(*phone)
	if p == "" {
		return nil
	}
	return &p
}
