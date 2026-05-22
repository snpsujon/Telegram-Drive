package payment

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
)

type bkashProvider struct {
	env EnvConfig
}

func (p *bkashProvider) ID() string { return "bkash" }

func (p *bkashProvider) Configured() bool {
	return p.env.BkashAppKey != "" && p.env.BkashAppSecret != "" &&
		p.env.BkashUsername != "" && p.env.BkashPassword != ""
}

func (p *bkashProvider) baseURL() string {
	if p.env.BkashSandbox {
		return "https://tokenized.sandbox.bka.sh/v1.2.0-beta"
	}
	return "https://tokenized.pay.bka.sh/v1.2.0-beta"
}

func (p *bkashProvider) CreateCheckout(ctx context.Context, req CheckoutRequest) (*CheckoutResult, error) {
	token, err := p.grantToken(ctx)
	if err != nil {
		return nil, err
	}

	amount := strconv.Itoa(req.Amount / 100)
	if req.Currency == "BDT" {
		amount = strconv.Itoa(req.Amount / 100)
	}
	payload := map[string]any{
		"mode":                  "0011",
		"payerReference":        req.UserID.String(),
		"callbackURL":           p.env.WebAppURL + "/billing/success?gateway=bkash&tran_id=" + req.TranID,
		"amount":                amount,
		"currency":              "BDT",
		"intent":                "sale",
		"merchantInvoiceNumber": req.TranID,
	}
	body, _ := json.Marshal(payload)

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.baseURL()+"/tokenized/checkout/create", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", token)
	httpReq.Header.Set("X-APP-Key", p.env.BkashAppKey)

	res, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)

	var parsed struct {
		StatusCode    string `json:"statusCode"`
		StatusMessage string `json:"statusMessage"`
		BkashURL      string `json:"bkashURL"`
		PaymentID     string `json:"paymentID"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, fmt.Errorf("bkash parse: %w", err)
	}
	if parsed.StatusCode != "0000" {
		return nil, fmt.Errorf("bkash: %s %s", parsed.StatusCode, parsed.StatusMessage)
	}
	return &CheckoutResult{
		CheckoutURL: parsed.BkashURL,
		ExternalID:  parsed.PaymentID,
	}, nil
}

func (p *bkashProvider) grantToken(ctx context.Context) (string, error) {
	payload := map[string]string{
		"app_key":    p.env.BkashAppKey,
		"app_secret": p.env.BkashAppSecret,
	}
	body, _ := json.Marshal(payload)
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.baseURL()+"/tokenized/checkout/token/grant", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("username", p.env.BkashUsername)
	httpReq.Header.Set("password", p.env.BkashPassword)

	res, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)

	var parsed struct {
		StatusCode    string `json:"statusCode"`
		StatusMessage string `json:"statusMessage"`
		IDToken       string `json:"id_token"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return "", err
	}
	if parsed.StatusCode != "0000" || parsed.IDToken == "" {
		return "", fmt.Errorf("bkash token: %s %s", parsed.StatusCode, parsed.StatusMessage)
	}
	return parsed.IDToken, nil
}
