"use client";

import { useEffect, useState } from "react";
import { fetchAdminOverview, type AdminOverview } from "@/lib/admin-api";

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminOverview()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  if (error) return <p className="text-red-400">{error}</p>;
  if (!data) return <p className="text-[var(--muted)]">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold">Overview</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Users" value={String(data.users_total)} />
        <Stat label="Payment gateways" value={`${data.gateways_enabled} / ${data.gateways_total} active`} />
        <Stat label="Recent checkouts" value={String(data.recent_checkouts?.length ?? 0)} />
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Recent payments</h2>
        <ul className="mt-2 space-y-1 text-sm text-[var(--muted)]">
          {(data.recent_checkouts ?? []).slice(0, 5).map((c) => (
            <li key={c.id}>
              {c.user_email} · {c.gateway_id} · {c.plan} · {c.status}
            </li>
          ))}
          {(data.recent_checkouts ?? []).length === 0 && <li>None yet</li>}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">Recent admin actions</h2>
        <ul className="mt-2 space-y-1 text-sm text-[var(--muted)]">
          {(data.recent_audit ?? []).slice(0, 8).map((a) => (
            <li key={a.id}>
              {a.created_at} · {a.action}
              {a.target_user_id ? ` · user ${a.target_user_id.slice(0, 8)}…` : ""}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}
