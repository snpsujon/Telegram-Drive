"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { PricingCards } from "@/components/marketing/PricingCards";
import { fetchMe } from "@/lib/api";
import type { AuthUser } from "@/lib/auth";
import { isLoggedIn } from "@/lib/auth";

export default function PricingPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!isLoggedIn()) {
      setChecked(true);
      return;
    }
    fetchMe()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecked(true));
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        aria-hidden
      >
        <div className="absolute left-1/2 top-0 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-[var(--accent)]/15 blur-[100px]" />
      </div>

      <MarketingHeader loggedIn={Boolean(user)} />

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-4xl font-bold tracking-tight">Simple, transparent pricing</h1>
          <p className="mt-4 text-lg text-[var(--muted)]">
            Start free with one Telegram account. Upgrade when you need more linked accounts and
            workspace features. All plans are managed by your admin and sync from the server.
          </p>
        </div>

        <div className="mt-14">
          {checked ? (
            <PricingCards user={user} />
          ) : (
            <p className="text-center text-[var(--muted)]">Loading plans…</p>
          )}
        </div>

        <p className="mt-12 text-center text-sm text-[var(--muted)]">
          Questions about billing?{" "}
          {user ? (
            <Link href="/settings" className="text-[var(--accent)] hover:underline">
              Manage subscription in account settings
            </Link>
          ) : (
            <>
              <Link href="/register" className="text-[var(--accent)] hover:underline">
                Create an account
              </Link>{" "}
              first, then upgrade from settings after sign-in.
            </>
          )}
        </p>
      </main>
    </div>
  );
}
