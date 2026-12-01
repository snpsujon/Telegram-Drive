package handler

import (
	"encoding/json"
	"net/http"

	"telegram-drive/v2/api/internal/mail"
)

func (h *AdminHandler) GetSMTPConfig(w http.ResponseWriter, r *http.Request) {
	cfg, _ := h.mailer.LoadConfig(r.Context())
	enabled, _ := h.mailer.IsEnabled(r.Context())
	writeJSON(w, http.StatusOK, mail.BuildAdminView(cfg, enabled))
}

func (h *AdminHandler) PatchSMTP(w http.ResponseWriter, r *http.Request) {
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
	if *body.Enabled && !h.mailer.Configured(r.Context()) {
		writeError(w, http.StatusBadRequest, "cannot enable: smtp not configured")
		return
	}
	if err := h.mailer.SetEnabled(r.Context(), *body.Enabled); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "smtp.toggle", nil, "api_key", map[string]any{"enabled": *body.Enabled})
	cfg, _ := h.mailer.LoadConfig(r.Context())
	writeJSON(w, http.StatusOK, mail.BuildAdminView(cfg, *body.Enabled))
}

func (h *AdminHandler) PutSMTPConfig(w http.ResponseWriter, r *http.Request) {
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
		_ = h.mailer.ClearConfig(r.Context())
		_ = h.audit.Log(r.Context(), "smtp.clear", nil, "api_key", nil)
		w.WriteHeader(http.StatusNoContent)
		return
	}
	existing, _ := h.mailer.LoadConfig(r.Context())
	cfg := mail.MergeAdminPut(existing, body.Fields)
	if err := h.mailer.SaveConfig(r.Context(), cfg); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if body.Enabled != nil {
		if *body.Enabled && !h.mailer.Configured(r.Context()) {
			writeError(w, http.StatusBadRequest, "cannot enable: smtp not configured")
			return
		}
		_ = h.mailer.SetEnabled(r.Context(), *body.Enabled)
	}
	_ = h.audit.Log(r.Context(), "smtp.update", nil, "api_key", nil)
	enabled, _ := h.mailer.IsEnabled(r.Context())
	writeJSON(w, http.StatusOK, mail.BuildAdminView(&cfg, enabled))
}

func (h *AdminHandler) TestSMTP(w http.ResponseWriter, r *http.Request) {
	var body struct {
		To string `json:"to"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if body.To == "" {
		writeError(w, http.StatusBadRequest, "to email required")
		return
	}
	err := h.mailer.SendTest(r.Context(), body.To, "Telegram Drive SMTP test", "<p>SMTP is working.</p>")
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"sent": true})
}
