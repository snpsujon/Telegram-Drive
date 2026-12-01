package handler

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

func (h *DriveHandler) SearchFiles(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" {
		writeError(w, http.StatusBadRequest, "q required")
		return
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	files, err := h.drive.SearchFiles(r.Context(), userID, accountID, q, limit)
	if err != nil {
		h.writeDriveError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"files": files})
}

func (h *DriveHandler) MoveFiles(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}
	var body struct {
		MessageIDs     []int  `json:"message_ids"`
		SourceFolderID *int64 `json:"source_folder_id"`
		TargetFolderID *int64 `json:"target_folder_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if len(body.MessageIDs) == 0 {
		writeError(w, http.StatusBadRequest, "message_ids required")
		return
	}
	if err := h.drive.MoveFiles(r.Context(), userID, accountID, body.MessageIDs, body.SourceFolderID, body.TargetFolderID); err != nil {
		h.writeDriveError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (h *DriveHandler) CreateShareLink(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}
	messageID, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return
	}
	var body struct {
		FolderID      *int64 `json:"folder_id"`
		FileName      string `json:"file_name"`
		Password      string `json:"password"`
		ExpiresHours  int    `json:"expires_hours"`
		MaxDownloads  int    `json:"max_downloads"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)

	plain, hash, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "token error")
		return
	}
	var expires *time.Time
	if body.ExpiresHours > 0 {
		t := time.Now().Add(time.Duration(body.ExpiresHours) * time.Hour)
		expires = &t
	}
	var pwHash *string
	if body.Password != "" {
		h, err := auth.HashPassword(body.Password)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "hash error")
			return
		}
		pwHash = &h
	}
	var maxDL *int
	if body.MaxDownloads > 0 {
		maxDL = &body.MaxDownloads
	}
	link, err := h.shares.Create(r.Context(), store.ShareLink{
		UserID: userID, TelegramAccountID: accountID, MessageID: messageID,
		FolderID: body.FolderID, FileName: body.FileName, TokenHash: hash,
		PasswordHash: pwHash, ExpiresAt: expires, MaxDownloads: maxDL,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	base := strings.TrimRight(h.webAppURL, "/")
	writeJSON(w, http.StatusCreated, map[string]any{
		"id":       link.ID.String(),
		"url":      base + "/share/" + plain,
		"token":    plain,
		"expires":  expires,
	})
}

func (h *DriveHandler) ListShareLinks(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	list, err := h.shares.ListForUser(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	items := make([]map[string]any, 0, len(list))
	for _, link := range list {
		row := map[string]any{
			"id":                  link.ID.String(),
			"telegram_account_id": link.TelegramAccountID.String(),
			"message_id":          link.MessageID,
			"file_name":           link.FileName,
			"download_count":      link.DownloadCount,
		}
		if link.FolderID != nil {
			row["folder_id"] = *link.FolderID
		}
		if link.ExpiresAt != nil {
			row["expires_at"] = link.ExpiresAt
		}
		if link.MaxDownloads != nil {
			row["max_downloads"] = *link.MaxDownloads
		}
		items = append(items, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"shares": items})
}

func (h *DriveHandler) DeleteShareLink(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "shareId"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	if err := h.shares.Delete(r.Context(), userID, id); err != nil {
		writeError(w, http.StatusNotFound, "not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
