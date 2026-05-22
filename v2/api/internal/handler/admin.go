package handler

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"telegram-drive/v2/api/internal/auth"
	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/payment"
	"telegram-drive/v2/api/internal/store"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

const impersonationTTL = 30 * time.Minute

type AdminHandler struct {
	gateways *store.PaymentGatewayRepository
	plans    *store.SubscriptionPlanRepository
	users    *store.UserRepository
	audit    *store.AdminAuditRepository
	billing  *billing.Service
	registry *payment.Registry
	tokens   *auth.TokenService
	encKey   []byte
}

func NewAdminHandler(
	gateways *store.PaymentGatewayRepository,
	plans *store.SubscriptionPlanRepository,
	users *store.UserRepository,
	audit *store.AdminAuditRepository,
	billingSvc *billing.Service,
	registry *payment.Registry,
	tokens *auth.TokenService,
	encKey []byte,
) *AdminHandler {
	return &AdminHandler{
		gateways: gateways,
		plans:    plans,
		users:    users,
		audit:    audit,
		billing:  billingSvc,
		registry: registry,
		tokens:   tokens,
		encKey:   encKey,
	}
}

func (h *AdminHandler) Overview(w http.ResponseWriter, r *http.Request) {
	userCount, _ := h.users.Count(r.Context())
	gateways, _ := h.gateways.List(r.Context())
	checkouts, _ := h.gateways.ListCheckouts(r.Context(), 10)
	audit, _ := h.audit.ListRecent(r.Context(), 10)

	enabledGW := 0
	for _, g := range gateways {
		if g.Enabled && g.Configured {
			enabledGW++
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"users_total":        userCount,
		"gateways_enabled":   enabledGW,
		"gateways_total":     len(gateways),
		"recent_checkouts":   checkouts,
		"recent_audit":       audit,
	})
}

func (h *AdminHandler) ListGateways(w http.ResponseWriter, r *http.Request) {
	_ = h.syncConfigured(r)
	list, err := h.gateways.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"gateways": list})
}

func (h *AdminHandler) SyncGateways(w http.ResponseWriter, r *http.Request) {
	imported, err := h.reloadRegistry(r)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "gateways.sync", nil, "api_key", map[string]any{"imported_from_env": imported})
	list, err := h.gateways.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"gateways": list, "synced": true, "imported_from_env": imported})
}

func (h *AdminHandler) GetGatewayConfig(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	g, err := h.gateways.Get(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "gateway not found")
		return
	}
	env := payment.LoadEnvConfig()
	if merged, err := h.gateways.MergeEnvFromDB(r.Context(), env, h.encKey); err == nil {
		env = merged
	}
	var dbCfg *payment.GatewayDBConfig
	if cfg, err := h.gateways.LoadGatewayDBConfig(r.Context(), id, h.encKey); err == nil {
		dbCfg = cfg
	}
	writeJSON(w, http.StatusOK, payment.BuildAdminConfigView(id, dbCfg, env, g.Sandbox))
}

