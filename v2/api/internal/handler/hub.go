package handler

import (
	"net/http"
	"strconv"
	"strings"

	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"
	"telegram-drive/v2/api/internal/telegram"
)

type HubHandler struct {
	drive    *telegram.DriveService
	accounts *store.TelegramAccountRepository
	users    *store.UserRepository
	activity *store.ActivityRepository
	billing  *billing.Service
}

func NewHubHandler(
	drive *telegram.DriveService,
	accounts *store.TelegramAccountRepository,
	users *store.UserRepository,
	activity *store.ActivityRepository,
	billingSvc *billing.Service,
) *HubHandler {
	return &HubHandler{drive: drive, accounts: accounts, users: users, activity: activity, billing: billingSvc}
}

func (h *HubHandler) UnifiedSearch(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" {
		writeError(w, http.StatusBadRequest, "q required")
		return
	}
	perAccount, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if perAccount <= 0 {
		perAccount = 15
	}

	accounts, err := h.accounts.ListByUserID(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	type hit struct {
		AccountID    string         `json:"account_id"`
		AccountLabel string         `json:"account_label"`
		File         telegram.File  `json:"file"`
	}
	var results []hit
	for _, acc := range accounts {
		if acc.Status != store.StatusLinked {
			continue
		}
		files, err := h.drive.SearchFiles(r.Context(), userID, acc.ID, q, perAccount)
		if err != nil {
			continue
		}
		for _, f := range files {
			results = append(results, hit{
				AccountID:    acc.ID.String(),
				AccountLabel: acc.Label,
				File:         f,
			})
			mime := ""
			if f.MimeType != nil {
				mime = *f.MimeType
			}
			_ = h.activity.UpsertRecent(r.Context(), userID, acc.ID, f.ID, f.FolderID, f.Name, mime, int64(f.Size))
		}
	}
	if results == nil {
		results = []hit{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"query": q, "results": results})
}

func (h *HubHandler) RecentFiles(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	list, err := h.activity.ListRecent(r.Context(), userID, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if list == nil {
		list = []store.RecentFile{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"recent": list})
}

func (h *HubHandler) TransferHistory(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	list, err := h.activity.ListTransfers(r.Context(), userID, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if list == nil {
		list = []store.TransferLog{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"transfers": list})
}

func (h *HubHandler) Dashboard(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	summary, err := h.users.GetUsageSummary(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	accounts, _ := h.accounts.ListByUserID(r.Context(), userID)
	linked := 0
	for _, a := range accounts {
		if a.Status == store.StatusLinked {
			linked++
		}
	}
	recent, _ := h.activity.ListRecent(r.Context(), userID, 8)
	transfers, _ := h.activity.ListTransfers(r.Context(), userID, 10)
	if recent == nil {
		recent = []store.RecentFile{}
	}
	if transfers == nil {
		transfers = []store.TransferLog{}
	}
	_, limit, _ := h.billing.AccountLimitForUser(r.Context(), userID)
	writeJSON(w, http.StatusOK, map[string]any{
		"usage":            summary,
		"accounts_total":   len(accounts),
		"accounts_linked":  linked,
		"account_limit":    limit,
		"recent_files":     recent,
		"recent_transfers": transfers,
	})
}
