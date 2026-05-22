package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"telegram-drive/v2/api/internal/store"
)

const serviceVersion = "0.1.0"

type Health struct {
	db *store.DB
}

func NewHealth(db *store.DB) *Health {
	return &Health{db: db}
}

type healthResponse struct {
	Status   string `json:"status"`
	Service  string `json:"service"`
	Version  string `json:"version"`
	Database string `json:"database,omitempty"`
}

func (h *Health) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	resp := healthResponse{
		Status:  "ok",
		Service: "telegram-drive-api",
		Version: serviceVersion,
	}

	if h.db != nil {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		if err := h.db.Ping(ctx); err != nil {
			resp.Status = "degraded"
			resp.Database = "unreachable"
			w.WriteHeader(http.StatusServiceUnavailable)
		} else {
			resp.Database = "connected"
		}
	} else {
		resp.Database = "not_configured"
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}
