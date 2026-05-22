package payment

import "os"

// EnvConfig holds optional gateway credentials (sandbox/test when available).
type EnvConfig struct {
	WebAppURL string

	StripeSecret      string
	StripeWebhook     string
	StripePricePro    string

	PayPalClientID     string
	PayPalClientSecret string

	PaddleAPIKey   string
	PaddleVendorID string

	RazorpayKeyID     string
	RazorpayKeySecret string

	SSLCommerzStoreID   string
	SSLCommerzStorePass string
	SSLCommerzSandbox   bool

	BkashAppKey    string
	BkashAppSecret string
	BkashUsername  string
	BkashPassword  string
	BkashSandbox   bool

	NagadMerchantID     string
	NagadMerchantNumber string
	NagadPublicKey      string
	NagadPrivateKey     string
	NagadSandbox        bool
}

func LoadEnvConfig() EnvConfig {
	sandboxSSL := os.Getenv("SSLCOMMERZ_SANDBOX") != "false"
	storeID := os.Getenv("SSLCOMMERZ_STORE_ID")
	storePass := os.Getenv("SSLCOMMERZ_STORE_PASSWORD")
	if storeID == "" && sandboxSSL {
		storeID = "testbox"
		storePass = "qwerty"
	}

	return EnvConfig{
		WebAppURL: firstNonEmpty(os.Getenv("WEB_APP_URL"), os.Getenv("NEXT_PUBLIC_APP_URL"), "http://localhost:3000"),

		StripeSecret:   os.Getenv("STRIPE_SECRET_KEY"),
		StripeWebhook:  os.Getenv("STRIPE_WEBHOOK_SECRET"),
		StripePricePro: os.Getenv("STRIPE_PRICE_ID_PRO"),

		PayPalClientID:     os.Getenv("PAYPAL_CLIENT_ID"),
		PayPalClientSecret: os.Getenv("PAYPAL_CLIENT_SECRET"),

		PaddleAPIKey:   os.Getenv("PADDLE_API_KEY"),
		PaddleVendorID: os.Getenv("PADDLE_VENDOR_ID"),

		RazorpayKeyID:     os.Getenv("RAZORPAY_KEY_ID"),
		RazorpayKeySecret: os.Getenv("RAZORPAY_KEY_SECRET"),

		SSLCommerzStoreID:   storeID,
		SSLCommerzStorePass: storePass,
		SSLCommerzSandbox:   sandboxSSL,

		BkashAppKey:    os.Getenv("BKASH_APP_KEY"),
		BkashAppSecret: os.Getenv("BKASH_APP_SECRET"),
		BkashUsername:  os.Getenv("BKASH_USERNAME"),
		BkashPassword:  os.Getenv("BKASH_PASSWORD"),
		BkashSandbox:   os.Getenv("BKASH_SANDBOX") != "false",

		NagadMerchantID:     os.Getenv("NAGAD_MERCHANT_ID"),
		NagadMerchantNumber: os.Getenv("NAGAD_MERCHANT_NUMBER"),
		NagadPublicKey:      os.Getenv("NAGAD_PUBLIC_KEY"),
		NagadPrivateKey:     os.Getenv("NAGAD_PRIVATE_KEY"),
		NagadSandbox:        os.Getenv("NAGAD_SANDBOX") != "false",
	}
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
