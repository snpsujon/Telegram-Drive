package payment

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

type sslCommerzProvider struct {
	env EnvConfig
}

func (p *sslCommerzProvider) ID() string { return "sslcommerz" }

func (p *sslCommerzProvider) Configured() bool {
	return p.env.SSLCommerzStoreID != "" && p.env.SSLCommerzStorePass != ""
}

func (p *sslCommerzProvider) apiBase() string {
	if p.env.SSLCommerzSandbox {
		return "https://sandbox.sslcommerz.com"
	}
	return "https://securepay.sslcommerz.com"
}

func (p *sslCommerzProvider) CreateCheckout(ctx context.Context, req CheckoutRequest) (*CheckoutResult, error) {
	amount := float64(req.Amount) / 100.0
	if req.Currency == "BDT" {
		amount = float64(req.Amount) / 100.0
	}
	form := url.Values{}
	form.Set("store_id", p.env.SSLCommerzStoreID)
	form.Set("store_passwd", p.env.SSLCommerzStorePass)
	form.Set("total_amount", strconv.FormatFloat(amount, 'f', 2, 64))
	form.Set("currency", req.Currency)
	form.Set("tran_id", req.TranID)
	form.Set("success_url", p.env.WebAppURL+"/billing/success?gateway=sslcommerz&tran_id="+req.TranID)
	form.Set("fail_url", p.env.WebAppURL+"/billing/fail?gateway=sslcommerz")
	form.Set("cancel_url", p.env.WebAppURL+"/billing/cancel?gateway=sslcommerz")
	form.Set("emi_option", "0")
	form.Set("cus_name", "Telegram Drive User")
	form.Set("cus_email", req.Email)
	form.Set("cus_add1", "Dhaka")
	form.Set("cus_city", "Dhaka")
	form.Set("cus_country", "Bangladesh")
	form.Set("cus_phone", "01700000000")
	form.Set("shipping_method", "NO")
	form.Set("product_name", "Telegram Drive "+req.Plan)
	form.Set("product_category", "SaaS")
	form.Set("product_profile", "general")

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.apiBase()+"/gwprocess/v4/api.php", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	res, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)

	var parsed struct {
		Status         string `json:"status"`
		FailedReason   string `json:"failedreason"`
		SessionKey     string `json:"sessionkey"`
		GatewayPageURL string `json:"GatewayPageURL"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, fmt.Errorf("sslcommerz parse: %w body=%s", err, string(body))
	}
	if !strings.EqualFold(parsed.Status, "SUCCESS") {
		return nil, fmt.Errorf("sslcommerz: %s (%s)", parsed.Status, parsed.FailedReason)
	}
	return &CheckoutResult{
		CheckoutURL: parsed.GatewayPageURL,
		ExternalID:  req.TranID,
		SessionKey:  parsed.SessionKey,
	}, nil
}
