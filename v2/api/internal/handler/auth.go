package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"log"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/mail"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/oauth"
	"telegram-drive/v2/api/internal/siteconfig"
	"telegram-drive/v2/api/internal/store"

	"github.com/pquerna/otp/totp"
)

const (
	accessTokenTTL  = 15 * time.Minute
	refreshTokenTTL = 7 * 24 * time.Hour
)

type AuthHandler struct {
	users           *store.UserRepository
	sessions        *store.SessionRepository
	emailTokens     *store.EmailTokenRepository
	teams           *store.TeamRepository
	tokens          *auth.TokenService
	billing         *billing.Service
	mailer          *mail.Service
	google             *oauth.Google
	site               *siteconfig.Service
	settings           *store.SystemSettingsRepository
	webAppURL          string
	apiPublicURL       string
	envSkipEmailVerify bool
	encKey             []byte
}

func NewAuthHandler(
	users *store.UserRepository,
	sessions *store.SessionRepository,
	emailTokens *store.EmailTokenRepository,
	teams *store.TeamRepository,
	tokens *auth.TokenService,
	billingSvc *billing.Service,
	mailer *mail.Service,
	google *oauth.Google,
	site *siteconfig.Service,
	settings *store.SystemSettingsRepository,
	webAppURL string,
	apiPublicURL string,
	envSkipEmailVerify bool,
	encKey []byte,
) *AuthHandler {
	return &AuthHandler{
		users: users, sessions: sessions, emailTokens: emailTokens, teams: teams,
		tokens: tokens, billing: billingSvc, mailer: mailer, google: google, site: site, settings: settings,
		webAppURL: webAppURL, apiPublicURL: apiPublicURL,
		envSkipEmailVerify: envSkipEmailVerify, encKey: encKey,
	}
}

func (h *AuthHandler) verifyRecaptcha(ctx context.Context, token string) error {
	if h.site == nil || !h.site.RecaptchaActive(ctx) {
		return nil
	}
	cfg := h.site.Load(ctx)
	ok, err := siteconfig.VerifyRecaptcha(ctx, cfg.RecaptchaSecretKey, token)
	if err != nil {
		return err
	}
	if !ok {
		return errors.New("recaptcha verification failed")
	}
	return nil
}

func (h *AuthHandler) emailVerificationRequired(ctx context.Context) bool {
	if h.envSkipEmailVerify {
		return false
	}
	enabled, err := h.settings.IsEnabled(ctx, store.SettingsKeyEmailVerification)
	if err != nil {
		return true
	}
	return enabled
}

type registerRequest struct {
	Email          string `json:"email"`
	Password       string `json:"password"`
	RecaptchaToken string `json:"recaptcha_token"`
}

type loginRequest struct {
	Email          string `json:"email"`
	Password       string `json:"password"`
	TOTPCode       string `json:"totp_code"`
	RecaptchaToken string `json:"recaptcha_token"`
}

type refreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

type logoutRequest struct {
	RefreshToken string `json:"refresh_token"`
}

type patchMeRequest struct {
	Email           string `json:"email"`
	CurrentPassword string `json:"current_password"`
}

type changePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

type tokenResponse struct {
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"`
	ExpiresAt    time.Time `json:"expires_at"`
	TokenType    string    `json:"token_type"`
}

type userResponse struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	Plan          string `json:"plan"`
	AccountLimit  int    `json:"account_limit"`
	EmailVerified bool   `json:"email_verified"`
	TOTPEnabled   bool   `json:"totp_enabled"`
	Impersonation bool   `json:"impersonation,omitempty"`
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if err := validateCredentials(req.Email, req.Password); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.verifyRecaptcha(r.Context(), req.RecaptchaToken); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not hash password")
		return
	}

	user, err := h.users.Create(r.Context(), req.Email, hash)
	if errors.Is(err, store.ErrEmailTaken) {
		writeError(w, http.StatusConflict, "email already registered")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create user")
		return
	}

	if !h.emailVerificationRequired(r.Context()) {
		_ = h.users.SetEmailVerified(r.Context(), user.ID)
		h.respondWithTokens(w, r, user)
		return
	}

	if err := h.sendVerificationEmail(r.Context(), user); err != nil {
		log.Printf("verification email: %v", err)
		writeJSON(w, http.StatusCreated, map[string]any{
			"message":        "Account created. Configure SMTP in admin to send verification emails, or ask an admin to verify your account.",
			"email_verified": false,
		})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"message":        "Account created. Check your email to verify before signing in.",
		"email_verified": false,
	})
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if err := validateCredentials(req.Email, req.Password); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.verifyRecaptcha(r.Context(), req.RecaptchaToken); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	user, err := h.users.GetByEmail(r.Context(), req.Email)
	if errors.Is(err, store.ErrUserNotFound) {
		writeError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "login failed")
		return
	}
	if user.PasswordHash == "" {
		writeError(w, http.StatusUnauthorized, "this account uses Google sign-in")
		return
	}
	if !auth.CheckPassword(user.PasswordHash, req.Password) {
		writeError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if user.SuspendedAt != nil {
		writeError(w, http.StatusForbidden, "account suspended")
		return
	}
	if h.emailVerificationRequired(r.Context()) && !user.EmailVerified() {
		writeError(w, http.StatusForbidden, "email not verified")
		return
	}
	if user.TOTPEnabled {
		if req.TOTPCode == "" {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"totp_required": true})
			return
		}
		secret, err := h.totpSecret(r.Context(), user.ID)
		if err != nil || !totp.Validate(req.TOTPCode, secret) {
			writeError(w, http.StatusUnauthorized, "invalid 2FA code")
			return
		}
	}

	h.respondWithTokens(w, r, user)
}

