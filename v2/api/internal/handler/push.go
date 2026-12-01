package handler

import (
	"encoding/json"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/push"
	"telegram-drive/v2/api/internal/store"
)

type PushHandler struct {
	devices *store.PushDeviceRepository
	service *push.Service
}

func NewPushHandler(devices *store.PushDeviceRepository, service *push.Service) *PushHandler {
	return &PushHandler{devices: devices, service: service}
}

func (h *PushHandler) Status(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	registered, err := h.devices.IsRegistered(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not read push settings")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"configured": h.service.Configured(),
		"registered": registered,
	})
}

func (h *PushHandler) Register(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var body struct {
		Token    string `json:"token"`
		Platform string `json:"platform"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.Token = strings.TrimSpace(body.Token)
	body.Platform = strings.TrimSpace(body.Platform)
	if body.Token == "" || len(body.Token) > 4096 {
		writeError(w, http.StatusBadRequest, "valid device token required")
		return
	}
	if body.Platform != "android" {
		writeError(w, http.StatusBadRequest, "android platform required")
		return
	}
	if err := h.devices.Register(r.Context(), userID, body.Token, body.Platform); err != nil {
		writeError(w, http.StatusInternalServerError, "could not register device")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"registered": true})
}

func (h *PushHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var body struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	token := strings.TrimSpace(body.Token)
	if token == "" {
		writeError(w, http.StatusBadRequest, "device token required")
		return
	}
	if err := h.devices.Delete(r.Context(), userID, token); err != nil {
		writeError(w, http.StatusInternalServerError, "could not unregister device")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"registered": false})
}
