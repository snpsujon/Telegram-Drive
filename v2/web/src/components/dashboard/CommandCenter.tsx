"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchHubDashboard,
  hubSearch,
  type HubDashboard,
  type HubSearchHit,
  type TelegramAccount,
} from "@/lib/api";

type Props = {
  onOpenAccount: (accountId: string) => void;
  accounts: TelegramAccount[];
};

export function CommandCenter({ onOpenAccount, accounts }: Props) {
  const [hub, setHub] = useState<HubDashboard | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<HubSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHub(await fetchHubDashboard());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load hub");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setErr(null);
    try {
      setHits(await hubSearch(q));
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Search failed");
      setHits([]);
    } finally {
      setSearching(false);
    }
  }

  const usedGb = hub
    ? (
        (hub.usage.bytes_uploaded_month + hub.usage.bytes_downloaded_month) /
        (1024 * 1024 * 1024)
      ).toFixed(2)
    : "0";

  return (
    <div className="border-b border-[var(--border)] bg-[var(--card)] px-4 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          Command center
        </p>
        <div className="flex gap-3 text-xs text-[var(--muted)]">
          <Link href="/shares" className="hover:text-[var(--accent)]">
            Share links
          </Link>
          <Link href="/teams" className="hover:text-[var(--accent)]">
            Teams
          </Link>
          <Link href="/privacy" className="hover:text-[var(--accent)]">
            Privacy
          </Link>
        </div>
      </div>

      {hub && (
        <div className="mb-3 grid gap-2 sm:grid-cols-4">
          <Stat label="Accounts" value={`${hub.accounts_linked}/${hub.account_limit}`} />
          <Stat
            label="Bandwidth"
            value={
              hub.usage.max_bandwidth_gb_month <= 0
                ? `${usedGb} GB · Unlimited`
                : `${usedGb} / ${hub.usage.max_bandwidth_gb_month} GB`
            }
          />
          <Stat label="Plan" value={hub.usage.plan} />
          <Stat label="Transfers" value={String(hub.recent_transfers.length)} hint="recent" />
        </div>
      )}

      <form onSubmit={runSearch} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search all linked accounts…"
          className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={searching}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {searching ? "…" : "Search"}
        </button>
      </form>

      {err && <p className="mt-2 text-xs text-red-400">{err}</p>}

      {hits.length > 0 && (
        <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm">
          {hits.map((h, i) => (
            <li key={`${h.account_id}-${h.file.id}-${i}`}>
              <button
                type="button"
                onClick={() => onOpenAccount(h.account_id)}
                className="w-full rounded px-2 py-1 text-left hover:bg-[var(--background)]"
              >
                <span className="text-[var(--muted)]">{h.account_label} · </span>
                {h.file.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {hub && hub.recent_files.length > 0 && hits.length === 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium text-[var(--muted)]">Recent files</p>
          <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto text-sm">
            {hub.recent_files.slice(0, 6).map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => onOpenAccount(f.telegram_account_id)}
                  className="text-left hover:text-[var(--accent)]"
                >
                  {f.account_label}: {f.file_name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {accounts.some((a) => a.status === "error") && (
        <p className="mt-2 text-xs text-amber-400">
          Some accounts need reconnect — use Relink in the sidebar.
        </p>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2">
      <p className="text-[10px] uppercase text-[var(--muted)]">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
      {hint && <p className="text-[10px] text-[var(--muted)]">{hint}</p>}
    </div>
  );
}
