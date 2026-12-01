import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchHubTransfers, type TransferLogRow } from "@tgdrive/client/api";
import { RefreshCw } from "lucide-react";
import {
  ActiveTransferRow,
  HistoryTransferRow,
  mapDownloads,
  mapUploads,
} from "../components/transfer/transfer-display";
import {
  useActiveTransferCount,
  useTransferActions,
  useTransferMeta,
  useTransferQueues,
} from "../lib/transfer-queue-bridge";
import { isMobileUi } from "../lib/platform";

const PULL_THRESHOLD = 56;
const MAX_PULL = 88;

export default function TransfersPage() {
  const mobile = isMobileUi();
  const { downloads, uploads } = useTransferQueues();
  const actions = useTransferActions();
  const meta = useTransferMeta();
  const activeCount = useActiveTransferCount();

  const [tab, setTab] = useState<"active" | "history">("active");
  const [history, setHistory] = useState<TransferLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pullStartY = useRef(0);
  const pullActiveRef = useRef(false);

  const activeItems = useMemo(
    () => [...mapDownloads(downloads), ...mapUploads(uploads)],
    [downloads, uploads]
  );

  const hasActiveWork = activeItems.some(
    (i) => i.status === "pending" || i.status === "active" || i.status === "waiting"
  );

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setHistory(await fetchHubTransfers(30));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load transfers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
    const t = window.setInterval(() => void loadHistory(), 30_000);
    return () => window.clearInterval(t);
  }, [loadHistory]);

  useEffect(() => {
    if (hasActiveWork) setTab("active");
  }, [hasActiveWork]);

  useEffect(() => {
    if (!hasActiveWork && activeItems.some((i) => i.status === "success")) {
      void loadHistory();
    }
  }, [hasActiveWork, activeItems, loadHistory]);

  async function handlePullRefresh() {
    await Promise.all([loadHistory()]);
  }

  function handlePullTouchStart(e: React.TouchEvent) {
    const el = scrollRef.current;
    if (!el || el.scrollTop > 0) return;
    pullActiveRef.current = true;
    pullStartY.current = e.touches[0]?.clientY ?? 0;
  }

  function handlePullTouchMove(e: React.TouchEvent) {
    if (!pullActiveRef.current) return;
    const y = e.touches[0]?.clientY ?? 0;
    const delta = Math.max(0, Math.min(MAX_PULL, y - pullStartY.current));
    setPullDistance(delta);
  }

  function handlePullTouchEnd() {
    if (!pullActiveRef.current) return;
    pullActiveRef.current = false;
    const distance = pullDistance;
    setPullDistance(0);
    if (distance < PULL_THRESHOLD || pullRefreshing) return;
    void (async () => {
      setPullRefreshing(true);
      try {
        await handlePullRefresh();
      } finally {
        setPullRefreshing(false);
      }
    })();
  }

  function cancelAll() {
    actions.cancelAllDownloads?.();
    actions.cancelAllUploads?.();
  }

  function clearFinished() {
    actions.clearFinishedDownloads?.();
    actions.clearFinishedUploads?.();
  }

  return (
    <div
      ref={scrollRef}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      onTouchStart={mobile ? handlePullTouchStart : undefined}
      onTouchMove={mobile ? handlePullTouchMove : undefined}
      onTouchEnd={mobile ? handlePullTouchEnd : undefined}
      onTouchCancel={
        mobile
          ? () => {
              pullActiveRef.current = false;
              setPullDistance(0);
            }
          : undefined
      }
    >
      {mobile && (pullDistance > 0 || pullRefreshing) && (
        <div
          className="flex items-center justify-center text-[var(--muted)]"
          style={{ height: `${pullRefreshing ? 40 : pullDistance}px` }}
          aria-hidden
        >
          <RefreshCw
            className={`h-5 w-5 ${
              pullRefreshing || pullDistance > PULL_THRESHOLD
                ? "animate-spin text-[var(--accent)]"
                : ""
            }`}
          />
        </div>
      )}

      <div className="px-4 py-4">
        <h1 className="text-lg font-semibold">Transfers</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {mobile
            ? "Upload from Drive (+). Downloads save to Downloads/TelegramDrive."
            : "Active transfers from your Drive session."}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {meta.uploadPaused && (
            <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-xs text-amber-300">
              Uploads paused
            </span>
          )}
          {meta.isOnline === false && (
            <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-xs text-amber-300">
              Offline
            </span>
          )}
          {(meta.deferredUploadCount ?? 0) > 0 && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs text-amber-200">
              {meta.deferredUploadCount} queued for network
            </span>
          )}
          {activeCount > 0 && (
            <span className="rounded-full bg-[var(--accent)]/20 px-2.5 py-1 text-xs text-[var(--accent)]">
              {activeCount} active
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-lg border border-[var(--border)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("active")}
              className={`touch-target rounded-md px-3 py-2 ${
                tab === "active" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : ""
              }`}
            >
              Active ({activeItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`touch-target rounded-md px-3 py-2 ${
                tab === "history" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : ""
              }`}
            >
              Server history
            </button>
          </div>
          <div className="flex gap-3 text-xs">
            {hasActiveWork && (
              <button type="button" onClick={cancelAll} className="touch-target text-red-400">
                Cancel all
              </button>
            )}
            <button type="button" onClick={clearFinished} className="touch-target text-[var(--accent)]">
              Clear finished
            </button>
            {tab === "history" && (
              <button
                type="button"
                onClick={() => void loadHistory()}
                className="touch-target text-[var(--muted)]"
              >
                Refresh
              </button>
            )}
          </div>
        </div>

        {tab === "active" ? (
          activeItems.length === 0 ? (
            <p className="mt-8 text-center text-sm text-[var(--muted)]">
              No transfers yet. Start an upload or download from Drive.
            </p>
          ) : (
            <ul className="mt-4 space-y-2 pb-4">
              {activeItems.map((item) => (
                <ActiveTransferRow key={item.id} item={item} spacious />
              ))}
            </ul>
          )
        ) : (
          <>
            {loading && history.length === 0 && (
              <p className="mt-8 text-center text-sm text-[var(--muted)]">Loading…</p>
            )}
            {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
            {!loading && !error && history.length === 0 && (
              <p className="mt-8 text-center text-sm text-[var(--muted)]">
                No server transfer history yet.
              </p>
            )}
            {history.length > 0 && (
              <ul className="mt-4 space-y-2 pb-4">
                {history.map((row) => (
                  <HistoryTransferRow key={row.id} row={row} spacious />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
