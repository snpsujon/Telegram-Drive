package handler

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/store"
	"telegram-drive/v2/api/internal/telegram"

	"github.com/go-chi/chi/v5"
)

type ShareHandler struct {
	shares *store.ShareLinkRepository
	drive  *telegram.DriveService
}

func NewShareHandler(shares *store.ShareLinkRepository, drive *telegram.DriveService) *ShareHandler {
	return &ShareHandler{shares: shares, drive: drive}
}

func (h *ShareHandler) loadShare(w http.ResponseWriter, r *http.Request) (*store.ShareLink, bool) {
	token := strings.TrimSpace(chi.URLParam(r, "token"))
	if token == "" {
		writeError(w, http.StatusBadRequest, "token required")
		return nil, false
	}
	link, err := h.shares.GetByTokenHash(r.Context(), auth.HashOpaqueToken(token))
	if err != nil {
		writeError(w, http.StatusNotFound, "link not found or expired")
		return nil, false
	}
	if link.ExpiresAt != nil && link.ExpiresAt.Before(time.Now()) {
		writeError(w, http.StatusNotFound, "link expired")
		return nil, false
	}
	if link.MaxDownloads != nil && link.DownloadCount >= *link.MaxDownloads {
		writeError(w, http.StatusNotFound, "download limit reached")
		return nil, false
	}
	return link, true
}

func (h *ShareHandler) PublicInfo(w http.ResponseWriter, r *http.Request) {
	link, ok := h.loadShare(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"file_name":         link.FileName,
		"requires_password": link.PasswordHash != nil,
		"expires_at":        link.ExpiresAt,
	})
}

func (h *ShareHandler) PublicDownload(w http.ResponseWriter, r *http.Request) {
	link, ok := h.loadShare(w, r)
	if !ok {
		return
	}
	if link.PasswordHash != nil {
		pw := r.URL.Query().Get("password")
		if r.Method == http.MethodPost {
			var body struct {
				Password string `json:"password"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body.Password != "" {
				pw = body.Password
			}
		}
		if !auth.CheckPassword(*link.PasswordHash, pw) {
			writeError(w, http.StatusUnauthorized, "invalid password")
			return
		}
	}
	_ = h.shares.IncrementDownload(r.Context(), link.ID)

	transferID := "share-" + link.ID.String()
	err := h.drive.DownloadFile(
		r.Context(), link.UserID, link.TelegramAccountID, link.FolderID, link.MessageID, transferID,
		func(meta telegram.DownloadMeta) {
			w.Header().Set("Content-Type", meta.ContentType)
			w.Header().Set("Content-Disposition", contentDisposition(meta.Filename))
		},
		w,
	)
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
	}
}
