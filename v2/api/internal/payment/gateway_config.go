package payment

import (
	"encoding/json"
	"strings"
)

// GatewayDBConfig is stored encrypted in payment_gateways.config_encrypted.
type GatewayDBConfig struct {
	Sandbox bool              `json:"sandbox"`
	Fields  map[string]string `json:"fields"`
}

// FieldDef describes an admin form field.
type FieldDef struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Secret bool   `json:"secret"`
}

var GatewayFieldSchemas = map[string][]FieldDef{
	"stripe": {
		{Key: "stripe_secret_key", Label: "Secret key", Secret: true},
		{Key: "stripe_webhook_secret", Label: "Webhook secret", Secret: true},
		{Key: "stripe_price_id_pro", Label: "Price ID (pro plan)", Secret: false},
	},
	"paypal": {
		{Key: "paypal_client_id", Label: "Client ID", Secret: false},
		{Key: "paypal_client_secret", Label: "Client secret", Secret: true},
	},
	"paddle": {
		{Key: "paddle_api_key", Label: "API key", Secret: true},
		{Key: "paddle_vendor_id", Label: "Vendor ID", Secret: false},
	},
	"razorpay": {
		{Key: "razorpay_key_id", Label: "Key ID", Secret: false},
		{Key: "razorpay_key_secret", Label: "Key secret", Secret: true},
	},
	"sslcommerz": {
		{Key: "sslcommerz_store_id", Label: "Store ID", Secret: false},
		{Key: "sslcommerz_store_password", Label: "Store password", Secret: true},
	},
	"bkash": {
		{Key: "bkash_app_key", Label: "App key", Secret: false},
		{Key: "bkash_app_secret", Label: "App secret", Secret: true},
		{Key: "bkash_username", Label: "Username", Secret: false},
		{Key: "bkash_password", Label: "Password", Secret: true},
	},
	"nagad": {
		{Key: "nagad_merchant_id", Label: "Merchant ID", Secret: false},
		{Key: "nagad_merchant_number", Label: "Merchant number", Secret: false},
		{Key: "nagad_public_key", Label: "Public key", Secret: false},
		{Key: "nagad_private_key", Label: "Private key", Secret: true},
	},
}

func SchemaForGateway(id string) []FieldDef {
	return GatewayFieldSchemas[id]
}

func ApplyGatewayConfig(gatewayID string, cfg GatewayDBConfig, env *EnvConfig) {
	switch gatewayID {
	case "stripe":
		if v := cfg.Fields["stripe_secret_key"]; v != "" {
			env.StripeSecret = v
		}
		if v := cfg.Fields["stripe_webhook_secret"]; v != "" {
			env.StripeWebhook = v
		}
		if v := cfg.Fields["stripe_price_id_pro"]; v != "" {
			env.StripePricePro = v
		}
	case "paypal":
		if v := cfg.Fields["paypal_client_id"]; v != "" {
			env.PayPalClientID = v
		}
		if v := cfg.Fields["paypal_client_secret"]; v != "" {
			env.PayPalClientSecret = v
		}
	case "paddle":
		if v := cfg.Fields["paddle_api_key"]; v != "" {
			env.PaddleAPIKey = v
		}
		if v := cfg.Fields["paddle_vendor_id"]; v != "" {
			env.PaddleVendorID = v
		}
	case "razorpay":
		if v := cfg.Fields["razorpay_key_id"]; v != "" {
			env.RazorpayKeyID = v
		}
		if v := cfg.Fields["razorpay_key_secret"]; v != "" {
			env.RazorpayKeySecret = v
		}
	case "sslcommerz":
		if v := cfg.Fields["sslcommerz_store_id"]; v != "" {
			env.SSLCommerzStoreID = v
		}
		if v := cfg.Fields["sslcommerz_store_password"]; v != "" {
			env.SSLCommerzStorePass = v
		}
		env.SSLCommerzSandbox = cfg.Sandbox
	case "bkash":
		if v := cfg.Fields["bkash_app_key"]; v != "" {
			env.BkashAppKey = v
		}
		if v := cfg.Fields["bkash_app_secret"]; v != "" {
			env.BkashAppSecret = v
		}
		if v := cfg.Fields["bkash_username"]; v != "" {
			env.BkashUsername = v
		}
		if v := cfg.Fields["bkash_password"]; v != "" {
			env.BkashPassword = v
		}
		env.BkashSandbox = cfg.Sandbox
	case "nagad":
		if v := cfg.Fields["nagad_merchant_id"]; v != "" {
			env.NagadMerchantID = v
		}
		if v := cfg.Fields["nagad_merchant_number"]; v != "" {
			env.NagadMerchantNumber = v
		}
		if v := cfg.Fields["nagad_public_key"]; v != "" {
			env.NagadPublicKey = v
		}
		if v := cfg.Fields["nagad_private_key"]; v != "" {
			env.NagadPrivateKey = v
		}
		env.NagadSandbox = cfg.Sandbox
	}
}

