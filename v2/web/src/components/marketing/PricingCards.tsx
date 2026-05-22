"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  createBillingCheckout,
  listBillingGateways,
  listBillingPlans,
  type BillingGateway,
  type SubscriptionPlan,
} from "@/lib/api";
import type { AuthUser } from "@/lib/auth";

function formatPrice(plan: SubscriptionPlan, currency: "USD" | "BDT") {
  const cents = currency === "BDT" ? plan.price_bdt_cents : plan.price_usd_cents;
  if (cents <= 0) return "Free";
  if (currency === "BDT") return `৳${(cents / 100).toLocaleString()}/mo`;
  return `$${(cents / 100).toFixed(2)}/mo`;
}

type Props = {
  /** Logged-in user for current plan + checkout; omit on public pages */
  user?: AuthUser | null;
  readOnly?: boolean;
  /** Shorter cards on the home page */
  compact?: boolean;
};

export function PricingCards({ user, readOnly = false, compact = false }: Props) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [gateways, setGateways] = useState<BillingGateway[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutMsg, setCheckoutMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loggedIn = Boolean(user);
  const current = user?.plan ?? "";

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, g] = await Promise.all([listBillingPlans(), listBillingGateways()]);
      setPlans(p);
      setGateways(g);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upgrade(planSlug: string) {
    if (readOnly || !user) return;
    const gw = gateways[0];
    if (!gw) {
      setError("No payment gateway is enabled yet. Contact support or try again later.");
      return;
    }
    setBusy(planSlug);
    setError(null);
    setCheckoutMsg(null);
    try {
      const cur = gw.region === "BD" ? "BDT" : "USD";
      const { checkout_url } = await createBillingCheckout(gw.id, planSlug, cur);
      setCheckoutMsg("Redirecting to checkout…");
      window.location.href = checkout_url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed");
      setBusy(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Loading plans…</p>;
  }

  if (plans.length === 0) {
    return (
      <p className="text-sm text-[var(--muted)]">
        No subscription packages are available right now.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {loggedIn && (
        <p className="text-sm text-[var(--muted)]">
          Current plan:{" "}
          <span className="font-medium capitalize text-[var(--foreground)]">
            {current || "free"}
          </span>
          {user?.account_limit != null && (
            <>
              {" "}
              · up to {user.account_limit} Telegram account
              {user.account_limit === 1 ? "" : "s"}
            </>
          )}
        </p>
      )}
      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
      )}
      {checkoutMsg && (
        <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
          {checkoutMsg}
        </p>
      )}
      <div
        className={`grid gap-4 ${
          compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3"
        }`}
      >
        {plans.map((plan) => {
          const isCurrent = loggedIn && plan.slug === current;
          const isFree = plan.price_usd_cents <= 0 && plan.price_bdt_cents <= 0;
          const canCheckout = loggedIn && !isFree && !isCurrent && !readOnly;

          return (
            <article
              key={plan.slug}
              className={`relative flex flex-col rounded-2xl border p-5 ${
                plan.highlighted
                  ? "border-[var(--accent)] bg-[var(--accent)]/5 shadow-lg shadow-[var(--accent)]/10"
                  : "border-[var(--border)] bg-[var(--card)]/80"
              }`}
            >
              {plan.highlighted && (
                <span className="absolute -top-2.5 right-4 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  Popular
                </span>
              )}
              <h3 className="text-lg font-semibold">{plan.display_name}</h3>
              <p className="mt-1 text-2xl font-bold text-[var(--accent)]">
                {formatPrice(plan, "USD")}
              </p>
              {plan.price_bdt_cents > 0 && (
                <p className="text-xs text-[var(--muted)]">{formatPrice(plan, "BDT")}</p>
              )}
              {!compact && (
                <>
                  <p className="mt-2 text-sm text-[var(--muted)]">{plan.description}</p>
                  <ul className="mt-4 flex-1 space-y-2 text-sm">
                    {plan.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {compact && (
                <p className="mt-2 line-clamp-2 text-sm text-[var(--muted)]">
                  {plan.description}
                </p>
              )}
              <p className="mt-3 text-xs text-[var(--muted)]">
                {plan.max_telegram_accounts} Telegram account
                {plan.max_telegram_accounts === 1 ? "" : "s"}
              </p>

              {isCurrent ? (
                <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-2 text-center text-sm text-emerald-400">
                  Current plan
                </p>
              ) : canCheckout ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => upgrade(plan.slug)}
                  className="mt-4 w-full rounded-lg bg-[var(--accent)] py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
                >
                  {busy === plan.slug ? "Starting…" : `Upgrade to ${plan.display_name}`}
                </button>
              ) : loggedIn && isFree ? (
                <p className="mt-4 text-center text-xs text-[var(--muted)]">Included tier</p>
              ) : (
                <Link
                  href={isFree ? "/register" : "/register"}
                  className={`mt-4 block w-full rounded-lg py-2 text-center text-sm font-semibold ${
                    plan.highlighted
                      ? "bg-[var(--accent)] text-white hover:brightness-110"
                      : "border border-[var(--border)] bg-[var(--background)] hover:border-[var(--accent)]/50"
                  }`}
                >
                  {isFree ? "Start free" : "Sign up to upgrade"}
                </Link>
              )}
            </article>
          );
        })}
      </div>
      {loggedIn && gateways.length === 0 && !readOnly && (
        <p className="text-xs text-amber-400">
          Paid upgrades need a payment gateway. Ask an admin to enable one under Payments.
        </p>
      )}
    </div>
  );
}
