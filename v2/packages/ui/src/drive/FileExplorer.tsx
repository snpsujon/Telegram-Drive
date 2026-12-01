import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown, MoreVertical, RefreshCw } from "lucide-react";
import type { DriveFile } from "@tgdrive/client/types";
import { formatBytes } from "../lib/format";
import { FileCard } from "./FileCard";
import { FileTypeIcon } from "./FileTypeIcon";

type SortField = "name" | "size" | "date";
type SortDirection = "asc" | "desc";

export type FileExplorerProps = {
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
  onRetry?: () => void;
  retryHint?: string;
  readOnly?: boolean;
  compact?: boolean;
  onPullRefresh?: () => void | Promise<void>;
  hideBulkToolbar?: boolean;
  onFileMenu?: (file: DriveFile) => void;
  onLongPressSelect?: (fileId: number) => void;
};

const PULL_THRESHOLD = 56;
const MAX_PULL = 88;

type FileListRowProps = {
  file: DriveFile;
  selected: boolean;
  showSelection: boolean;
  readOnly: boolean;
  style: CSSProperties;
  onToggleSelect?: () => void;
  onOpen?: (file: DriveFile) => void;
  onDownload?: (file: DriveFile) => void;
  onDelete?: (file: DriveFile) => void;
  onFileMenu?: (file: DriveFile) => void;
  onLongPressSelect?: (fileId: number) => void;
};

