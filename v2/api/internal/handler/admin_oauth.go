package handler

import (
	"encoding/json"
	"net/http"

	"telegram-drive/v2/api/internal/oauth"
)

func (h *AdminHandler) GetGoogleOAuthConfig(w http.ResponseWriter, r *http.Request) {
	cfg := h.google.LoadConfig(r.Context())
	enabled, _ := h.google.IsEnabled(r.Context())
	view := oauth.BuildAdminView(cfg, enabled)
	view.RedirectURI = oauth.RedirectURL(h.apiPublicURL)
	writeJSON(w, http.StatusOK, view)
}

func (h *AdminHandler) PatchGoogleOAuth(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Enabled *bool `json:"enabled"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Enabled == nil {
		writeError(w, http.StatusBadRequest, "enabled required")
		return
	}
	if *body.Enabled && !h.google.Configured(r.Context()) {
		writeError(w, http.StatusBadRequest, "cannot enable: google oauth not configured")
		return
	}
	if err := h.google.SetEnabled(r.Context(), *body.Enabled); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "google_oauth.toggle", nil, "api_key", map[string]any{"enabled": *body.Enabled})
	cfg := h.google.LoadConfig(r.Context())
	view := oauth.BuildAdminView(cfg, *body.Enabled)
	view.RedirectURI = oauth.RedirectURL(h.apiPublicURL)
	writeJSON(w, http.StatusOK, view)
}

func (h *AdminHandler) PutGoogleOAuthConfig(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Fields  map[string]string `json:"fields"`
		Clear   bool              `json:"clear"`
		Enabled *bool             `json:"enabled"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Clear {
		_ = h.google.ClearConfig(r.Context())
		_ = h.audit.Log(r.Context(), "google_oauth.clear", nil, "api_key", nil)
		w.WriteHeader(http.StatusNoContent)
		return
	}
	existing := h.google.LoadConfig(r.Context())
	cfg := oauth.MergeAdminPut(existing, body.Fields)
	if err := h.google.SaveConfig(r.Context(), cfg); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if body.Enabled != nil {
		if *body.Enabled && !h.google.Configured(r.Context()) {
			writeError(w, http.StatusBadRequest, "cannot enable: google oauth not configured")
			return
		}
		_ = h.google.SetEnabled(r.Context(), *body.Enabled)
	}
	_ = h.audit.Log(r.Context(), "google_oauth.update", nil, "api_key", nil)
	enabled, _ := h.google.IsEnabled(r.Context())
	view := oauth.BuildAdminView(cfg, enabled)
	view.RedirectURI = oauth.RedirectURL(h.apiPublicURL)
	writeJSON(w, http.StatusOK, view)
}
