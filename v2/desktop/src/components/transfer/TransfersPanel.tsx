import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { fetchHubTransfers, type TransferLogRow } from "@tgdrive/client/api";
import type { DownloadQueueItem, UploadQueueItem } from "../../lib/queue-types";
import {
  ActiveTransferRow,
  HistoryTransferRow,
  mapDownloads,
  mapUploads,
} from "./transfer-display";

type Props = {
  downloads: DownloadQueueItem[];
  uploads: UploadQueueItem[];
  uploadPaused?: boolean;
  isOnline?: boolean;
  deferredUploadCount?: number;
  onClearFinishedDownloads: () => void;
  onClearFinishedUploads: () => void;
  onCancelAllDownloads: () => void;
  onCancelAllUploads: () => void;
  /** Tighter layout above mobile bottom nav. */
  compact?: boolean;
};

export function TransfersPanel({
  downloads,
  uploads,
  uploadPaused = false,
  isOnline = true,
  deferredUploadCount = 0,
  onClearFinishedDownloads,
  onClearFinishedUploads,
  onCancelAllDownloads,
  onCancelAllUploads,
  compact = false,
}: Props) {
  const [expanded, setExpanded] = useState(true);
  const [tab, setTab] = useState<"active" | "history">("active");
  const [history, setHistory] = useState<TransferLogRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const activeItems = useMemo(
    () => [...mapDownloads(downloads), ...mapUploads(uploads)],
    [downloads, uploads]
  );

  const hasActiveWork = activeItems.some(
    (i) => i.status === "pending" || i.status === "active" || i.status === "waiting"
  );
  const activeCount = activeItems.filter(
    (i) => i.status === "pending" || i.status === "active" || i.status === "waiting"
  ).length;

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setHistory(await fetchHubTransfers(20));
    } catch {
      /* keep previous */
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!expanded) return;
    loadHistory();
    const t = window.setInterval(loadHistory, 30_000);
    return () => window.clearInterval(t);
  }, [expanded, loadHistory]);

  useEffect(() => {
    if (hasActiveWork) setExpanded(true);
  }, [hasActiveWork]);

  useEffect(() => {
    if (!hasActiveWork && activeItems.some((i) => i.status === "success")) {
      loadHistory();
    }
  }, [hasActiveWork, activeItems, loadHistory]);

  if (activeItems.length === 0 && history.length === 0 && !historyLoading) {
    return null;
  }

  function clearFinished() {
    onClearFinishedDownloads();
    onClearFinishedUploads();
  }

  function cancelAll() {
    onCancelAllDownloads();
    onCancelAllUploads();
  }

  return (
    <div className="shrink-0 border-t border-[var(--border)] bg-[var(--card)]">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between px-4 py-2 text-left hover:bg-[var(--background)]/50"
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Transfers</span>
          {uploadPaused && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
              uploads paused
            </span>
          )}
          {!isOnline && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
              offline
            </span>
          )}
          {deferredUploadCount > 0 && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">
              {deferredUploadCount} queued
            </span>
          )}
          {activeCount > 0 && (
            <span className="rounded-full bg-[var(--accent)]/20 px-2 py-0.5 text-xs text-[var(--accent)]">
              {activeCount} active
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
        ) : (
          <ChevronUp className="h-4 w-4 text-[var(--muted)]" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] px-4 pb-3 pt-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-lg border border-[var(--border)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab("active")}
                className={`rounded-md px-2.5 py-1 ${
                  tab === "active" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : ""
                }`}
              >
                Active ({activeItems.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className={`rounded-md px-2.5 py-1 ${
                  tab === "history" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : ""
                }`}
              >
                History
              </button>
            </div>
            <div className="flex gap-2 text-xs">
              {hasActiveWork && (
                <button
                  type="button"
                  onClick={cancelAll}
                  className="text-red-400 hover:underline"
                >
                  Cancel all
                </button>
              )}
              <button
                type="button"
                onClick={clearFinished}
                className="text-[var(--accent)] hover:underline"
              >
                Clear finished
              </button>
              {tab === "history" && (
                <button
                  type="button"
                  onClick={loadHistory}
                  className="text-[var(--muted)] hover:underline"
                >
                  Refresh
                </button>
              )}
            </div>
          </div>

          {tab === "active" ? (
            activeItems.length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--muted)]">
                No active transfers
              </p>
            ) : (
              <ul className={`space-y-2 overflow-y-auto ${compact ? "max-h-36" : "max-h-48"}`}>
                {activeItems.map((item) => (
                  <ActiveTransferRow key={item.id} item={item} />
                ))}
              </ul>
            )
          ) : historyLoading && history.length === 0 ? (
            <p className="py-4 text-center text-sm text-[var(--muted)]">Loading history…</p>
          ) : history.length === 0 ? (
            <p className="py-4 text-center text-sm text-[var(--muted)]">No recent transfers</p>
          ) : (
            <ul className="max-h-48 space-y-0.5 overflow-y-auto">
              {history.map((row) => (
                <HistoryTransferRow key={row.id} row={row} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
