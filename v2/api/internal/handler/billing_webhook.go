package handler

import (
	"encoding/json"
	"io"
	"log"
	"net/http"
	"strings"

	"telegram-drive/v2/api/internal/payment"
)

func (h *BillingHandler) StripeWebhook(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeError(w, http.StatusBadRequest, "read body failed")
		return
	}

	env := payment.LoadEnvConfig()
	if merged, err := h.gateways.MergeEnvFromDB(r.Context(), env, h.encKey); err == nil {
		env = merged
	}
	if env.StripeWebhook == "" {
		writeError(w, http.StatusServiceUnavailable, "stripe webhook secret not configured")
		return
	}
	if !verifyStripeSignature(body, r.Header.Get("Stripe-Signature"), env.StripeWebhook) {
		writeError(w, http.StatusBadRequest, "invalid signature")
		return
	}

	var evt struct {
		Type string `json:"type"`
		Data struct {
			Object struct {
				ID                 string            `json:"id"`
				ClientReferenceID  string            `json:"client_reference_id"`
				PaymentStatus      string            `json:"payment_status"`
				Status             string            `json:"status"`
				Metadata           map[string]string `json:"metadata"`
			} `json:"object"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &evt); err != nil {
		writeError(w, http.StatusBadRequest, "invalid event")
		return
	}

	switch evt.Type {
	case "checkout.session.completed":
		obj := evt.Data.Object
		if obj.PaymentStatus != "paid" && obj.Status != "complete" {
			w.WriteHeader(http.StatusOK)
			return
		}
		tranID := obj.ClientReferenceID
		userID, plan, err := h.gateways.CompleteCheckout(r.Context(), obj.ID, tranID)
		if err != nil {
			log.Printf("stripe checkout complete: %v", err)
			w.WriteHeader(http.StatusOK)
			return
		}
		if plan == "" && obj.Metadata != nil {
			plan = obj.Metadata["plan"]
		}
		if plan != "" {
			if err := h.users.UpdatePlan(r.Context(), userID, plan); err != nil {
				log.Printf("stripe plan update: %v", err)
			}
		}
	case "checkout.session.expired":
		_ = h.gateways.MarkCheckoutFailed(r.Context(), evt.Data.Object.ID)
	}

	w.WriteHeader(http.StatusOK)
}

func verifyStripeSignature(payload []byte, header, secret string) bool {
	if header == "" || secret == "" {
		return false
	}
	var ts, sig string
	for _, part := range strings.Split(header, ",") {
		kv := strings.SplitN(strings.TrimSpace(part), "=", 2)
		if len(kv) != 2 {
			continue
		}
		switch kv[0] {
		case "t":
			ts = kv[1]
		case "v1":
			sig = kv[1]
		}
	}
	if ts == "" || sig == "" {
		return false
	}
	return payment.StripeVerifySignature(payload, ts, sig, secret)
}
