package handler

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/mail"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/pquerna/otp/totp"
)

func (h *AuthHandler) sendVerificationEmail(ctx context.Context, user *store.User) error {
	plain, hash, err := auth.NewOpaqueToken()
	if err != nil {
		return err
	}
	_ = h.emailTokens.InvalidatePurpose(ctx, user.ID, store.TokenPurposeVerify)
	if err := h.emailTokens.Create(ctx, user.ID, hash, store.TokenPurposeVerify, time.Now().Add(24*time.Hour)); err != nil {
		return err
	}
	subject, body := mail.VerificationEmail(h.webAppURL, plain)
	return h.mailer.Send(ctx, user.Email, subject, body)
}

func (h *AuthHandler) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	token := strings.TrimSpace(r.URL.Query().Get("token"))
	if token == "" {
		writeError(w, http.StatusBadRequest, "token required")
		return
	}
	userID, err := h.emailTokens.Consume(r.Context(), auth.HashOpaqueToken(token), store.TokenPurposeVerify)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid or expired token")
		return
	}
	if err := h.users.SetEmailVerified(r.Context(), userID); err != nil {
		writeError(w, http.StatusInternalServerError, "could not verify email")
		return
	}
	if user, err := h.users.GetByID(r.Context(), userID); err == nil && h.teams != nil {
		_ = h.teams.AcceptAllPendingForUser(r.Context(), userID, user.Email)
	}
	writeJSON(w, http.StatusOK, map[string]any{"verified": true, "message": "Email verified. You can sign in now."})
}

func (h *AuthHandler) ResendVerification(w http.ResponseWriter, r *http.Request) {
	if !h.emailVerificationRequired(r.Context()) {
		writeJSON(w, http.StatusOK, map[string]any{"message": "Email verification is not required."})
		return
	}
	var req struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	user, err := h.users.GetByEmail(r.Context(), req.Email)
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"message": "If the account exists, a verification email was sent."})
		return
	}
	if user.EmailVerified() {
		writeJSON(w, http.StatusOK, map[string]any{"message": "Email already verified."})
		return
	}
	if err := h.sendVerificationEmail(r.Context(), user); err != nil {
		log.Printf("resend verification: %v", err)
	}
	writeJSON(w, http.StatusOK, map[string]any{"message": "If the account exists, a verification email was sent."})
}

func (h *AuthHandler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	user, err := h.users.GetByEmail(r.Context(), req.Email)
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"message": "If the account exists, a reset email was sent."})
		return
	}
	plain, hash, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create token")
		return
	}
	_ = h.emailTokens.InvalidatePurpose(r.Context(), user.ID, store.TokenPurposeReset)
	_ = h.emailTokens.Create(r.Context(), user.ID, hash, store.TokenPurposeReset, time.Now().Add(time.Hour))
	subject, body := mail.PasswordResetEmail(h.webAppURL, plain)
	if err := h.mailer.Send(r.Context(), user.Email, subject, body); err != nil {
		log.Printf("forgot password mail: %v", err)
	}
	writeJSON(w, http.StatusOK, map[string]any{"message": "If the account exists, a reset email was sent."})
}

func (h *AuthHandler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Token       string `json:"token"`
		NewPassword string `json:"new_password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if len(req.NewPassword) < 8 {
		writeError(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	}
	userID, err := h.emailTokens.Consume(r.Context(), auth.HashOpaqueToken(req.Token), store.TokenPurposeReset)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid or expired token")
		return
	}
	hash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not hash password")
		return
	}
	if err := h.users.UpdatePasswordHash(r.Context(), userID, hash); err != nil {
		writeError(w, http.StatusInternalServerError, "could not update password")
		return
	}
	_ = h.sessions.RevokeAllForUser(r.Context(), userID)
	writeJSON(w, http.StatusOK, map[string]any{"message": "Password updated. Please sign in."})
}

func (h *AuthHandler) ListSessions(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	list, err := h.sessions.ListActiveForUser(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	currentHash := ""
	if rt := r.Header.Get("X-Refresh-Token"); rt != "" {
		currentHash = auth.HashRefreshToken(rt)
	}
	_ = currentHash
	writeJSON(w, http.StatusOK, map[string]any{"sessions": list})
}

func (h *AuthHandler) RevokeSession(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	sid, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid session id")
		return
	}
	if err := h.sessions.RevokeByID(r.Context(), userID, sid); err != nil {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AuthHandler) Usage(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	summary, err := h.users.GetUsageSummary(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_, limit, _ := h.billing.AccountLimitForUser(r.Context(), userID)
	summary.MaxTelegramAccounts = limit
	writeJSON(w, http.StatusOK, summary)
}

func (h *AuthHandler) TOTPSetup(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	user, err := h.users.GetByID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "user not found")
		return
	}
	key, err := totp.Generate(totp.GenerateOpts{
		Issuer:      "TelegramDrive",
		AccountName: user.Email,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not generate 2FA")
		return
	}
	enc, err := encryptBytes(h.encKey, []byte(key.Secret()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "encrypt failed")
		return
	}
	if err := h.users.SetTOTPSecret(r.Context(), userID, enc, false); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"secret": key.Secret(),
		"url":    key.URL(),
	})
}

func (h *AuthHandler) TOTPConfirm(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var req struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	secret, err := h.totpSecret(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusBadRequest, "2FA setup not started")
		return
	}
	if !totp.Validate(req.Code, secret) {
		writeError(w, http.StatusBadRequest, "invalid code")
		return
	}
	enc, _ := encryptBytes(h.encKey, []byte(secret))
	_ = h.users.SetTOTPSecret(r.Context(), userID, enc, true)
	writeJSON(w, http.StatusOK, map[string]any{"enabled": true})
}

func (h *AuthHandler) TOTPDisable(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var req struct {
		Code             string `json:"code"`
		CurrentPassword  string `json:"current_password"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	user, err := h.users.GetByID(r.Context(), userID)
	if err != nil || !auth.CheckPassword(user.PasswordHash, req.CurrentPassword) {
		writeError(w, http.StatusUnauthorized, "invalid password")
		return
	}
	if user.TOTPEnabled {
		secret, err := h.totpSecret(r.Context(), userID)
		if err != nil || !totp.Validate(req.Code, secret) {
			writeError(w, http.StatusBadRequest, "invalid 2FA code")
			return
		}
	}
	_ = h.users.SetTOTPSecret(r.Context(), userID, nil, false)
	writeJSON(w, http.StatusOK, map[string]any{"enabled": false})
}

func (h *AuthHandler) totpSecret(ctx context.Context, userID uuid.UUID) (string, error) {
	blob, enabled, err := h.users.GetTOTPSecretEncrypted(ctx, userID)
	if err != nil || len(blob) == 0 {
		return "", errors.New("no secret")
	}
	_ = enabled
	plain, err := decryptBytes(h.encKey, blob)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}