func (h *AuthHandler) Refresh(w http.ResponseWriter, r *http.Request) {
	var req refreshRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.RefreshToken == "" {
		writeError(w, http.StatusBadRequest, "refresh_token required")
		return
	}

	hash := auth.HashRefreshToken(req.RefreshToken)
	sess, err := h.sessions.GetValidByRefreshHash(r.Context(), hash)
	if errors.Is(err, store.ErrSessionNotFound) {
		writeError(w, http.StatusUnauthorized, "invalid or expired refresh token")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "refresh failed")
		return
	}

	_ = h.sessions.Revoke(r.Context(), hash)

	user, err := h.users.GetByID(r.Context(), sess.UserID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "user not found")
		return
	}

	h.respondWithTokens(w, r, user)
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	var req logoutRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.RefreshToken != "" {
		_ = h.sessions.Revoke(r.Context(), auth.HashRefreshToken(req.RefreshToken))
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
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
	writeJSON(w, http.StatusOK, h.userToResponse(r.Context(), user, user.Email, middleware.IsImpersonation(r.Context())))
}

// PatchMe updates the signed-in user's email (requires current password).
func (h *AuthHandler) PatchMe(w http.ResponseWriter, r *http.Request) {
	if middleware.IsImpersonation(r.Context()) {
		writeError(w, http.StatusForbidden, "cannot change account while impersonating")
		return
	}
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req patchMeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))
	if req.Email == "" {
		writeError(w, http.StatusBadRequest, "email required")
		return
	}
	if err := validateCredentials(req.Email, req.CurrentPassword); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	user, err := h.users.GetByID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "user not found")
		return
	}
	if !auth.CheckPassword(user.PasswordHash, req.CurrentPassword) {
		writeError(w, http.StatusUnauthorized, "invalid password")
		return
	}
	if !strings.EqualFold(user.Email, req.Email) {
		if err := h.users.UpdateEmail(r.Context(), userID, req.Email); errors.Is(err, store.ErrEmailTaken) {
			writeError(w, http.StatusConflict, "email already registered")
			return
		} else if err != nil {
			writeError(w, http.StatusInternalServerError, "could not update email")
			return
		}
		_ = h.sessions.RevokeAllForUser(r.Context(), userID)
		user, err = h.users.GetByID(r.Context(), userID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "could not load user")
			return
		}
	}
	h.respondWithTokens(w, r, user)
}

// ChangePassword updates password and revokes other sessions.
func (h *AuthHandler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	if middleware.IsImpersonation(r.Context()) {
		writeError(w, http.StatusForbidden, "cannot change password while impersonating")
		return
	}
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req changePasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.CurrentPassword == "" || req.NewPassword == "" {
		writeError(w, http.StatusBadRequest, "current_password and new_password required")
		return
	}
	if len(req.NewPassword) < 8 {
		writeError(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	}
	if req.CurrentPassword == req.NewPassword {
		writeError(w, http.StatusBadRequest, "new password must differ from current password")
		return
	}

	user, err := h.users.GetByID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "user not found")
		return
	}
	if !auth.CheckPassword(user.PasswordHash, req.CurrentPassword) {
		writeError(w, http.StatusUnauthorized, "invalid password")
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

	user, err = h.users.GetByID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load user")
		return
	}
	h.respondWithTokens(w, r, user)
}

func (h *AuthHandler) userToResponse(ctx context.Context, user *store.User, email string, impersonation bool) userResponse {
	if email == "" {
		email = user.Email
	}
	plan := user.Plan
	if plan == "" {
		plan = "free"
	}
	_, limit, _ := h.billing.AccountLimitForUser(ctx, user.ID)
	return userResponse{
		ID:            user.ID.String(),
		Email:         email,
		Plan:          plan,
		AccountLimit:  limit,
		EmailVerified: user.EmailVerified(),
		TOTPEnabled:   user.TOTPEnabled,
		Impersonation: impersonation,
	}
}

func (h *AuthHandler) respondWithTokens(w http.ResponseWriter, r *http.Request, user *store.User) {
	access, exp, err := h.tokens.IssueAccess(user.ID, user.Email, accessTokenTTL)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not issue token")
		return
	}

	plain, hash, err := auth.NewRefreshToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not issue refresh token")
		return
	}

	_, err = h.sessions.Create(r.Context(), user.ID, hash, time.Now().Add(refreshTokenTTL), clientUserAgent(r), clientIP(r))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not persist session")
		return
	}

	writeJSON(w, http.StatusOK, tokenResponse{
		AccessToken:  access,
		RefreshToken: plain,
		ExpiresAt:    exp,
		TokenType:    "Bearer",
	})
}

func validateCredentials(email, password string) error {
	email = strings.TrimSpace(email)
	if email == "" || !strings.Contains(email, "@") || len(email) > 320 {
		return errors.New("invalid email")
	}
	if len(password) < 8 {
		return errors.New("password must be at least 8 characters")
	}
	return nil
}
