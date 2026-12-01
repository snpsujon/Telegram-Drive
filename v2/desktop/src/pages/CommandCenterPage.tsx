import { useCallback, useEffect, useState } from "react";
import { ExternalLink, RefreshCw, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  fetchHubDashboard,
  fetchHubTransfers,
  hubSearch,
  type HubDashboard,
  type HubSearchHit,
  type TransferLogRow,
} from "@tgdrive/client/api";
import { HistoryTransferRow } from "../components/transfer/transfer-display";
import { formatBytes, formatRelativeTime } from "../lib/format";
import { openInBrowser } from "../lib/open-external";
import { getWebAppUrl } from "../lib/web-url";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-3">
      <p className="text-[10px] uppercase tracking-wide text-[var(--muted)]">{label}</p>
      <p className="mt-0.5 text-sm font-semibold">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-[var(--muted)]">{hint}</p>}
    </div>
  );
}

function BrowserLink({ label, path }: { label: string; path: string }) {
  return (
    <button
      type="button"
      onClick={() => void openInBrowser(`${getWebAppUrl()}${path}`)}
      className="touch-target flex min-h-11 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm"
    >
      {label}
      <ExternalLink className="h-4 w-4 text-[var(--muted)]" aria-hidden />
    </button>
  );
}

export default function CommandCenterPage() {
  const navigate = useNavigate();
  const [hub, setHub] = useState<HubDashboard | null>(null);
  const [transfers, setTransfers] = useState<TransferLogRow[]>([]);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<HubSearchHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [dashboard, history] = await Promise.all([
        fetchHubDashboard(),
        fetchHubTransfers(10),
      ]);
      setHub(dashboard);
      setTransfers(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load command center");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function runSearch(event: React.FormEvent) {
    event.preventDefault();
    const term = query.trim();
    if (!term) {
      setHits([]);
      setSearched(false);
      return;
    }
    setSearching(true);
    setError(null);
    try {
      setHits(await hubSearch(term));
      setSearched(true);
    } catch (err) {
      setHits([]);
      setSearched(true);
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  function openAccount(accountId: string) {
    navigate(`/dashboard?accountId=${encodeURIComponent(accountId)}`);
  }

  const bandwidthGb = hub
    ? (
        (hub.usage.bytes_uploaded_month + hub.usage.bytes_downloaded_month) /
        (1024 * 1024 * 1024)
      ).toFixed(2)
    : "0.00";
  const activeTransfers =
    hub?.recent_transfers.filter((transfer) => transfer.status !== "completed").length ?? 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
            Command center
          </p>
          <h1 className="mt-1 text-lg font-semibold">Your drive hub</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Search across accounts and review recent activity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="touch-target flex shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)]"
          aria-label="Refresh hub"
        >
          <RefreshCw className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </header>

      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
      )}

      {loading && !hub ? (
        <p className="mt-8 text-center text-sm text-[var(--muted)]">Loading command center...</p>
      ) : hub ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Stat label="Accounts" value={`${hub.accounts_linked}/${hub.account_limit}`} />
          <Stat label="Plan" value={hub.usage.plan} />
          <Stat
            label="Bandwidth"
            value={
              hub.usage.max_bandwidth_gb_month <= 0
                ? `${bandwidthGb} GB`
                : `${bandwidthGb} / ${hub.usage.max_bandwidth_gb_month} GB`
            }
            hint={hub.usage.max_bandwidth_gb_month <= 0 ? "Unlimited" : "this month"}
          />
          <Stat
            label="Transfers"
            value={String(hub.recent_transfers.length)}
            hint={activeTransfers > 0 ? `${activeTransfers} in progress` : "recent"}
          />
        </div>
      ) : null}

      <section className="mt-5">
        <h2 className="text-sm font-semibold">Search all accounts</h2>
        <form onSubmit={runSearch} className="mt-2 flex gap-2">
          <label className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-[var(--muted)]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="File name..."
              className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
          <button
            type="submit"
            disabled={searching}
            className="touch-target rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {searching ? "..." : "Search"}
          </button>
        </form>

        {searched && hits.length === 0 && (
          <p className="mt-3 text-sm text-[var(--muted)]">No matching files found.</p>
        )}
        {hits.length > 0 && (
          <ul className="mt-3 space-y-2">
            {hits.map((hit, index) => (
              <li key={`${hit.account_id}-${hit.file.id}-${index}`}>
                <button
                  type="button"
                  onClick={() => openAccount(hit.account_id)}
                  className="touch-target flex w-full flex-col justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-left"
                >
                  <span className="truncate text-sm font-medium">{hit.file.name}</span>
                  <span className="mt-0.5 text-xs text-[var(--muted)]">
                    {hit.account_label} - {formatBytes(hit.file.size)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hub && hub.recent_files.length > 0 && !searched && (
        <section className="mt-5">
          <h2 className="text-sm font-semibold">Recent files</h2>
          <ul className="mt-2 space-y-2">
            {hub.recent_files.slice(0, 6).map((file) => (
              <li key={file.id}>
                <button
                  type="button"
                  onClick={() => openAccount(file.telegram_account_id)}
                  className="touch-target flex w-full flex-col justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-left"
                >
                  <span className="truncate text-sm font-medium">{file.file_name}</span>
                  <span className="mt-0.5 text-xs text-[var(--muted)]">
                    {file.account_label ?? "Telegram account"} - {formatBytes(file.size)} -{" "}
                    {formatRelativeTime(file.accessed_at)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Recent transfers</h2>
          <button
            type="button"
            onClick={() => navigate("/transfers")}
            className="touch-target text-xs text-[var(--accent)]"
          >
            Open transfers
          </button>
        </div>
        {transfers.length === 0 && !loading ? (
          <p className="mt-3 text-sm text-[var(--muted)]">No transfer history yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {transfers.slice(0, 5).map((transfer) => (
              <HistoryTransferRow key={transfer.id} row={transfer} spacious />
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5 pb-4">
        <h2 className="text-sm font-semibold">Web features</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Teams and share-link management continue in the web app.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <BrowserLink label="Shares" path="/shares" />
          <BrowserLink label="Teams" path="/teams" />
        </div>
      </section>
    </div>
  );
}
