package handler

import (
	"encoding/json"
	"net/http"

	"telegram-drive/v2/api/internal/store"
)

func (h *AdminHandler) GetEmailVerification(w http.ResponseWriter, r *http.Request) {
	enabled, err := h.settings.IsEnabled(r.Context(), store.SettingsKeyEmailVerification)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"key":     store.SettingsKeyEmailVerification,
		"enabled": enabled,
	})
}

func (h *AdminHandler) PatchEmailVerification(w http.ResponseWriter, r *http.Request) {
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
	if err := h.settings.SetEnabled(r.Context(), store.SettingsKeyEmailVerification, *body.Enabled); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "email_verification.toggle", nil, "api_key", map[string]any{"enabled": *body.Enabled})
	writeJSON(w, http.StatusOK, map[string]any{
		"key":     store.SettingsKeyEmailVerification,
		"enabled": *body.Enabled,
	})
}
