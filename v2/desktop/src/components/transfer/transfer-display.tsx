import type { TransferLogRow } from "@tgdrive/client/api";
import { formatBytes, formatRelativeTime } from "../../lib/format";
import type { DownloadQueueItem, UploadQueueItem } from "../../lib/queue-types";

export type ActiveTransferItem = {
  id: string;
  label: string;
  kind: "upload" | "download";
  status: "pending" | "waiting" | "active" | "success" | "error" | "cancelled";
  progress?: number;
  error?: string;
  detail?: string;
};

export function mapDownloads(items: DownloadQueueItem[]): ActiveTransferItem[] {
  return items.map((item) => ({
    id: `dl-${item.id}`,
    label: item.filename,
    kind: "download" as const,
    status:
      item.status === "downloading"
        ? "active"
        : item.status === "pending"
          ? "pending"
          : item.status,
    progress: item.progress,
    error: item.error,
    detail: item.destPath,
  }));
}

export function mapUploads(items: UploadQueueItem[]): ActiveTransferItem[] {
  return items.map((item) => ({
    id: `ul-${item.id}`,
    label: item.name,
    kind: "upload" as const,
    status:
      item.status === "uploading"
        ? "active"
        : item.status === "deferred"
          ? "waiting"
          : item.status === "pending"
            ? "pending"
            : item.status,
    progress: item.progress,
    error: item.error,
    detail: item.deferReason,
  }));
}

export function countActiveTransfers(
  downloads: DownloadQueueItem[],
  uploads: UploadQueueItem[]
): number {
  const items = [...mapDownloads(downloads), ...mapUploads(uploads)];
  return items.filter(
    (i) => i.status === "pending" || i.status === "active" || i.status === "waiting"
  ).length;
}

function StatusDot({ status }: { status: ActiveTransferItem["status"] }) {
  const colors: Record<ActiveTransferItem["status"], string> = {
    pending: "bg-amber-500",
    waiting: "bg-amber-400/80",
    active: "bg-blue-500 animate-pulse",
    success: "bg-emerald-500",
    error: "bg-red-500",
    cancelled: "bg-gray-500",
  };
  return <span className={`h-2 w-2 shrink-0 rounded-full ${colors[status]}`} />;
}

type ActiveRowProps = {
  item: ActiveTransferItem;
  /** Larger touch targets on Transfers page. */
  spacious?: boolean;
};

export function ActiveTransferRow({ item, spacious }: ActiveRowProps) {
  const showBar = item.status === "active" && item.progress !== undefined;
  return (
    <li
      className={`rounded-lg border border-[var(--border)] bg-[var(--card)] text-sm ${
        spacious ? "p-3" : "bg-[var(--background)] p-2"
      }`}
    >
      <div className="flex items-center gap-2">
        <StatusDot status={item.status} />
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
            item.kind === "upload"
              ? "bg-violet-500/20 text-violet-300"
              : "bg-sky-500/20 text-sky-300"
          }`}
        >
          {item.kind}
        </span>
        <span className="min-w-0 flex-1 truncate font-medium" title={item.label}>
          {item.label}
        </span>
        {showBar && (
          <span className="font-mono text-xs text-[var(--accent)]">{item.progress}%</span>
        )}
      </div>
      {showBar && (
        <div className={`overflow-hidden rounded-full bg-[var(--border)] ${spacious ? "mt-2 h-1.5" : "mt-1 h-1"}`}>
          <div
            className={`h-full transition-all ${item.kind === "upload" ? "bg-violet-500" : "bg-[var(--accent)]"}`}
            style={{ width: `${item.progress}%` }}
          />
        </div>
      )}
      {item.status === "waiting" && item.detail && (
        <p className="mt-1 truncate text-xs text-amber-300/90" title={item.detail}>
          {item.detail}
        </p>
      )}
      {item.status === "success" && item.detail && item.kind === "download" && (
        <p className="mt-1 truncate text-xs text-emerald-400" title={item.detail}>
          Saved to {item.detail}
        </p>
      )}
      {item.status === "error" && item.error && (
        <p className="mt-1 text-xs text-red-400">{item.error}</p>
      )}
    </li>
  );
}

export function HistoryTransferRow({ row, spacious }: { row: TransferLogRow; spacious?: boolean }) {
  if (spacious) {
    return (
      <li className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-sm">
        <div className="flex items-start gap-2">
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
              row.kind === "upload"
                ? "bg-violet-500/20 text-violet-300"
                : "bg-sky-500/20 text-sky-300"
            }`}
          >
            {row.kind}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium" title={row.file_name}>
            {row.file_name}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
          <span>{formatBytes(row.bytes)}</span>
          <span className={row.status === "completed" ? "text-emerald-400" : undefined}>
            {row.status}
          </span>
          <span>{formatRelativeTime(row.created_at)}</span>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-[var(--muted)]">
      <span
        className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-medium uppercase ${
          row.kind === "upload"
            ? "bg-violet-500/15 text-violet-300"
            : "bg-sky-500/15 text-sky-300"
        }`}
      >
        {row.kind}
      </span>
      <span className="flex-1 truncate" title={row.file_name}>
        {row.file_name}
      </span>
      <span className="shrink-0">{formatBytes(row.bytes)}</span>
      <span
        className={`shrink-0 ${
          row.status === "completed" ? "text-emerald-400" : "text-[var(--muted)]"
        }`}
      >
        {row.status}
      </span>
      <span className="shrink-0 text-[10px]">{formatRelativeTime(row.created_at)}</span>
    </li>
  );
}
