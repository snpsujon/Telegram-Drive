"use client";

import { useEffect, useState } from "react";
import { File, FileImage, FileVideo, FileAudio, FileText } from "lucide-react";
import { fetchThumbnailObjectUrl } from "@/lib/media";
import { isImageFile } from "@/lib/file-types";
import type { DriveFile } from "@/lib/types";
import { formatBytes } from "@/lib/format";

function FileIcon({ name, iconType }: { name: string; iconType?: string }) {
  if (iconType === "image") return <FileImage className="h-8 w-8 text-sky-400" />;
  if (iconType === "video") return <FileVideo className="h-8 w-8 text-violet-400" />;
  if (iconType === "audio") return <FileAudio className="h-8 w-8 text-emerald-400" />;
  if (iconType === "pdf") return <FileText className="h-8 w-8 text-amber-400" />;

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(ext)) {
    return <FileImage className="h-8 w-8 text-sky-400" />;
  }
  if (["mp4", "mkv", "avi", "mov", "webm"].includes(ext)) {
    return <FileVideo className="h-8 w-8 text-violet-400" />;
  }
  if (["mp3", "wav", "ogg", "flac", "m4a"].includes(ext)) {
    return <FileAudio className="h-8 w-8 text-emerald-400" />;
  }
  if (
    [
      "pdf",
      "doc",
      "docx",
      "txt",
      "md",
      "json",
      "xml",
      "html",
      "htm",
      "csv",
      "log",
      "yaml",
      "yml",
      "xlsx",
      "xls",
    ].includes(ext)
  ) {
    return <FileText className="h-8 w-8 text-amber-400" />;
  }
  return <File className="h-8 w-8 text-[var(--muted)]" />;
}

type Props = {
  file: DriveFile;
  accountId?: string;
  folderId?: number | null;
  height?: number;
  selected?: boolean;
  onToggleSelect?: () => void;
  onOpen?: () => void;
  onDownload?: () => void;
  onDelete?: () => void;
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
}: Props) {
  const [thumb, setThumb] = useState<string | null>(null);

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
  }, [accountId, file.id, folderId, file.name]);

  return (
    <div
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen?.()}
      className={`group flex cursor-pointer flex-col rounded-xl border bg-[var(--card)] p-3 transition hover:border-[var(--accent)]/50 ${
        selected ? "border-[var(--accent)] ring-1 ring-[var(--accent)]/40" : "border-[var(--border)]"
      }`}
      style={height ? { height: `${height}px` } : undefined}
    >
      <div className="relative flex flex-1 flex-col items-center justify-center gap-2 overflow-hidden rounded-lg py-2">
        {onToggleSelect && (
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
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />
        ) : (
          <FileIcon name={file.name} iconType={file.icon_type} />
        )}
        <p className="relative z-10 line-clamp-2 w-full text-center text-xs font-medium drop-shadow" title={file.name}>
          {file.name}
        </p>
      </div>
      <div className="mt-auto flex items-center justify-between gap-1 border-t border-[var(--border)] pt-2 text-[10px] text-[var(--muted)]">
        <span>{formatBytes(file.size)}</span>
        {(onDownload || onDelete) && (
          <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
            {onDownload && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  onDownload();
                }}
                className="rounded px-1.5 py-0.5 text-[10px] text-[var(--accent)] hover:bg-[var(--accent)]/10"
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
