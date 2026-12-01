"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchMe } from "@/lib/api";

export default function BillingSuccessPage() {
  const [plan, setPlan] = useState<string | null>(null);

  useEffect(() => {
    fetchMe()
      .then((u) => setPlan(u.plan ?? "updated"))
      .catch(() => setPlan(null));
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-xl font-bold">Payment completed</h1>
      <p className="text-center text-[var(--muted)]">
        {plan
          ? `Your plan is now: ${plan}. Thank you!`
          : "Payment received. Your plan should update shortly after Stripe confirms."}
      </p>
      <Link href="/settings" className="text-[var(--accent)] hover:underline">
        View subscription in settings
      </Link>
      <Link href="/dashboard" className="text-sm text-[var(--muted)] hover:underline">
        Back to dashboard
      </Link>
    </main>
  );
}
