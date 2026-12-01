package handler

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/oauth"
)

const (
	oauthStateCookie    = "td_oauth_state"
	oauthClientCookie   = "td_oauth_client"
	oauthReturnToCookie = "td_oauth_return_to"
	oauthClientDesktop  = "desktop"
	oauthClientAndroid  = "android"
	nativeOAuthScheme   = "tgdrive://auth/oauth-complete"
)

func isNativeOAuthClient(client string) bool {
	return client == oauthClientDesktop || client == oauthClientAndroid
}

func (h *AuthHandler) GoogleEnabled(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"enabled": h.google.Active(r.Context())})
}

func (h *AuthHandler) GoogleStart(w http.ResponseWriter, r *http.Request) {
	if !h.google.Active(r.Context()) {
		writeError(w, http.StatusServiceUnavailable, "Google sign-in is not available")
		return
	}
	state, err := randomState()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not start oauth")
		return
	}
	redirectURL := h.googleRedirectURL()
	authURL, err := h.google.AuthCodeURL(redirectURL, state)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name:     oauthStateCookie,
		Value:    state,
		Path:     "/",
		MaxAge:   600,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	if client := strings.TrimSpace(r.URL.Query().Get("client")); isNativeOAuthClient(client) {
		http.SetCookie(w, &http.Cookie{
			Name:     oauthClientCookie,
			Value:    client,
			Path:     "/",
			MaxAge:   600,
			HttpOnly: true,
			SameSite: http.SameSiteLaxMode,
		})
	}
	if returnTo := strings.TrimSpace(r.URL.Query().Get("return_to")); validOAuthReturnTo(returnTo, h.webAppURL) {
		http.SetCookie(w, &http.Cookie{
			Name:     oauthReturnToCookie,
			Value:    returnTo,
			Path:     "/",
			MaxAge:   600,
			HttpOnly: true,
			SameSite: http.SameSiteLaxMode,
		})
	}
	http.Redirect(w, r, authURL, http.StatusFound)
}

func (h *AuthHandler) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	desktopClient := h.oauthClientFromRequest(r)
	if errMsg := r.URL.Query().Get("error"); errMsg != "" {
		h.redirectOAuthError(w, r, desktopClient, "Google sign-in was cancelled or denied")
		return
	}
	stateCookie, err := r.Cookie(oauthStateCookie)
	if err != nil || stateCookie.Value == "" || stateCookie.Value != r.URL.Query().Get("state") {
		h.redirectOAuthError(w, r, desktopClient, "Invalid OAuth state")
		return
	}
	http.SetCookie(w, &http.Cookie{Name: oauthStateCookie, Value: "", Path: "/", MaxAge: -1})
	h.clearOAuthClientCookie(w)

	code := r.URL.Query().Get("code")
	if code == "" {
		h.redirectOAuthError(w, r, desktopClient, "Missing authorization code")
		return
	}

	gu, err := h.google.ExchangeUser(r.Context(), h.googleRedirectURL(), code)
	if err != nil {
		h.redirectOAuthError(w, r, desktopClient, err.Error())
		return
	}

	user, err := h.users.FindOrCreateGoogleUser(r.Context(), gu.ID, gu.Email)
	if err != nil {
		h.redirectOAuthError(w, r, desktopClient, "Could not create account")
		return
	}
	if user.SuspendedAt != nil {
		h.redirectOAuthError(w, r, desktopClient, "Account suspended")
		return
	}
	if user.TOTPEnabled {
		h.redirectOAuthError(w, r, desktopClient, "2FA is enabled. Sign in with email and password instead.")
		return
	}

	_ = h.teams.AcceptAllPendingForUser(r.Context(), user.ID, user.Email)

	access, exp, err := h.tokens.IssueAccess(user.ID, user.Email, accessTokenTTL)
	if err != nil {
		h.redirectOAuthError(w, r, desktopClient, "Could not issue token")
		return
	}
	plain, hash, err := auth.NewRefreshToken()
	if err != nil {
		h.redirectOAuthError(w, r, desktopClient, "Could not issue session")
		return
	}
	if _, err := h.sessions.Create(r.Context(), user.ID, hash, time.Now().Add(refreshTokenTTL), clientUserAgent(r), clientIP(r)); err != nil {
		h.redirectOAuthError(w, r, desktopClient, "Could not persist session")
		return
	}

	frag := url.Values{}
	frag.Set("access_token", access)
	frag.Set("refresh_token", plain)
	frag.Set("expires_at", exp.Format(time.RFC3339))
	frag.Set("token_type", "Bearer")
	returnTo := h.oauthReturnToFromRequest(r)
	h.clearOAuthReturnToCookie(w)
	target := h.oauthCompleteRedirect(desktopClient, frag.Encode(), returnTo)
	http.Redirect(w, r, target, http.StatusFound)
}

func (h *AuthHandler) oauthClientFromRequest(r *http.Request) bool {
	c, err := r.Cookie(oauthClientCookie)
	return err == nil && isNativeOAuthClient(c.Value)
}

func (h *AuthHandler) clearOAuthClientCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: oauthClientCookie, Value: "", Path: "/", MaxAge: -1})
}

func (h *AuthHandler) oauthReturnToFromRequest(r *http.Request) string {
	c, err := r.Cookie(oauthReturnToCookie)
	if err != nil || c.Value == "" {
		return ""
	}
	if !validOAuthReturnTo(c.Value, h.webAppURL) {
		return ""
	}
	return strings.TrimRight(strings.TrimSpace(c.Value), "/")
}

func (h *AuthHandler) clearOAuthReturnToCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: oauthReturnToCookie, Value: "", Path: "/", MaxAge: -1})
}

func (h *AuthHandler) oauthCompleteRedirect(desktopClient bool, fragment string, returnTo string) string {
	if desktopClient {
		return fmt.Sprintf("%s#%s", nativeOAuthScheme, fragment)
	}
	web := strings.TrimRight(strings.TrimSpace(h.webAppURL), "/")
	if returnTo != "" {
		web = returnTo
	}
	return fmt.Sprintf("%s/auth/oauth-complete#%s", web, fragment)
}

func validOAuthReturnTo(returnTo, webAppURL string) bool {
	returnTo = strings.TrimSpace(returnTo)
	if returnTo == "" {
		return false
	}
	u, err := url.Parse(returnTo)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return false
	}
	if u.Path != "" && u.Path != "/" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	if host == "localhost" || host == "127.0.0.1" {
		return true
	}
	web, err := url.Parse(strings.TrimSpace(webAppURL))
	if err != nil || web.Host == "" {
		return false
	}
	return strings.EqualFold(u.Host, web.Host)
}

func (h *AuthHandler) googleRedirectURL() string {
	return oauth.RedirectURL(h.apiPublicURL)
}

func (h *AuthHandler) redirectOAuthError(w http.ResponseWriter, r *http.Request, desktopClient bool, msg string) {
	returnTo := h.oauthReturnToFromRequest(r)
	h.clearOAuthClientCookie(w)
	h.clearOAuthReturnToCookie(w)
	if desktopClient {
		target := fmt.Sprintf("%s?oauth_error=%s", nativeOAuthScheme, url.QueryEscape(msg))
		http.Redirect(w, r, target, http.StatusFound)
		return
	}
	web := strings.TrimRight(strings.TrimSpace(h.webAppURL), "/")
	if returnTo != "" {
		web = returnTo
	}
	target := fmt.Sprintf("%s/login?oauth_error=%s", web, url.QueryEscape(msg))
	http.Redirect(w, r, target, http.StatusFound)
}

func randomState() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
