package telegram

// PendingState holds in-progress login data (encrypted in DB).
type PendingState struct {
	Phone         string `json:"phone"`
	PhoneCodeHash string `json:"phone_code_hash"`
	Session       []byte `json:"session,omitempty"`
}
