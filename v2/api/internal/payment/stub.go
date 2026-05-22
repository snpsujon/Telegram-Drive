package payment

import (
	"context"
	"fmt"
)

type stubProvider struct {
	id   string
	env  EnvConfig
	need []string
}

func (p *stubProvider) ID() string { return p.id }

func (p *stubProvider) Configured() bool {
	for _, v := range p.need {
		if v == "" {
			return false
		}
	}
	return len(p.need) > 0
}

func (p *stubProvider) CreateCheckout(ctx context.Context, req CheckoutRequest) (*CheckoutResult, error) {
	return nil, fmt.Errorf("%s checkout not implemented yet; credentials detected — wire provider in payment/%s.go", p.id, p.id)
}
