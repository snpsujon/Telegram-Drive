import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { fetchUsage, type UsageSummary } from "@tgdrive/client/api";
import { formatBytes } from "../../lib/format";
import { isMobileUi } from "../../lib/platform";
import { SettingsSection } from "./SettingsSection";

export function UsageSettings() {
  const mobile = isMobileUi();
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsage(await fetchUsage());
    } catch (e) {
      setUsage(null);
      setError(e instanceof Error ? e.message : "Could not load usage");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const usedBytes =
    usage != null ? usage.bytes_uploaded_month + usage.bytes_downloaded_month : 0;
  const capBytes =
    usage != null && usage.max_bandwidth_gb_month > 0
      ? usage.max_bandwidth_gb_month * 1024 * 1024 * 1024
      : 0;
  const usagePct =
    capBytes > 0 ? Math.min(100, Math.round((usedBytes / capBytes) * 100)) : null;

  return (
    <SettingsSection
      title="Usage this month"
      description={
        usage?.usage_month
          ? `Billing period: ${usage.usage_month}`
          : "Bandwidth and plan limits from your account"
      }
    >
      <div className="mb-3 flex items-center justify-end">
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className={`touch-target flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs text-[var(--muted)] disabled:opacity-50 ${
            mobile ? "min-h-10" : ""
          }`}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {loading && !usage && !error && (
        <p className="text-sm text-[var(--muted)]">Loading usage…</p>
      )}

      {usage && (
        <>
          <p className="mb-3 text-sm">
            Plan: <span className="font-medium capitalize">{usage.plan}</span>
          </p>
          {usagePct !== null && (
            <div className="mb-4">
              <div className="mb-1 flex justify-between text-xs text-[var(--muted)]">
                <span>Bandwidth used</span>
                <span>{usagePct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
                <div
                  className={`h-full transition-all ${
                    usagePct >= 90 ? "bg-red-500" : "bg-[var(--accent)]"
                  }`}
                  style={{ width: `${usagePct}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {formatBytes(usedBytes)} of {usage.max_bandwidth_gb_month} GB
              </p>
            </div>
          )}
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-2">
              <span className="text-[var(--muted)]">Uploaded</span>
              <span>{formatBytes(usage.bytes_uploaded_month)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--muted)]">Downloaded</span>
              <span>{formatBytes(usage.bytes_downloaded_month)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--muted)]">Bandwidth cap</span>
              <span>
                {usage.max_bandwidth_gb_month <= 0
                  ? "Unlimited"
                  : `${usage.max_bandwidth_gb_month} GB`}
              </span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-[var(--muted)]">Telegram accounts</span>
              <span>{usage.max_telegram_accounts}</span>
            </li>
          </ul>
        </>
      )}
    </SettingsSection>
  );
}
