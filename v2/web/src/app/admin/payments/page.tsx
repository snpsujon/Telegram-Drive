"use client";

import { useCallback, useEffect, useState } from "react";
import { GatewayConfigPanel } from "@/components/admin/GatewayConfigPanel";
import {
  listAdminCheckouts,
  listAdminGateways,
  setGatewayEnabled,
  syncAdminGateways,
  type PaymentCheckout,
  type PaymentGateway,
} from "@/lib/admin-api";

export default function AdminPaymentsPage() {
  const [gateways, setGateways] = useState<PaymentGateway[]>([]);
  const [checkouts, setCheckouts] = useState<PaymentCheckout[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [g, c] = await Promise.all([listAdminGateways(), listAdminCheckouts()]);
      setGateways(g);
      setCheckouts(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSync() {
    setSyncing(true);
    try {
      setGateways(await syncAdminGateways());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Payments</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Gateway credentials are stored encrypted in the database. Enable a gateway after it is configured.
      </p>
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={handleSync}
          disabled={syncing}
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
        >
          {syncing ? "Syncing…" : "Import .env → DB & refresh"}
        </button>
        <button type="button" onClick={load} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm">
          Refresh
        </button>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Gateways</h2>
      <ul className="mt-3 space-y-2">
        {gateways.map((g) => (
          <li
            key={g.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {g.display_name}{" "}
                  <span className="text-xs text-[var(--muted)]">({g.region})</span>
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {g.configured ? "configured" : "not configured"}
                  {g.sandbox ? " · sandbox" : " · live"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="text-sm text-[var(--accent)]"
                  onClick={() => setExpanded(expanded === g.id ? null : g.id)}
                >
                  {expanded === g.id ? "Hide credentials" : "Credentials"}
                </button>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={g.enabled}
                    disabled={!g.configured}
                    onChange={(e) =>
                      setGatewayEnabled(g.id, e.target.checked).then(load)
                    }
                  />
                  Active
                </label>
              </div>
            </div>
            {expanded === g.id && (
              <GatewayConfigPanel gateway={g} onSaved={load} />
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 text-lg font-semibold">Checkout history</h2>
      <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--border)]">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--card)] text-[var(--muted)]">
            <tr>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2">Gateway</th>
              <th className="px-3 py-2">Plan</th>
              <th className="px-3 py-2">Amount</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {checkouts.map((c) => (
              <tr key={c.id} className="border-t border-[var(--border)]">
                <td className="px-3 py-2">{c.user_email}</td>
                <td className="px-3 py-2">{c.gateway_id}</td>
                <td className="px-3 py-2">{c.plan}</td>
                <td className="px-3 py-2">
                  {(c.amount_cents / 100).toFixed(2)} {c.currency}
                </td>
                <td className="px-3 py-2">{c.status}</td>
              </tr>
            ))}
            {checkouts.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-[var(--muted)]">
                  No checkouts yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
