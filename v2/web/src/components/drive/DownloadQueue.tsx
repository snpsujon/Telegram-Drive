"use client";

import type { DownloadQueueItem } from "@/lib/queue-types";

type Props = {
  items: DownloadQueueItem[];
  onClearFinished: () => void;
  onCancelAll: () => void;
};

export function DownloadQueue({ items, onClearFinished, onCancelAll }: Props) {
  if (items.length === 0) return null;

  const hasActive = items.some(
    (i) => i.status === "pending" || i.status === "downloading"
  );

  return (
    <div className="fixed bottom-4 left-4 z-[100] w-80 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
        <h4 className="text-sm font-medium">Downloads</h4>
        <div className="flex gap-2">
          {hasActive && (
            <button
              type="button"
              onClick={onCancelAll}
              className="text-xs text-red-400 hover:underline"
            >
              Cancel all
            </button>
          )}
          <button
            type="button"
            onClick={onClearFinished}
            className="text-xs text-[var(--accent)] hover:underline"
          >
            Clear finished
          </button>
        </div>
      </div>
      <ul className="max-h-60 space-y-2 overflow-y-auto p-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded-lg bg-[var(--background)] p-2 text-sm"
          >
            <div className="flex items-center gap-2">
              <StatusDot status={item.status} />
              <span
                className="flex-1 truncate text-[var(--muted)]"
                title={item.filename}
              >
                {item.filename}
              </span>
              {item.status === "downloading" && item.progress !== undefined && (
                <span className="font-mono text-xs text-[var(--accent)]">
                  {item.progress}%
                </span>
              )}
            </div>
            {item.status === "downloading" && (
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--border)]">
                <div
                  className="h-full bg-[var(--accent)] transition-all"
                  style={{ width: `${item.progress ?? 0}%` }}
                />
              </div>
            )}
            {item.status === "error" && item.error && (
              <p className="mt-1 truncate text-xs text-red-400">{item.error}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusDot({ status }: { status: DownloadQueueItem["status"] }) {
  const colors: Record<DownloadQueueItem["status"], string> = {
    pending: "bg-amber-500",
    downloading: "bg-blue-500 animate-pulse",
    success: "bg-emerald-500",
    error: "bg-red-500",
    cancelled: "bg-gray-500",
  };
  return <span className={`h-2 w-2 shrink-0 rounded-full ${colors[status]}`} />;
}
