package billing

import (
	"context"
	"fmt"
	"os"
	"strconv"

	"telegram-drive/v2/api/internal/store"

	"github.com/google/uuid"
)

// Service resolves plan limits and pricing from the database.
type Service struct {
	plans *store.SubscriptionPlanRepository
	users *store.UserRepository
}

func NewService(plans *store.SubscriptionPlanRepository, users *store.UserRepository) *Service {
	return &Service{plans: plans, users: users}
}

// AccountLimitForUser returns effective TG account limit (per-user override, then plan).
func (s *Service) AccountLimitForUser(ctx context.Context, userID uuid.UUID) (plan string, limit int, err error) {
	if override := os.Getenv("DEV_MAX_TG_ACCOUNTS"); override != "" {
		if n, e := strconv.Atoi(override); e == nil && n > 0 {
			user, e2 := s.users.GetByID(ctx, userID)
			if e2 != nil {
				return "", 0, e2
			}
			plan = user.Plan
			if plan == "" {
				plan = "free"
			}
			return plan, n, nil
		}
	}
	user, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return "", 0, err
	}
	plan = user.Plan
	if plan == "" {
		plan = "free"
	}
	if user.TgAccountLimitOverride != nil && *user.TgAccountLimitOverride > 0 {
		return plan, *user.TgAccountLimitOverride, nil
	}
	limit, err = s.MaxTelegramAccounts(ctx, plan)
	return plan, limit, err
}

// MaxTelegramAccounts returns account limit for a plan slug (env override for dev).
func (s *Service) MaxTelegramAccounts(ctx context.Context, plan string) (int, error) {
	if override := os.Getenv("DEV_MAX_TG_ACCOUNTS"); override != "" {
		if n, err := strconv.Atoi(override); err == nil && n > 0 {
			return n, nil
		}
	}
	p, err := s.plans.GetBySlug(ctx, plan)
	if err != nil {
		return MaxTelegramAccounts(plan), nil
	}
	if !p.Enabled {
		return 1, nil
	}
	return p.MaxTelegramAccounts, nil
}

// PlanPrice returns checkout amount in smallest currency unit.
func (s *Service) PlanPrice(ctx context.Context, planSlug, currency string) (amount int, cur string, err error) {
	cur = currency
	if cur == "" {
		cur = "USD"
	}
	p, err := s.plans.GetBySlug(ctx, planSlug)
	if err != nil {
		return 0, cur, fmt.Errorf("unknown plan %q", planSlug)
	}
	if !p.Enabled {
		return 0, cur, fmt.Errorf("plan %q is not available", planSlug)
	}
	if cur == "BDT" {
		if p.PriceBDTCents <= 0 {
			return 0, cur, fmt.Errorf("plan %q has no BDT price", planSlug)
		}
		return p.PriceBDTCents, "BDT", nil
	}
	if p.PriceUSDCents <= 0 {
		return 0, cur, fmt.Errorf("plan %q is free; use admin to assign", planSlug)
	}
	return p.PriceUSDCents, "USD", nil
}

// ValidatePlanSlug ensures plan exists (any status — for existing user assignments).
func (s *Service) ValidatePlanSlug(ctx context.Context, slug string) error {
	ok, err := s.plans.SlugsExist(ctx, slug)
	if err != nil {
		return err
	}
	if !ok {
		return store.ErrPlanNotFound
	}
	return nil
}
