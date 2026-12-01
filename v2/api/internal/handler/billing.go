package handler

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/billing"
	"telegram-drive/v2/api/internal/middleware"
	"telegram-drive/v2/api/internal/payment"
	"telegram-drive/v2/api/internal/store"

	"github.com/google/uuid"
)

type BillingHandler struct {
	gateways *store.PaymentGatewayRepository
	plans    *store.SubscriptionPlanRepository
	users    *store.UserRepository
	billing  *billing.Service
	registry *payment.Registry
	encKey   []byte
}

func NewBillingHandler(
	gateways *store.PaymentGatewayRepository,
	plans *store.SubscriptionPlanRepository,
	users *store.UserRepository,
	billingSvc *billing.Service,
	registry *payment.Registry,
	encKey []byte,
) *BillingHandler {
	return &BillingHandler{gateways: gateways, plans: plans, users: users, billing: billingSvc, registry: registry, encKey: encKey}
}

func (h *BillingHandler) ListPlans(w http.ResponseWriter, r *http.Request) {
	list, err := h.plans.List(r.Context(), true)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plans": list})
}

func (h *BillingHandler) ListActiveGateways(w http.ResponseWriter, r *http.Request) {
	_ = h.gateways.SyncConfigured(r.Context(), h.registry.ConfiguredIDs())
	list, err := h.gateways.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	active := make([]store.PaymentGateway, 0)
	for _, g := range list {
		if g.Enabled && g.Configured {
			active = append(active, g)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"gateways": active})
}

func (h *BillingHandler) CreateCheckout(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	email, _ := middleware.UserEmailFromContext(r.Context())

	var body struct {
		GatewayID string `json:"gateway_id"`
		Plan      string `json:"plan"`
		Currency  string `json:"currency"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.GatewayID = strings.TrimSpace(body.GatewayID)
	body.Plan = strings.TrimSpace(body.Plan)
	if body.GatewayID == "" || body.Plan == "" {
		writeError(w, http.StatusBadRequest, "gateway_id and plan required")
		return
	}

	g, err := h.gateways.Get(r.Context(), body.GatewayID)
	if err != nil || !g.Enabled || !g.Configured {
		writeError(w, http.StatusBadRequest, "gateway not available")
		return
	}

	cur := body.Currency
	if g.Region == "BD" && cur == "" {
		cur = "BDT"
	}
	amount, currency, err := h.billing.PlanPrice(r.Context(), body.Plan, cur)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tranID := fmt.Sprintf("td-%s-%s", userID.String()[:8], uuid.New().String()[:8])
	result, err := h.registry.CreateCheckout(r.Context(), body.GatewayID, payment.CheckoutRequest{
		UserID:   userID,
		Email:    email,
		Plan:     body.Plan,
		Amount:   amount,
		Currency: currency,
		TranID:   tranID,
	})
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}

	checkoutID := uuid.New().String()
	_ = h.gateways.CreateCheckout(r.Context(), store.PaymentCheckout{
		ID:          checkoutID,
		UserID:      userID.String(),
		GatewayID:   body.GatewayID,
		Plan:        body.Plan,
		AmountCents: amount,
		Currency:    currency,
		ExternalID:  result.ExternalID,
		Status:      "pending",
		CheckoutURL: result.CheckoutURL,
		TranID:      tranID,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"checkout_id":  checkoutID,
		"checkout_url": result.CheckoutURL,
		"gateway_id":   body.GatewayID,
		"tran_id":      tranID,
		"session_key":  result.SessionKey,
	})
}
