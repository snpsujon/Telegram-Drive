package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"
	"telegram-drive/v2/api/internal/telegram"
	"telegram-drive/v2/api/internal/transfer"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type DriveHandler struct {
	drive *telegram.DriveService
	hub   *transfer.Hub
}

func NewDriveHandler(drive *telegram.DriveService, hub *transfer.Hub) *DriveHandler {
	return &DriveHandler{drive: drive, hub: hub}
}

func (h *DriveHandler) ListFolders(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	folders, err := h.drive.ScanFolders(r.Context(), userID, accountID)
	if err != nil {
		h.writeDriveError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"folders": folders})
}

func (h *DriveHandler) CreateFolder(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		writeError(w, http.StatusBadRequest, "name required")
		return
	}

	folder, err := h.drive.CreateFolder(r.Context(), userID, accountID, body.Name)
	if err != nil {
		h.writeDriveError(w, err)
		return
	}

	writeJSON(w, http.StatusCreated, folder)
}

func (h *DriveHandler) ListFiles(w http.ResponseWriter, r *http.Request) {
	userID, accountID, ok := h.parseAccount(w, r)
	if !ok {
		return
	}

	folderID, err := telegram.ParseFolderIDQuery(r.URL.Query().Get("folder_id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	files, err := h.drive.ListFiles(r.Context(), userID, accountID, folderID)
	if err != nil {
		h.writeDriveError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"files": files})
}

func (h *DriveHandler) parseAccount(w http.ResponseWriter, r *http.Request) (uuid.UUID, uuid.UUID, bool) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return uuid.Nil, uuid.Nil, false
	}
	accountID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid account id")
		return uuid.Nil, uuid.Nil, false
	}
	return userID, accountID, true
}

func (h *DriveHandler) writeDriveError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, store.ErrTelegramAccountNotFound):
		writeError(w, http.StatusNotFound, "account not found")
	case errors.Is(err, telegram.ErrNotLinked):
		writeError(w, http.StatusConflict, "link Telegram account first")
	default:
		writeError(w, http.StatusBadGateway, err.Error())
	}
}
