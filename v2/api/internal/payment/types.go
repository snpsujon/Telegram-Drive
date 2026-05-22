package payment

import "github.com/google/uuid"

type CheckoutRequest struct {
	UserID   uuid.UUID
	Email    string
	Plan     string
	Amount   int    // cents or smallest unit
	Currency string
	TranID   string
	BaseURL  string // web app origin for return URLs
}

type CheckoutResult struct {
	CheckoutURL string
	ExternalID  string
	SessionKey  string
	Raw         map[string]any
}

type GatewayMeta struct {
	ID          string
	DisplayName string
	Provider    string
	Region      string
	Enabled     bool
	Configured  bool
	Sandbox     bool
	SortOrder   int
	ConfigHint  string
}
