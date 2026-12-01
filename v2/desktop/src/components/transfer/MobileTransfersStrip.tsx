import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import {
  useActiveTransferCount,
  useTransferMeta,
  useTransferQueues,
} from "../../lib/transfer-queue-bridge";
import { mapDownloads, mapUploads } from "./transfer-display";

/** Compact Drive footer: tap to open full /transfers tab. */
export function MobileTransfersStrip() {
  const activeCount = useActiveTransferCount();
  const meta = useTransferMeta();
  const { downloads, uploads } = useTransferQueues();
  const deferredCount = meta.deferredUploadCount ?? 0;

  if (activeCount === 0 && deferredCount === 0) return null;

  const activeItems = [...mapDownloads(downloads), ...mapUploads(uploads)].filter(
    (i) => i.status === "pending" || i.status === "active" || i.status === "waiting"
  );
  const preview = activeItems[0];

  return (
    <Link
      to="/transfers"
      className="flex shrink-0 items-center gap-2 border-t border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm hover:bg-[var(--background)]/60"
    >
      <span className="rounded-full bg-[var(--accent)]/20 px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
        {activeCount > 0 ? `${activeCount} active` : `${deferredCount} queued`}
      </span>
      {meta.isOnline === false && (
        <span className="text-xs text-amber-300/90">offline</span>
      )}
      {preview && (
        <span className="min-w-0 flex-1 truncate text-[var(--muted)]" title={preview.label}>
          {preview.label}
          {preview.progress !== undefined && preview.status === "active"
            ? ` · ${preview.progress}%`
            : ""}
        </span>
      )}
      <span className="shrink-0 text-xs text-[var(--accent)]">View all</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden />
    </Link>
  );
}
