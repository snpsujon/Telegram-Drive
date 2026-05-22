"use client";

import { PricingCards } from "@/components/marketing/PricingCards";
import type { AuthUser } from "@/lib/auth";

type Props = {
  user: AuthUser;
  readOnly?: boolean;
};

export function SubscriptionPlans({ user, readOnly }: Props) {
  return <PricingCards user={user} readOnly={readOnly} />;
}
