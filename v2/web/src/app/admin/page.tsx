"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, LayoutDashboard, Users } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatCard } from "@/components/admin/AdminStatCard";
import { fetchAdminOverview, type AdminOverview } from "@/lib/admin-api";

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminOverview()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  if (error) {
    return (
      <div>
        <AdminPageHeader title="Overview" />
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <AdminPageHeader title="Overview" />
        <p className="text-[var(--muted)]">Loading…</p>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        title="Overview"
        description="Platform health at a glance. Use the theme switcher in the header to change the admin look."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <AdminStatCard
          label="Users"
          value={String(data.users_total)}
          icon={Users}
          hint="Registered accounts"
        />
        <AdminStatCard
          label="Payment gateways"
          value={`${data.gateways_enabled} / ${data.gateways_total}`}
          icon={CreditCard}
          hint="Active / total"
        />
        <AdminStatCard
          label="Recent checkouts"
          value={String(data.recent_checkouts?.length ?? 0)}
          icon={LayoutDashboard}
          hint="Latest in feed below"
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Recent payments</h2>
            <Link href="/admin/payments" className="text-xs text-[var(--accent)] hover:underline">
              View all
            </Link>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {(data.recent_checkouts ?? []).slice(0, 5).map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap gap-x-2 border-b border-[var(--border)]/60 py-2 last:border-0 text-[var(--muted)]"
              >
                <span className="text-[var(--foreground)]">{c.user_email ?? c.user_id.slice(0, 8)}</span>
                <span>· {c.gateway_id}</span>
                <span>· {c.plan}</span>
                <span
                  className={
                    c.status === "completed"
                      ? "text-emerald-500"
                      : c.status === "failed"
                        ? "text-red-400"
                        : ""
                  }
                >
                  {c.status}
                </span>
              </li>
            ))}
            {(data.recent_checkouts ?? []).length === 0 && (
              <li className="text-[var(--muted)]">No checkouts yet</li>
            )}
          </ul>
        </section>

        <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Recent admin actions</h2>
            <Link href="/admin/audit" className="text-xs text-[var(--accent)] hover:underline">
              Audit log
            </Link>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
            {(data.recent_audit ?? []).slice(0, 8).map((a) => (
              <li
                key={a.id}
                className="border-b border-[var(--border)]/60 py-2 font-mono text-xs last:border-0"
              >
                <span className="text-[var(--foreground)]">{a.action}</span>
                {a.target_user_id ? (
                  <span className="ml-1 opacity-70">· {a.target_user_id.slice(0, 8)}…</span>
                ) : null}
              </li>
            ))}
            {(data.recent_audit ?? []).length === 0 && <li>No audit entries yet</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
