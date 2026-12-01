import { useCallback, useEffect, useState } from "react";
import {
  fetchHubDashboard,
  type HubDashboard,
  type TelegramAccount,
} from "@tgdrive/client/api";
import { isMobileUi } from "../../lib/platform";

type Props = {
  accounts: TelegramAccount[];
  /** Tighter grid and padding on Android. */
  compact?: boolean;
};

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2">
      <p className="text-[10px] uppercase text-[var(--muted)]">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
      {hint && <p className="text-[10px] text-[var(--muted)]">{hint}</p>}
    </div>
  );
}

export function CommandCenterLite({ accounts, compact = isMobileUi() }: Props) {
  const [hub, setHub] = useState<HubDashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHub(await fetchHubDashboard());
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load stats");
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  const usedGb = hub
    ? (
        (hub.usage.bytes_uploaded_month + hub.usage.bytes_downloaded_month) /
        (1024 * 1024 * 1024)
      ).toFixed(2)
    : "—";

  const activeTransfers =
    hub?.recent_transfers.filter((t) => t.status !== "completed").length ?? 0;

  return (
    <div
      className={`shrink-0 border-b border-[var(--border)] bg-[var(--card)] ${compact ? "px-3 py-2" : "px-4 py-3"}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          Command center
        </p>
        <button
          type="button"
          onClick={load}
          className="text-xs text-[var(--muted)] hover:text-[var(--accent)]"
        >
          Refresh
        </button>
      </div>

      {err && <p className="mb-2 text-xs text-red-400">{err}</p>}

      {hub && (
        <div
          className={`grid gap-2 ${compact ? "grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}
        >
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
          <Stat
            label="Transfers"
            value={String(hub.recent_transfers.length)}
            hint={activeTransfers > 0 ? `${activeTransfers} in progress` : "recent"}
          />
        </div>
      )}

      {accounts.some((a) => a.status === "error") && (
        <p className="mt-2 text-xs text-amber-400">
          {compact
            ? "Some accounts need reconnect — open the account menu and tap Relink."
            : "Some accounts need reconnect — use Relink in the sidebar."}
        </p>
      )}
    </div>
  );
}