func EnvToGatewayConfig(gatewayID string, env EnvConfig, sandbox bool) GatewayDBConfig {
	cfg := GatewayDBConfig{Sandbox: sandbox, Fields: make(map[string]string)}
	switch gatewayID {
	case "stripe":
		cfg.Fields["stripe_secret_key"] = env.StripeSecret
		cfg.Fields["stripe_webhook_secret"] = env.StripeWebhook
		cfg.Fields["stripe_price_id_pro"] = env.StripePricePro
	case "paypal":
		cfg.Fields["paypal_client_id"] = env.PayPalClientID
		cfg.Fields["paypal_client_secret"] = env.PayPalClientSecret
	case "paddle":
		cfg.Fields["paddle_api_key"] = env.PaddleAPIKey
		cfg.Fields["paddle_vendor_id"] = env.PaddleVendorID
	case "razorpay":
		cfg.Fields["razorpay_key_id"] = env.RazorpayKeyID
		cfg.Fields["razorpay_key_secret"] = env.RazorpayKeySecret
	case "sslcommerz":
		cfg.Fields["sslcommerz_store_id"] = env.SSLCommerzStoreID
		cfg.Fields["sslcommerz_store_password"] = env.SSLCommerzStorePass
		cfg.Sandbox = env.SSLCommerzSandbox
	case "bkash":
		cfg.Fields["bkash_app_key"] = env.BkashAppKey
		cfg.Fields["bkash_app_secret"] = env.BkashAppSecret
		cfg.Fields["bkash_username"] = env.BkashUsername
		cfg.Fields["bkash_password"] = env.BkashPassword
		cfg.Sandbox = env.BkashSandbox
	case "nagad":
		cfg.Fields["nagad_merchant_id"] = env.NagadMerchantID
		cfg.Fields["nagad_merchant_number"] = env.NagadMerchantNumber
		cfg.Fields["nagad_public_key"] = env.NagadPublicKey
		cfg.Fields["nagad_private_key"] = env.NagadPrivateKey
		cfg.Sandbox = env.NagadSandbox
	}
	return cfg
}

func MergeGatewayUpdate(existing GatewayDBConfig, patch map[string]string, sandbox *bool) GatewayDBConfig {
	if existing.Fields == nil {
		existing.Fields = make(map[string]string)
	}
	if sandbox != nil {
		existing.Sandbox = *sandbox
	}
	for k, v := range patch {
		existing.Fields[k] = v
	}
	return existing
}

// MaskValue returns a safe preview for admin UI.
func MaskValue(key, value string, secret bool) string {
	if value == "" {
		return ""
	}
	if !secret {
		if len(value) > 8 {
			return value[:4] + "…" + value[len(value)-4:]
		}
		return value
	}
	if len(value) <= 8 {
		return "••••••••"
	}
	return value[:4] + strings.Repeat("•", 6) + value[len(value)-4:]
}

// AdminFieldView is returned by GET /admin/gateways/{id}/config (no plaintext secrets).
type AdminFieldView struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Secret bool   `json:"secret"`
	Set    bool   `json:"set"`
	Masked string `json:"masked,omitempty"`
}

func BuildAdminConfigView(gatewayID string, cfg *GatewayDBConfig, env EnvConfig, sandbox bool) map[string]any {
	schema := SchemaForGateway(gatewayID)
	fields := make([]AdminFieldView, 0, len(schema))
	for _, def := range schema {
		val := ""
		if cfg != nil {
			val = cfg.Fields[def.Key]
		}
		if val == "" {
			// fall back to env for display (e.g. .env-only setup)
			tmp := EnvToGatewayConfig(gatewayID, env, sandbox)
			val = tmp.Fields[def.Key]
		}
		fields = append(fields, AdminFieldView{
			Key:    def.Key,
			Label:  def.Label,
			Secret: def.Secret,
			Set:    val != "",
			Masked: MaskValue(def.Key, val, def.Secret),
		})
	}
	hasDB := cfg != nil && len(cfg.Fields) > 0
	return map[string]any{
		"gateway_id": gatewayID,
		"sandbox":    sandbox,
		"has_db_config": hasDB,
		"fields":     fields,
		"schema":     schema,
	}
}

func ParseGatewayDBConfig(blob []byte) (GatewayDBConfig, error) {
	var cfg GatewayDBConfig
	if len(blob) == 0 {
		cfg.Fields = make(map[string]string)
		return cfg, nil
	}
	if err := json.Unmarshal(blob, &cfg); err != nil {
		return cfg, err
	}
	if cfg.Fields == nil {
		cfg.Fields = make(map[string]string)
	}
	return cfg, nil
}

func (cfg GatewayDBConfig) Marshal() ([]byte, error) {
	return json.Marshal(cfg)
}
