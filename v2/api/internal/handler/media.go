package handler

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/telegram"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

const mediaTokenTTL = 2 * time.Hour

type MediaHandler struct {
	drive  *telegram.DriveService
	tokens *auth.TokenService
}

func NewMediaHandler(drive *telegram.DriveService, tokens *auth.TokenService) *MediaHandler {
	return &MediaHandler{drive: drive, tokens: tokens}
}

// IssueStreamToken returns a short-lived URL on the API host (no hardcoded port).
func (h *MediaHandler) IssueStreamToken(w http.ResponseWriter, r *http.Request) {
	userID, accountID, messageID, folderID, ok := h.parseMediaRequest(w, r)
	if !ok {
		return
	}

	token, exp, err := h.tokens.IssueMediaToken(userID, accountID, messageID, folderID, mediaTokenTTL)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not issue stream token")
		return
	}

	base := publicAPIBase(r)
	var streamURL string
	if folderID != nil {
		streamURL = fmt.Sprintf("%s/tg-accounts/%s/files/%d/stream?folder_id=%d&token=%s",
			base, accountID.String(), messageID, *folderID, token)
	} else {
		streamURL = fmt.Sprintf("%s/tg-accounts/%s/files/%d/stream?token=%s",
			base, accountID.String(), messageID, token)
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"token":      token,
		"stream_url": streamURL,
		"expires_at": exp.Format(time.RFC3339),
	})
}

func publicAPIBase(r *http.Request) string {
	if proto := r.Header.Get("X-Forwarded-Proto"); proto != "" {
		host := r.Host
		if h := r.Header.Get("X-Forwarded-Host"); h != "" {
			host = h
		}
		return proto + "://" + host
	}
	scheme := "http"
	if r.TLS != nil {
		scheme = "https"
	}
	return scheme + "://" + r.Host
}

// Stream serves media with Accept-Ranges and optional Range (206).
func (h *MediaHandler) Stream(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.parseMediaToken(w, r)
	if !ok {
		return
	}
	userID, _ := uuid.Parse(claims.UserID)
	accountID, _ := uuid.Parse(claims.AccountID)
	folderID, err := auth.FolderIDFromClaims(claims.FolderID)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	meta, err := h.drive.GetMediaMeta(r.Context(), userID, accountID, folderID, claims.MessageID)
	if err != nil {
		h.writeMediaError(w, err)
		return
	}

	w.Header().Set("Accept-Ranges", "bytes")
	w.Header().Set("Content-Type", meta.ContentType)
	if meta.Filename != "" {
		w.Header().Set("Content-Disposition", contentDisposition(meta.Filename))
	}
	w.Header().Set("Cache-Control", "private, max-age=120")

	start, end, hasRange := parseRangeHeader(r.Header.Get("Range"), meta.Size)
	if hasRange {
		w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", start, end, meta.Size))
		w.Header().Set("Content-Length", strconv.FormatInt(end-start+1, 10))
		w.WriteHeader(http.StatusPartialContent)
		if err := h.drive.StreamMedia(r.Context(), userID, accountID, folderID, claims.MessageID, start, end, w); err != nil {
			return
		}
		return
	}

	if meta.Size > 0 {
		w.Header().Set("Content-Length", strconv.FormatInt(meta.Size, 10))
	}
	w.WriteHeader(http.StatusOK)
	if err := h.drive.StreamMedia(r.Context(), userID, accountID, folderID, claims.MessageID, 0, -1, w); err != nil {
		return
	}
}

// Thumbnail returns a small image (Bearer or ?token=).
func (h *MediaHandler) Thumbnail(w http.ResponseWriter, r *http.Request) {
	userID, accountID, messageID, folderID, ok := h.authOrToken(w, r)
	if !ok {
		return
	}

	data, ctype, err := h.drive.FetchThumbnailBytes(r.Context(), userID, accountID, folderID, messageID)
	if err != nil {
		h.writeMediaError(w, err)
		return
	}
	w.Header().Set("Content-Type", ctype)
	w.Header().Set("Cache-Control", "private, max-age=300")
	_, _ = w.Write(data)
}