func (h *AdminHandler) PutGatewayConfig(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if len(payment.SchemaForGateway(id)) == 0 {
		writeError(w, http.StatusNotFound, "gateway not found")
		return
	}
	g, err := h.gateways.Get(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "gateway not found")
		return
	}
	var body struct {
		Sandbox *bool             `json:"sandbox"`
		Fields  map[string]string `json:"fields"`
		Clear   bool              `json:"clear"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Clear {
		if err := h.gateways.ClearEncryptedConfig(r.Context(), id); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		_ = h.audit.Log(r.Context(), "gateway.config.clear", nil, "api_key", map[string]any{"gateway_id": id})
		if _, err := h.reloadRegistry(r); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		g, _ = h.gateways.Get(r.Context(), id)
		writeJSON(w, http.StatusOK, g)
		return
	}

	existing := payment.GatewayDBConfig{Sandbox: g.Sandbox, Fields: map[string]string{}}
	if prev, err := h.gateways.LoadGatewayDBConfig(r.Context(), id, h.encKey); err == nil && prev != nil {
		existing = *prev
	}
	sandbox := existing.Sandbox
	if body.Sandbox != nil {
		sandbox = *body.Sandbox
	}
	merged := payment.MergeGatewayUpdate(existing, body.Fields, &sandbox)

	// Keep prior secret values when client sends empty string (password fields left blank).
	for _, def := range payment.SchemaForGateway(id) {
		if !def.Secret {
			continue
		}
		if body.Fields == nil {
			continue
		}
		if _, ok := body.Fields[def.Key]; !ok {
			continue
		}
		if body.Fields[def.Key] == "" && existing.Fields[def.Key] != "" {
			merged.Fields[def.Key] = existing.Fields[def.Key]
		}
	}

	if err := h.gateways.SaveGatewayDBConfig(r.Context(), id, merged, h.encKey); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "gateway.config.update", nil, "api_key", map[string]any{"gateway_id": id})
	if _, err := h.reloadRegistry(r); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	g, _ = h.gateways.Get(r.Context(), id)
	env := payment.LoadEnvConfig()
	if mergedEnv, err := h.gateways.MergeEnvFromDB(r.Context(), env, h.encKey); err == nil {
		env = mergedEnv
	}
	var dbCfg *payment.GatewayDBConfig
	if cfg, err := h.gateways.LoadGatewayDBConfig(r.Context(), id, h.encKey); err == nil {
		dbCfg = cfg
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"gateway": g,
		"config":  payment.BuildAdminConfigView(id, dbCfg, env, g.Sandbox),
	})
}

func (h *AdminHandler) PatchGateway(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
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
	g, err := h.gateways.Get(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "gateway not found")
		return
	}
	if *body.Enabled && !g.Configured {
		writeError(w, http.StatusBadRequest, "cannot enable: gateway not configured")
		return
	}
	if err := h.gateways.SetEnabled(r.Context(), id, *body.Enabled); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "gateway.toggle", nil, "api_key", map[string]any{"gateway_id": id, "enabled": *body.Enabled})
	g.Enabled = *body.Enabled
	writeJSON(w, http.StatusOK, g)
}

func (h *AdminHandler) ListCheckouts(w http.ResponseWriter, r *http.Request) {
	list, err := h.gateways.ListCheckouts(r.Context(), 100)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"checkouts": list})
}

func (h *AdminHandler) ListUsers(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page := parseQueryInt(q.Get("page"), 1)
	perPage := parseQueryInt(q.Get("per_page"), 20)

	result, err := h.users.ListPaginated(r.Context(), store.UserListFilter{
		Search:  q.Get("search"),
		Plan:    q.Get("plan"),
		Status:  q.Get("status"),
		Role:    q.Get("role"),
		Page:    page,
		PerPage: perPage,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *AdminHandler) GetUser(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	user, err := h.users.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "user not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"id":         user.ID.String(),
		"email":      user.Email,
		"plan":       user.Plan,
		"role":       user.Role,
		"suspended":  user.SuspendedAt != nil,
		"created_at": user.CreatedAt,
	})
}

func (h *AdminHandler) PatchUser(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	var body struct {
		Plan            *string `json:"plan"`
		Suspended       *bool   `json:"suspended"`
		TgAccountLimit  *int    `json:"tg_account_limit"`
		ClearTgLimit    *bool   `json:"clear_tg_account_limit"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Plan != nil {
		slug := strings.ToLower(strings.TrimSpace(*body.Plan))
		if err := h.billing.ValidatePlanSlug(r.Context(), slug); err != nil {
			writeError(w, http.StatusBadRequest, "unknown plan slug")
			return
		}
		if err := h.users.UpdatePlan(r.Context(), id, slug); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		_ = h.audit.Log(r.Context(), "user.plan", &id, "api_key", map[string]any{"plan": slug})
	}
	if body.Suspended != nil {
		if err := h.users.SetSuspended(r.Context(), id, *body.Suspended); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		action := "user.unsuspend"
		if *body.Suspended {
			action = "user.suspend"
		}
		_ = h.audit.Log(r.Context(), action, &id, "api_key", nil)
	}
	if body.ClearTgLimit != nil && *body.ClearTgLimit {
		if err := h.users.SetTgAccountLimitOverride(r.Context(), id, nil); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		_ = h.audit.Log(r.Context(), "user.tg_limit_clear", &id, "api_key", nil)
	} else if body.TgAccountLimit != nil {
		limit := *body.TgAccountLimit
		var override *int
		if limit > 0 {
			override = &limit
		}
		if err := h.users.SetTgAccountLimitOverride(r.Context(), id, override); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		_ = h.audit.Log(r.Context(), "user.tg_limit", &id, "api_key", map[string]any{"limit": limit})
	}
	user, err := h.users.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "user not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"id":        user.ID.String(),
		"email":     user.Email,
		"plan":      user.Plan,
		"suspended": user.SuspendedAt != nil,
	})
}

func (h *AdminHandler) ImpersonateUser(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid user id")
		return
	}
	user, err := h.users.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "user not found")
		return
	}
	if user.SuspendedAt != nil {
		writeError(w, http.StatusForbidden, "cannot impersonate suspended user")
		return
	}
	access, exp, err := h.tokens.IssueImpersonationAccess(user.ID, user.Email, impersonationTTL)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not issue token")
		return
	}
	_ = h.audit.Log(r.Context(), "user.impersonate", &id, "api_key", map[string]any{"email": user.Email})

	writeJSON(w, http.StatusOK, map[string]any{
		"access_token":  access,
		"expires_at":    exp,
		"token_type":    "Bearer",
		"impersonation": true,
		"user": map[string]any{
			"id":    user.ID.String(),
			"email": user.Email,
			"plan":  user.Plan,
		},
	})
}

func (h *AdminHandler) ListAudit(w http.ResponseWriter, r *http.Request) {
	list, err := h.audit.ListRecent(r.Context(), 100)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"entries": list})
}

func (h *AdminHandler) syncConfigured(r *http.Request) error {
	if _, err := h.reloadRegistry(r); err != nil {
		return err
	}
	return nil
}

func (h *AdminHandler) reloadRegistry(r *http.Request) (imported int, err error) {
	env := payment.LoadEnvConfig()
	imported, err = h.gateways.ImportEnvCredentials(r.Context(), env, h.encKey)
	if err != nil {
		return 0, err
	}
	env, err = h.gateways.MergeEnvFromDB(r.Context(), env, h.encKey)
	if err != nil {
		return imported, err
	}
	h.registry.Reload(env)
	if err := h.gateways.SyncConfigured(r.Context(), h.registry.ConfiguredIDs()); err != nil {
		return imported, err
	}
	return imported, nil
}

func parseQueryInt(s string, fallback int) int {
	if s == "" {
		return fallback
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 1 {
		return fallback
	}
	return n
}
