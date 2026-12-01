import { useEffect, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";
import { fetchThumbnailObjectUrl } from "@tgdrive/client/media";
import type { DriveFile } from "@tgdrive/client/types";
import { formatBytes } from "../lib/format";
import { isImageFile } from "../lib/file-types";
import { FileTypeIcon } from "./FileTypeIcon";

export type FileCardProps = {
  file: DriveFile;
  accountId?: string;
  folderId?: number | null;
  height?: number;
  selected?: boolean;
  onToggleSelect?: () => void;
  onOpen?: () => void;
  onDownload?: () => void;
  onDelete?: () => void;
  readOnly?: boolean;
  onMenuClick?: () => void;
  onLongPress?: () => void;
};

export function FileCard({
  file,
  accountId,
  folderId = null,
  height,
  selected = false,
  onToggleSelect,
  onOpen,
  onDownload,
  onDelete,
  readOnly = false,
  onMenuClick,
  onLongPress,
}: FileCardProps) {
  const [thumb, setThumb] = useState<string | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  useEffect(() => {
    const wantsThumb =
      file.icon_type === "image" || (file.icon_type !== "video" && isImageFile(file.name));
    if (!accountId || !wantsThumb) return;
    let url: string | null = null;
    let cancelled = false;
    fetchThumbnailObjectUrl(accountId, file.id, folderId).then((u) => {
      if (cancelled) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      url = u;
      setThumb(u);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [accountId, file.id, folderId, file.name, file.icon_type]);

  function clearLongPress() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  return (
    <div
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={() => {
        if (longPressFired.current) {
          longPressFired.current = false;
          return;
        }
        onOpen?.();
      }}
      onKeyDown={(e) => e.key === "Enter" && onOpen?.()}
      onTouchStart={() => {
        if (!onLongPress) return;
        clearLongPress();
        longPressTimer.current = setTimeout(() => {
          longPressFired.current = true;
          onLongPress();
          longPressTimer.current = null;
        }, 520);
      }}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      onContextMenu={(e) => {
        if (!onMenuClick) return;
        e.preventDefault();
        onMenuClick();
      }}
      className={`group flex cursor-pointer flex-col rounded-xl border bg-[var(--card)] p-3 transition hover:border-[var(--accent)]/50 ${
        selected ? "border-[var(--accent)] ring-1 ring-[var(--accent)]/40" : "border-[var(--border)]"
      }`}
      style={height ? { height: `${height}px` } : undefined}
    >
      <div className="relative flex flex-1 flex-col items-center justify-center gap-2 overflow-hidden rounded-lg py-2">
        {onMenuClick && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onMenuClick();
            }}
            className="absolute right-1 top-1 z-30 touch-target rounded-full bg-black/50 p-1.5 text-white"
            aria-label="File actions"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        )}
        {!readOnly && onToggleSelect && (
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => {
              e.stopPropagation();
              onToggleSelect();
            }}
            onClick={(e) => e.stopPropagation()}
            className="absolute left-2 top-2 z-20 h-4 w-4 rounded border-[var(--border)]"
          />
        )}
        {thumb ? (
          <img
            src={thumb}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
        ) : (
          <FileTypeIcon name={file.name} iconType={file.icon_type} />
        )}
        <p
          className="relative z-10 line-clamp-2 w-full text-center text-xs font-medium drop-shadow"
          title={file.name}
        >
          {file.name}
        </p>
      </div>
      <div className="mt-auto flex items-center justify-between gap-1 border-t border-[var(--border)] pt-2 text-[10px] text-[var(--muted)]">
        <span>{formatBytes(file.size)}</span>
        {(onDownload || (!readOnly && onDelete)) && (
          <div
            className={`flex gap-1 ${onDownload ? "opacity-100" : "opacity-0 transition group-hover:opacity-100"}`}
          >
            {onDownload && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onDownload();
                }}
                className="rounded px-1.5 py-0.5 text-[10px] text-[var(--accent)] hover:bg-[var(--accent)]/10"
                title="Download"
              >
                ↓
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onDelete();
                }}
                className="rounded px-1.5 py-0.5 text-[10px] text-red-400 hover:bg-red-500/10"
                title="Delete"
              >
                ×
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
