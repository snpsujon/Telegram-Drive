"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { DriveFile } from "@/lib/types";
import { FileCard } from "./FileCard";

type SortField = "name" | "size" | "date";
type SortDirection = "asc" | "desc";

type Props = {
  files: DriveFile[];
  loading: boolean;
  error: string | null;
  viewMode?: "grid" | "list";
  accountId?: string;
  folderId?: number | null;
  selectedIds?: Set<number>;
  onToggleSelect?: (fileId: number) => void;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
  onDownloadSelected?: () => void;
  onDownloadAll?: () => void;
  onOpen?: (file: DriveFile) => void;
  onDownload?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
};

function useGridColumns(containerRef: React.RefObject<HTMLDivElement | null>) {
  const [columns, setColumns] = useState(4);
  const [containerWidth, setContainerWidth] = useState(800);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth || 800;
      setContainerWidth(width);
      if (width < 640) setColumns(2);
      else if (width < 768) setColumns(3);
      else if (width < 1024) setColumns(4);
      else if (width < 1280) setColumns(5);
      else setColumns(6);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef]);

  return { columns, containerWidth };
}

export function FileExplorer({
  files,
  loading,
  error,
  viewMode = "grid",
  accountId,
  folderId = null,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onDownloadSelected,
  onDownloadAll,
  onOpen,
  onDownload,
  onDelete,
}: Props) {
  const selectionCount = selectedIds?.size ?? 0;
  const allSelected =
    files.length > 0 && selectionCount === files.length;
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const parentRef = useRef<HTMLDivElement>(null);
  const { columns, containerWidth } = useGridColumns(parentRef);

  const GAP = 6;
  const cardWidth = (containerWidth - GAP * (columns - 1)) / columns;
  const cardHeight = cardWidth * 0.75;
  const rowHeight = Math.max(cardHeight + GAP, 140);

  const sortedFiles = useMemo(() => {
    return [...files].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "name":
          cmp = a.name.localeCompare(b.name);
          break;
        case "size":
          cmp = a.size - b.size;
          break;
        case "date":
          cmp = (a.created_at || "").localeCompare(b.created_at || "");
          break;
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });
  }, [files, sortField, sortDirection]);

  const gridRows = useMemo(() => {
    const rows: DriveFile[][] = [];
    for (let i = 0; i < sortedFiles.length; i += columns) {
      rows.push(sortedFiles.slice(i, i + columns));
    }
    return rows;
  }, [sortedFiles, columns]);

  const gridVirtualizer = useVirtualizer({
    count: gridRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: useCallback(() => rowHeight, [rowHeight]),
    overscan: 2,
    gap: GAP,
  });

  useEffect(() => {
    gridVirtualizer.measure();
  }, [rowHeight, gridVirtualizer]);

  const listVirtualizer = useVirtualizer({
    count: sortedFiles.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 48,
    overscan: 5,
  });

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-30" />;
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[var(--accent)]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
    );
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[var(--muted)]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--accent)] border-t-transparent" />
        Loading files…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-red-400">
        {error}
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-[var(--muted)]">
        No files in this folder yet.
      </div>
    );
  }

  return (
    <div ref={parentRef} className="flex-1 overflow-auto p-4">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
        {onToggleSelect && files.length > 0 && (
          <label className="flex items-center gap-1.5 rounded px-2 py-1 hover:bg-[var(--card)]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => (allSelected ? onClearSelection?.() : onSelectAll?.())}
            />
            Select all
          </label>
        )}
        {selectionCount > 0 && onDownloadSelected && (
          <button
            type="button"
            onClick={onDownloadSelected}
            className="rounded bg-[var(--accent)]/20 px-2 py-1 font-medium text-[var(--accent)] hover:bg-[var(--accent)]/30"
          >
            Download selected ({selectionCount})
          </button>
        )}
        {selectionCount > 0 && onClearSelection && (
          <button type="button" onClick={onClearSelection} className="rounded px-2 py-1 hover:bg-[var(--card)]">
            Clear
          </button>
        )}
        {onDownloadAll && files.length > 0 && (
          <button
            type="button"
            onClick={onDownloadAll}
            className="rounded px-2 py-1 hover:bg-[var(--card)] text-[var(--foreground)]"
          >
            Download folder
          </button>
        )}
        <span className="text-[var(--border)]">|</span>
        <span>Sort:</span>
        {(["name", "size", "date"] as SortField[]).map((field) => (
          <button
            key={field}
            type="button"
            onClick={() => handleSort(field)}
            className={`flex items-center gap-1 rounded px-2 py-1 hover:bg-[var(--card)] ${
              sortField === field ? "text-[var(--accent)]" : ""
            }`}
          >
            {field.charAt(0).toUpperCase() + field.slice(1)}
            <SortIcon field={field} />
          </button>
        ))}
        <span className="ml-auto">{files.length} file(s)</span>
      </div>

      {viewMode === "grid" ? (
        <div className="relative w-full" style={{ height: `${gridVirtualizer.getTotalSize()}px` }}>
          {gridVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = gridRows[virtualRow.index];
            return (
              <div
                key={virtualRow.key}
                className="absolute left-0 top-0 grid w-full"
                style={{
                  height: `${cardHeight}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                  gap: `${GAP}px`,
                }}
              >
                {row.map((file) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    accountId={accountId}
                    folderId={folderId}
                    height={cardHeight}
                    selected={selectedIds?.has(file.id)}
                    onToggleSelect={
                      onToggleSelect ? () => onToggleSelect(file.id) : undefined
                    }
                    onOpen={onOpen ? () => onOpen(file) : undefined}
                    onDownload={onDownload ? () => onDownload(file) : undefined}
                    onDelete={onDelete ? () => onDelete(file) : undefined}
                  />
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative w-full" style={{ height: `${listVirtualizer.getTotalSize()}px` }}>
          {listVirtualizer.getVirtualItems().map((virtualRow) => {
            const file = sortedFiles[virtualRow.index];
            return (
              <div
                key={virtualRow.key}
                className={`absolute left-0 top-0 flex w-full items-center gap-3 border-b border-[var(--border)] px-2 text-sm ${
                  selectedIds?.has(file.id) ? "bg-[var(--accent)]/10" : ""
                }`}
                style={{
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {onToggleSelect && (
                  <input
                    type="checkbox"
                    checked={selectedIds?.has(file.id)}
                    onChange={() => onToggleSelect(file.id)}
                  />
                )}
                <button
                  type="button"
                  onClick={() => onOpen?.(file)}
                  className="flex-1 truncate text-left hover:text-[var(--accent)]"
                >
                  {file.name}
                </button>
                <span className="text-xs text-[var(--muted)]">
                  {file.size > 0 ? `${(file.size / 1024).toFixed(1)} KB` : "—"}
                </span>
                {onDownload && (
                  <button
                    type="button"
                    onClick={() => onDownload(file)}
                    className="text-xs text-[var(--accent)] hover:underline"
                  >
                    Download
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(file)}
                    className="text-xs text-red-400 hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
