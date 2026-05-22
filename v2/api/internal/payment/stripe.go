package payment

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
)

type stripeProvider struct {
	env EnvConfig
}

func (p *stripeProvider) ID() string { return "stripe" }

func (p *stripeProvider) Configured() bool {
	return p.env.StripeSecret != "" && strings.HasPrefix(p.env.StripeSecret, "sk_")
}

func (p *stripeProvider) CreateCheckout(ctx context.Context, req CheckoutRequest) (*CheckoutResult, error) {
	form := url.Values{}
	form.Set("mode", "payment")
	form.Set("success_url", p.env.WebAppURL+"/billing/success?gateway=stripe&tran_id="+req.TranID)
	form.Set("cancel_url", p.env.WebAppURL+"/billing/cancel?gateway=stripe")
	form.Set("client_reference_id", req.TranID)
	form.Set("customer_email", req.Email)
	if p.env.StripePricePro != "" && req.Plan == "pro" {
		form.Set("line_items[0][price]", p.env.StripePricePro)
		form.Set("line_items[0][quantity]", "1")
	} else {
		form.Set("line_items[0][price_data][currency]", strings.ToLower(req.Currency))
		form.Set("line_items[0][price_data][unit_amount]", fmt.Sprintf("%d", req.Amount))
		form.Set("line_items[0][price_data][product_data][name]", "Telegram Drive "+req.Plan)
		form.Set("line_items[0][quantity]", "1")
	}
	form.Set("metadata[plan]", req.Plan)
	form.Set("metadata[user_id]", req.UserID.String())

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.stripe.com/v1/checkout/sessions", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	httpReq.SetBasicAuth(p.env.StripeSecret, "")
	httpReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	res, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 400 {
		return nil, fmt.Errorf("stripe: %s", string(body))
	}

	var parsed struct {
		ID  string `json:"id"`
		URL string `json:"url"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, err
	}
	return &CheckoutResult{
		CheckoutURL: parsed.URL,
		ExternalID:  parsed.ID,
	}, nil
}
