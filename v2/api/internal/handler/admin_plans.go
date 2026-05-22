package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/store"

	"github.com/go-chi/chi/v5"
)

func (h *AdminHandler) ListPlans(w http.ResponseWriter, r *http.Request) {
	list, err := h.plans.List(r.Context(), false)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plans": list})
}

func (h *AdminHandler) CreatePlan(w http.ResponseWriter, r *http.Request) {
	var body store.SubscriptionPlan
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := validatePlanPayload(&body, true); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.plans.Create(r.Context(), body); errors.Is(err, store.ErrPlanSlugTaken) {
		writeError(w, http.StatusConflict, "plan slug already exists")
		return
	} else if errors.Is(err, store.ErrInvalidPlanSlug) {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "plan.create", nil, "api_key", map[string]any{"slug": body.Slug})
	p, _ := h.plans.GetBySlug(r.Context(), body.Slug)
	writeJSON(w, http.StatusCreated, p)
}

func (h *AdminHandler) UpdatePlan(w http.ResponseWriter, r *http.Request) {
	slug := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "slug")))
	var body store.SubscriptionPlan
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := validatePlanPayload(&body, false); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.plans.Update(r.Context(), slug, body); errors.Is(err, store.ErrPlanNotFound) {
		writeError(w, http.StatusNotFound, "plan not found")
		return
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "plan.update", nil, "api_key", map[string]any{"slug": slug})
	p, _ := h.plans.GetBySlug(r.Context(), slug)
	writeJSON(w, http.StatusOK, p)
}

func (h *AdminHandler) DeletePlan(w http.ResponseWriter, r *http.Request) {
	slug := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "slug")))
	if err := h.plans.Delete(r.Context(), slug); errors.Is(err, store.ErrPlanNotFound) {
		writeError(w, http.StatusNotFound, "plan not found")
		return
	} else if errors.Is(err, store.ErrPlanInUse) {
		writeError(w, http.StatusConflict, "plan is assigned to users; disable it instead")
		return
	} else if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	_ = h.audit.Log(r.Context(), "plan.delete", nil, "api_key", map[string]any{"slug": slug})
	w.WriteHeader(http.StatusNoContent)
}

func validatePlanPayload(p *store.SubscriptionPlan, requireSlug bool) error {
	if requireSlug {
		if _, err := store.NormalizePlanSlug(p.Slug); err != nil {
			return err
		}
	}
	p.DisplayName = strings.TrimSpace(p.DisplayName)
	if p.DisplayName == "" {
		return errors.New("display_name required")
	}
	if p.MaxTelegramAccounts < 1 {
		return errors.New("max_telegram_accounts must be at least 1")
	}
	if p.PriceUSDCents < 0 || p.PriceBDTCents < 0 {
		return errors.New("prices cannot be negative")
	}
	if p.Features == nil {
		p.Features = []string{}
	}
	return nil
}
