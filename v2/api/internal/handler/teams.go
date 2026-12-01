package handler

import (
	"encoding/json"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/mail"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/store"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type TeamHandler struct {
	teams  *store.TeamRepository
	users  *store.UserRepository
	mailer *mail.Service
	webURL string
}

func NewTeamHandler(teams *store.TeamRepository, users *store.UserRepository, mailer *mail.Service, webURL string) *TeamHandler {
	return &TeamHandler{teams: teams, users: users, mailer: mailer, webURL: webURL}
}

func (h *TeamHandler) List(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	list, err := h.teams.ListForUser(r.Context(), userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"teams": list})
}

func (h *TeamHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		return
	}
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Name) == "" {
		writeError(w, http.StatusBadRequest, "name required")
		return
	}
	t, err := h.teams.Create(r.Context(), userID, strings.TrimSpace(body.Name))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

func (h *TeamHandler) Members(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		return
	}
	teamID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid team id")
		return
	}
	if _, err := h.teams.Get(r.Context(), teamID, userID); err != nil {
		writeError(w, http.StatusNotFound, "team not found")
		return
	}
	list, err := h.teams.ListMembers(r.Context(), teamID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"members": list})
}

func (h *TeamHandler) Invite(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		return
	}
	teamID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid team id")
		return
	}
	t, err := h.teams.Get(r.Context(), teamID, userID)
	if err != nil {
		writeError(w, http.StatusNotFound, "team not found")
		return
	}
	var body struct {
		Email string `json:"email"`
		Role  string `json:"role"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Email == "" {
		writeError(w, http.StatusBadRequest, "email required")
		return
	}
	role := body.Role
	if role == "" {
		role = "member"
	}
	if err := h.teams.InviteByEmail(r.Context(), teamID, body.Email, role); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	inviter, _ := h.users.GetByID(r.Context(), userID)
	inviterEmail := ""
	if inviter != nil {
		inviterEmail = inviter.Email
	}
	subject, html := mail.TeamInviteEmail(h.webURL, t.Name, inviterEmail)
	_ = h.mailer.Send(r.Context(), body.Email, subject, html)
	writeJSON(w, http.StatusOK, map[string]any{"invited": true})
}
