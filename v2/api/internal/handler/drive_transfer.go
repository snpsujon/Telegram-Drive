package handler

import (
	"context"
	"fmt"
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/telegram"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

const maxUploadBytes = 500 << 20 // 500 MiB per file

// TransferEvents streams SSE progress for ?transfer_id=.
func (h *DriveHandler) TransferEvents(w http.ResponseWriter, r *http.Request) {
	if _, _, ok := h.parseAccount(w, r); !ok {
		return
	}
	h.hub.ServeSSE(w, r)
}

func (h *DriveHandler) UploadFile(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	if err := r.ParseMultipartForm(32 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form")
		return
	}

	transferID := strings.TrimSpace(r.FormValue("transfer_id"))
	if transferID == "" {
		writeError(w, http.StatusBadRequest, "transfer_id required")
		return
	}

	folderID, err := telegram.ParseFolderIDQuery(r.FormValue("folder_id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "file field required")
		return
	}
	defer file.Close()

	filename := resolveUploadFilename(r.FormValue("filename"), header.Filename)

	if header.Size > maxUploadBytes {
		writeError(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("file exceeds %d MiB limit", maxUploadBytes>>20))
		return
	}
	if !h.checkBandwidth(w, r, userID, header.Size) {
		return
	}

	size := header.Size
	if size <= 0 {
		size = -1
	}

	err = h.drive.UploadFile(
		r.Context(), userID, accountID, folderID, transferID, filename, size,
		io.LimitReader(file, maxUploadBytes),
	)
	if err != nil {
		h.writeDriveError(w, err)
		return
	}
	if h.users != nil && header.Size > 0 {
		_ = h.users.AddUsageBytes(r.Context(), userID, header.Size, 0)
	}
	h.logTransfer(r.Context(), userID, &accountID, "upload", filename, "completed", header.Size)
	h.notifyTransferComplete(userID, "upload", filename)

	writeJSON(w, http.StatusOK, map[string]any{
		"success":     true,
		"transfer_id": transferID,
		"name":        filename,
	})
}

func (h *DriveHandler) DownloadFile(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	messageID, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil || messageID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return
	}

	folderID, err := telegram.ParseFolderIDQuery(r.URL.Query().Get("folder_id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	transferID := strings.TrimSpace(r.URL.Query().Get("transfer_id"))
	if transferID == "" {
		writeError(w, http.StatusBadRequest, "transfer_id required")
		return
	}
	if !h.checkBandwidth(w, r, userID, 1) {
		return
	}

	headersSet := false
	var downloaded int64
	var downloadedName string
	err = h.drive.DownloadFile(
		r.Context(), userID, accountID, folderID, messageID, transferID,
		func(meta telegram.DownloadMeta) {
			w.Header().Set("Content-Type", meta.ContentType)
			w.Header().Set("Content-Disposition", contentDisposition(meta.Filename))
			downloaded = meta.Size
			downloadedName = meta.Filename
			headersSet = true
		},
		w,
	)
	if err != nil {
		if !headersSet {
			h.writeDriveError(w, err)
		}
		return
	}
	if h.users != nil && downloaded > 0 {
		_ = h.users.AddUsageBytes(r.Context(), userID, 0, downloaded)
	}
	h.logTransfer(r.Context(), userID, &accountID, "download", downloadedName, "completed", downloaded)
	h.notifyTransferComplete(userID, "download", downloadedName)
}

func (h *DriveHandler) checkBandwidth(w http.ResponseWriter, r *http.Request, userID uuid.UUID, additional int64) bool {
	if h.billing == nil {
		return true
	}
	ok, over, err := h.billing.BandwidthAllowed(r.Context(), userID, additional)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not check usage")
		return false
	}
	if !ok && over != nil {
		writeJSON(w, http.StatusPaymentRequired, map[string]any{
			"error":      over.Error(),
			"code":       "BANDWIDTH_LIMIT",
			"used_bytes": over.UsedBytes,
			"max_bytes":  over.MaxBytes,
			"plan":       over.Plan,
		})
		return false
	}
	return true
}

func (h *DriveHandler) logTransfer(ctx context.Context, userID uuid.UUID, accountID *uuid.UUID, kind, fileName, status string, bytes int64) {
	if h.activity == nil {
		return
	}
	_ = h.activity.LogTransfer(ctx, userID, accountID, kind, fileName, status, bytes)
}

func (h *DriveHandler) notifyTransferComplete(userID uuid.UUID, kind, fileName string) {
	if h.push == nil {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		h.push.NotifyTransferCompleted(ctx, userID, kind, fileName)
	}()
}

func (h *DriveHandler) DeleteFile(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	messageID, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil || messageID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return
	}

	folderID, err := telegram.ParseFolderIDQuery(r.URL.Query().Get("folder_id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.drive.DeleteFile(r.Context(), userID, accountID, folderID, messageID); err != nil {
		h.writeDriveError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func resolveUploadFilename(formName, headerName string) string {
	for _, raw := range []string{formName, headerName} {
		name := filepath.Base(strings.TrimSpace(raw))
		if name == "" || name == "." || name == "file" {
			continue
		}
		return name
	}
	return "upload.bin"
}

func contentDisposition(filename string) string {
	safe := strings.Map(func(r rune) rune {
		if r < 32 || r == '"' || r == '\\' {
			return '_'
		}
		return r
	}, filename)
	if safe == "" {
		safe = "download"
	}
	return mime.FormatMediaType("attachment", map[string]string{"filename": safe})
}