function FileListRow({
  file,
  selected,
  showSelection,
  readOnly,
  style,
  onToggleSelect,
  onOpen,
  onDownload,
  onDelete,
  onFileMenu,
  onLongPressSelect,
}: FileListRowProps) {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  function clearLongPress() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  return (
    <div
      className={`absolute left-0 top-0 flex w-full items-center gap-3 border-b border-[var(--border)] px-2 text-sm ${
        selected ? "bg-[var(--accent)]/10" : ""
      }`}
      style={style}
      onTouchStart={() => {
        if (!onLongPressSelect) return;
        clearLongPress();
        longPressTimer.current = setTimeout(() => {
          longPressFired.current = true;
          onLongPressSelect(file.id);
          longPressTimer.current = null;
        }, 520);
      }}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
    >
      {showSelection && (
        <input type="checkbox" checked={selected} onChange={() => onToggleSelect?.()} />
      )}
      <FileTypeIcon name={file.name} iconType={file.icon_type} className="h-5 w-5 shrink-0" />
      <button
        type="button"
        onClick={() => {
          if (longPressFired.current) {
            longPressFired.current = false;
            return;
          }
          onOpen?.(file);
        }}
        className="flex-1 truncate text-left hover:text-[var(--accent)]"
      >
        {file.name}
      </button>
      <span className="text-xs text-[var(--muted)]">{formatBytes(file.size)}</span>
      {onDownload && (
        <button
          type="button"
          onClick={() => onDownload(file)}
          className="text-xs text-[var(--accent)] hover:underline"
        >
          ↓
        </button>
      )}
      {onFileMenu && (
        <button
          type="button"
          onClick={() => onFileMenu(file)}
          className="touch-target rounded p-1 text-[var(--muted)]"
          aria-label="File actions"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
      {!readOnly && onDelete && !onFileMenu && (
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
}

function useGridColumns(
  containerRef: React.RefObject<HTMLDivElement | null>,
  mobileBreakpoints?: boolean
) {
  const [columns, setColumns] = useState(4);
  const [containerWidth, setContainerWidth] = useState(800);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth || 800;
      setContainerWidth(width);
      if (mobileBreakpoints) {
        if (width < 480) setColumns(2);
        else if (width < 768) setColumns(3);
        else if (width < 1024) setColumns(4);
        else setColumns(5);
      } else if (width < 640) setColumns(2);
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
  onRetry,
  retryHint,
  readOnly = false,
  compact = false,
  onPullRefresh,
  hideBulkToolbar = false,
  onFileMenu,
  onLongPressSelect,
}: FileExplorerProps) {
  const selectionCount = selectedIds?.size ?? 0;
  const allSelected = files.length > 0 && selectionCount === files.length;
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const parentRef = useRef<HTMLDivElement>(null);
  const { columns, containerWidth } = useGridColumns(parentRef, compact);
  const [pullDistance, setPullDistance] = useState(0);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const pullStartYRef = useRef(0);
  const pullActiveRef = useRef(false);
  const pullDistanceRef = useRef(0);
  pullDistanceRef.current = pullDistance;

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
      setSortDirection((d: SortDirection) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }

  const handlePullTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (!onPullRefresh || pullRefreshing) return;
      const el = parentRef.current;
      if (!el || el.scrollTop > 2) return;
      pullStartYRef.current = e.touches[0]?.clientY ?? 0;
      pullActiveRef.current = true;
    },
    [onPullRefresh, pullRefreshing]
  );

  const handlePullTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!pullActiveRef.current || !onPullRefresh || pullRefreshing) return;
      const el = parentRef.current;
      if (!el || el.scrollTop > 2) {
        pullActiveRef.current = false;
        setPullDistance(0);
        return;
      }
      const dy = (e.touches[0]?.clientY ?? 0) - pullStartYRef.current;
      setPullDistance(dy > 0 ? Math.min(dy * 0.45, MAX_PULL) : 0);
    },
    [onPullRefresh, pullRefreshing]
  );

  const handlePullTouchEnd = useCallback(() => {
    if (!pullActiveRef.current || !onPullRefresh) return;
    pullActiveRef.current = false;
    const distance = pullDistanceRef.current;
    setPullDistance(0);
    if (distance < PULL_THRESHOLD || pullRefreshing) return;
    void (async () => {
      setPullRefreshing(true);
      try {
        await onPullRefresh();
      } finally {
        setPullRefreshing(false);
      }
    })();
  }, [onPullRefresh, pullRefreshing]);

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

  if (error && files.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm">
        <p className="text-red-400">{error}</p>
        {retryHint && <p className="text-[var(--muted)]">{retryHint}</p>}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Retry now
          </button>
        )}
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

  const showSelection = !readOnly && !hideBulkToolbar && onToggleSelect;

  return (
    <div
      ref={parentRef}
      className={`flex-1 overflow-auto ${compact ? "p-2" : "p-4"}`}
      onTouchStart={onPullRefresh ? handlePullTouchStart : undefined}
      onTouchMove={onPullRefresh ? handlePullTouchMove : undefined}
      onTouchEnd={onPullRefresh ? handlePullTouchEnd : undefined}
      onTouchCancel={onPullRefresh ? () => { pullActiveRef.current = false; setPullDistance(0); } : undefined}
    >
      {onPullRefresh && (pullDistance > 0 || pullRefreshing) && (
        <div
          className="flex items-center justify-center text-[var(--muted)] transition-[height]"
          style={{ height: `${pullRefreshing ? 40 : pullDistance}px` }}
          aria-hidden
        >
          <RefreshCw
            className={`h-5 w-5 ${pullRefreshing || pullDistance > PULL_THRESHOLD ? "animate-spin text-[var(--accent)]" : ""}`}
          />
        </div>
      )}
      {error && files.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          <span className="flex-1">{error}</span>
          {retryHint && <span className="text-xs text-[var(--muted)]">{retryHint}</span>}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-xs text-[var(--accent)] hover:underline"
            >
              Retry
            </button>
          )}
        </div>
      )}
      <div className={`mb-3 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] ${compact ? "gap-1" : ""}`}>
        {showSelection && files.length > 0 && (
          <label className="flex items-center gap-1.5 rounded px-2 py-1 hover:bg-[var(--card)]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => (allSelected ? onClearSelection?.() : onSelectAll?.())}
            />
            Select all
          </label>
        )}
        {!readOnly && selectionCount > 0 && onDownloadSelected && (
          <button
            type="button"
            onClick={onDownloadSelected}
            className="rounded bg-[var(--accent)]/20 px-2 py-1 font-medium text-[var(--accent)] hover:bg-[var(--accent)]/30"
          >
            Download selected ({selectionCount})
          </button>
        )}
        {selectionCount > 0 && onClearSelection && !hideBulkToolbar && (
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded px-2 py-1 hover:bg-[var(--card)]"
          >
            Clear
          </button>
        )}
        {!readOnly && onDownloadAll && files.length > 0 && (
          <button
            type="button"
            onClick={onDownloadAll}
            className="rounded px-2 py-1 text-[var(--foreground)] hover:bg-[var(--card)]"
          >
            Download folder
          </button>
        )}
        {!compact && <span className="text-[var(--border)]">|</span>}
        {!compact && <span>Sort:</span>}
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
                    readOnly={readOnly}
                    onToggleSelect={
                      showSelection ? () => onToggleSelect!(file.id) : undefined
                    }
                    onOpen={onOpen ? () => onOpen(file) : undefined}
                    onDownload={onDownload ? () => onDownload(file) : undefined}
                    onDelete={!readOnly && onDelete ? () => onDelete(file) : undefined}
                    onMenuClick={onFileMenu ? () => onFileMenu(file) : undefined}
                    onLongPress={
                      onLongPressSelect ? () => onLongPressSelect(file.id) : undefined
                    }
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
              <FileListRow
                key={virtualRow.key}
                file={file}
                selected={!!selectedIds?.has(file.id)}
                showSelection={!!showSelection}
                readOnly={readOnly}
                style={{
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
                onToggleSelect={showSelection ? () => onToggleSelect!(file.id) : undefined}
                onOpen={onOpen}
                onDownload={onDownload}
                onDelete={onDelete}
                onFileMenu={onFileMenu}
                onLongPressSelect={onLongPressSelect}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
