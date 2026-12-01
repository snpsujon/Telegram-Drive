package handler

import (
	"encoding/json"
	"errors"
	"net/http"

	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"
	"telegram-drive/v2/api/internal/telegram"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type TelegramLinkHandler struct {
	linker   *telegram.LinkService
	accounts *store.TelegramAccountRepository
}

func NewTelegramLinkHandler(linker *telegram.LinkService, accounts *store.TelegramAccountRepository) *TelegramLinkHandler {
	return &TelegramLinkHandler{linker: linker, accounts: accounts}
}

type linkCodeRequest struct {
	Phone string `json:"phone"`
}

type linkCodeRequestBody struct {
	Code string `json:"code"`
}

type linkPasswordRequest struct {
	Password string `json:"password"`
}

func (h *TelegramLinkHandler) RequestCode(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	var req linkCodeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	if err := h.linker.RequestCode(r.Context(), userID, accountID, req.Phone); err != nil {
		h.writeLinkError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success":   true,
		"next_step": "code",
		"message":   "code_sent",
	})
}

func (h *TelegramLinkHandler) SignIn(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	var req linkCodeRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	result, err := h.linker.SignIn(r.Context(), userID, accountID, req.Code)
	if err != nil {
		h.writeLinkError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, result)
}

func (h *TelegramLinkHandler) Relink(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}
	acc, err := h.accounts.GetByIDForUser(r.Context(), accountID, userID)
	if err != nil {
		writeError(w, http.StatusNotFound, "account not found")
		return
	}
	if acc.Status == store.StatusLinked {
		writeError(w, http.StatusConflict, "account is already linked")
		return
	}
	if err := h.accounts.ResetLinkState(r.Context(), accountID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not reset link state")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"status":  "pending",
		"message": "Enter phone and verification code to reconnect.",
	})
}

func (h *TelegramLinkHandler) Password(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	var req linkPasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	result, err := h.linker.Password(r.Context(), userID, accountID, req.Password)
	if err != nil {
		h.writeLinkError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, result)
}

func (h *TelegramLinkHandler) parseAccount(w http.ResponseWriter, r *http.Request) (userID, accountID uuid.UUID, ok bool) {
	userID, ok = middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return uuid.Nil, uuid.Nil, false
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid account id")
		return uuid.Nil, uuid.Nil, false
	}
	if _, err := h.accounts.GetByIDForUser(r.Context(), id, userID); errors.Is(err, store.ErrTelegramAccountNotFound) {
		writeError(w, http.StatusNotFound, "account not found")
		return uuid.Nil, uuid.Nil, false
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load account")
		return uuid.Nil, uuid.Nil, false
	}
	return userID, id, true
}

func (h *TelegramLinkHandler) writeLinkError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, store.ErrTelegramAccountNotFound):
		writeError(w, http.StatusNotFound, "account not found")
	case errors.Is(err, telegram.ErrAlreadyLinked):
		writeError(w, http.StatusConflict, "account already linked")
	case errors.Is(err, telegram.ErrCodeNotRequested):
		writeError(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, telegram.ErrInvalidAPICredentials):
		writeError(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, telegram.ErrTelegramUnreachable):
		writeError(w, http.StatusGatewayTimeout, err.Error())
	default:
		writeTelegramError(w, err)
	}
}
