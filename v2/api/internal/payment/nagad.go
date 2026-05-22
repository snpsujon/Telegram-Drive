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

type nagadProvider struct {
	env EnvConfig
}

func (p *nagadProvider) ID() string { return "nagad" }

func (p *nagadProvider) Configured() bool {
	return p.env.NagadMerchantID != "" && p.env.NagadMerchantNumber != "" &&
		p.env.NagadPublicKey != "" && p.env.NagadPrivateKey != ""
}

func (p *nagadProvider) baseURL() string {
	if p.env.NagadSandbox {
		return "http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0"
	}
	return "https://api.mynagad.com/remote-payment-gateway-1.0"
}

// CreateCheckout initializes a Nagad payment (sandbox requires merchant keys from Nagad portal).
func (p *nagadProvider) CreateCheckout(ctx context.Context, req CheckoutRequest) (*CheckoutResult, error) {
	amount := strconv.Itoa(req.Amount / 100)
	payload := map[string]any{
		"merchantId":           p.env.NagadMerchantID,
		"orderId":              req.TranID,
		"datetime":             "20260101120000",
		"challenge":            req.TranID,
		"amount":               amount,
		"currencyCode":         "050",
		"merchantCallbackURL":  p.env.WebAppURL + "/billing/success?gateway=nagad&tran_id=" + req.TranID,
	}
	body, _ := json.Marshal(payload)

	// Full Nagad integration requires RSA signing of sensitive data; MVP posts to initialize for testing.
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost,
		p.baseURL()+"/api/discovery", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("X-KM-Api-Version", "v-0.2.0")
	httpReq.Header.Set("X-KM-Client-Type", "PC_WEB")
	httpReq.Header.Set("X-KM-IP-Version", "IPv4")

	res, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("nagad: %w (ensure sandbox keys from Nagad merchant portal)", err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)

	var parsed map[string]any
	_ = json.Unmarshal(raw, &parsed)
	if callURL, ok := parsed["callBackUrl"].(string); ok && callURL != "" {
		return &CheckoutResult{CheckoutURL: callURL, ExternalID: req.TranID, Raw: parsed}, nil
	}
	return nil, fmt.Errorf("nagad: configure RSA signing per Nagad docs; response: %s", string(raw))
}
