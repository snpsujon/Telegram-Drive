package payment

import (
	"context"
	"fmt"
	"sync"
)

type Provider interface {
	ID() string
	Configured() bool
	CreateCheckout(ctx context.Context, req CheckoutRequest) (*CheckoutResult, error)
}

type Registry struct {
	mu        sync.RWMutex
	providers map[string]Provider
	env       EnvConfig
}

func NewRegistry(env EnvConfig) *Registry {
	r := &Registry{
		providers: make(map[string]Provider),
		env:       env,
	}
	r.rebuildProviders(env)
	return r
}

func (r *Registry) Reload(env EnvConfig) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.env = env
	r.rebuildProviders(env)
}

func (r *Registry) rebuildProviders(env EnvConfig) {
	r.providers = make(map[string]Provider)
	r.register(&stripeProvider{env: env})
	r.register(&sslCommerzProvider{env: env})
	r.register(&bkashProvider{env: env})
	r.register(&nagadProvider{env: env})
	r.register(&stubProvider{id: "paypal", env: env, need: []string{env.PayPalClientID, env.PayPalClientSecret}})
	r.register(&stubProvider{id: "paddle", env: env, need: []string{env.PaddleAPIKey}})
	r.register(&stubProvider{id: "razorpay", env: env, need: []string{env.RazorpayKeyID, env.RazorpayKeySecret}})
}

func (r *Registry) register(p Provider) {
	r.providers[p.ID()] = p
}

func (r *Registry) Provider(id string) (Provider, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	p, ok := r.providers[id]
	return p, ok
}

func (r *Registry) ConfiguredIDs() map[string]bool {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make(map[string]bool, len(r.providers))
	for id, p := range r.providers {
		out[id] = p.Configured()
	}
	return out
}

func (r *Registry) CreateCheckout(ctx context.Context, gatewayID string, req CheckoutRequest) (*CheckoutResult, error) {
	p, ok := r.Provider(gatewayID)
	if !ok {
		return nil, fmt.Errorf("unknown gateway %q", gatewayID)
	}
	if !p.Configured() {
		return nil, fmt.Errorf("gateway %q is not configured (add credentials in admin Payments or v2/.env)", gatewayID)
	}
	return p.CreateCheckout(ctx, req)
}

// PlanPricing returns amount in smallest currency unit for MVP checkout.
func PlanPricing(plan, currency string) (amount int, cur string, err error) {
	cur = currency
	if cur == "" {
		cur = "USD"
	}
	switch plan {
	case "pro":
		if cur == "BDT" {
			return 99900, "BDT", nil // 999 BDT demo
		}
		return 999, "USD", nil // $9.99
	case "team":
		if cur == "BDT" {
			return 499900, "BDT", nil
		}
		return 2999, "USD", nil
	default:
		return 0, cur, fmt.Errorf("unsupported plan %q", plan)
	}
}