// Preview returns image bytes for modal preview (Bearer or ?token=).
func (h *MediaHandler) Preview(w http.ResponseWriter, r *http.Request) {
	userID, accountID, messageID, folderID, ok := h.authOrToken(w, r)
	if !ok {
		return
	}

	data, ctype, err := h.drive.FetchPreviewBytes(r.Context(), userID, accountID, folderID, messageID)
	if err != nil {
		h.writeMediaError(w, err)
		return
	}
	w.Header().Set("Content-Type", ctype)
	w.Header().Set("Cache-Control", "private, max-age=120")
	_, _ = w.Write(data)
}

func (h *MediaHandler) parseMediaRequest(w http.ResponseWriter, r *http.Request) (uuid.UUID, uuid.UUID, int64, *int64, bool) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return uuid.Nil, uuid.Nil, 0, nil, false
	}
	accountID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid account id")
		return uuid.Nil, uuid.Nil, 0, nil, false
	}
	messageID, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil || messageID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return uuid.Nil, uuid.Nil, 0, nil, false
	}
	folderID, err := telegram.ParseFolderIDQuery(r.URL.Query().Get("folder_id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return uuid.Nil, uuid.Nil, 0, nil, false
	}
	return userID, accountID, messageID, folderID, true
}

func (h *MediaHandler) parseMediaToken(w http.ResponseWriter, r *http.Request) (*auth.MediaTokenClaims, bool) {
	token := strings.TrimSpace(r.URL.Query().Get("token"))
	if token == "" {
		writeError(w, http.StatusForbidden, "missing stream token")
		return nil, false
	}
	claims, err := h.tokens.ParseMediaToken(token)
	if err != nil {
		writeError(w, http.StatusForbidden, "invalid stream token")
		return nil, false
	}
	accountID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil || claims.AccountID != accountID.String() {
		writeError(w, http.StatusForbidden, "token account mismatch")
		return nil, false
	}
	msgID, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil || claims.MessageID != msgID {
		writeError(w, http.StatusForbidden, "token message mismatch")
		return nil, false
	}
	return claims, true
}

func (h *MediaHandler) authOrToken(w http.ResponseWriter, r *http.Request) (uuid.UUID, uuid.UUID, int64, *int64, bool) {
	if token := strings.TrimSpace(r.URL.Query().Get("token")); token != "" {
		claims, err := h.tokens.ParseMediaToken(token)
		if err != nil {
			writeError(w, http.StatusForbidden, "invalid token")
			return uuid.Nil, uuid.Nil, 0, nil, false
		}
		userID, err := uuid.Parse(claims.UserID)
		if err != nil {
			writeError(w, http.StatusForbidden, "invalid token")
			return uuid.Nil, uuid.Nil, 0, nil, false
		}
		accountID, err := uuid.Parse(claims.AccountID)
		if err != nil {
			writeError(w, http.StatusForbidden, "invalid token")
			return uuid.Nil, uuid.Nil, 0, nil, false
		}
		folderID, err := auth.FolderIDFromClaims(claims.FolderID)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return uuid.Nil, uuid.Nil, 0, nil, false
		}
		return userID, accountID, claims.MessageID, folderID, true
	}
	return h.parseMediaRequest(w, r)
}

func (h *MediaHandler) writeMediaError(w http.ResponseWriter, err error) {
	msg := err.Error()
	lower := strings.ToLower(msg)
	switch {
	case strings.Contains(lower, "not an image"),
		strings.Contains(lower, "no media"),
		strings.Contains(lower, "empty thumbnail"):
		writeError(w, http.StatusNotFound, msg)
	case strings.Contains(lower, "flood"):
		writeError(w, http.StatusTooManyRequests, msg)
	default:
		writeError(w, http.StatusBadGateway, msg)
	}
}

func parseRangeHeader(header string, size int64) (start, end int64, ok bool) {
	if !strings.HasPrefix(header, "bytes=") || size <= 0 {
		return 0, 0, false
	}
	parts := strings.Split(strings.TrimPrefix(header, "bytes="), "-")
	if len(parts) != 2 {
		return 0, 0, false
	}
	start, err1 := strconv.ParseInt(strings.TrimSpace(parts[0]), 10, 64)
	if err1 != nil {
		return 0, 0, false
	}
	endStr := strings.TrimSpace(parts[1])
	endPos := size - 1
	if endStr != "" {
		var err2 error
		endPos, err2 = strconv.ParseInt(endStr, 10, 64)
		if err2 != nil {
			return 0, 0, false
		}
	}
	if start < 0 || endPos >= size || start > endPos {
		return 0, 0, false
	}
	return start, endPos, true
}
