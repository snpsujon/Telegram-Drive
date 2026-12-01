import { FolderUp, LayoutGrid, List, RefreshCw, Upload, X } from "lucide-react";

export type DriveBrowserHeaderProps = {
  accountLabel: string;
  activeFolderName: string;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  onUploadFiles: () => void;
  onUploadFolder: () => void;
  onRefresh: () => void;
  onClose?: () => void;
  hideUpload?: boolean;
  compact?: boolean;
};

export function DriveBrowserHeader({
  accountLabel,
  activeFolderName,
  viewMode,
  onViewModeChange,
  onUploadFiles,
  onUploadFolder,
  onRefresh,
  onClose,
  hideUpload = false,
  compact = false,
}: DriveBrowserHeaderProps) {
  return (
    <header
      className={`flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)] ${
        compact ? "px-3 py-2" : "gap-3 px-4 py-3"
      }`}
    >
      <div className="min-w-0">
        {!compact && <p className="text-xs text-[var(--muted)]">Browsing</p>}
        <p className={`truncate font-semibold ${compact ? "text-sm" : ""}`}>
          {compact ? activeFolderName : `${accountLabel} · ${activeFolderName}`}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        {!hideUpload && (
          <>
            <button
              type="button"
              onClick={onUploadFiles}
              className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90"
            >
              <Upload className="h-4 w-4" />
              {!compact && "Upload files"}
            </button>
            <button
              type="button"
              onClick={onUploadFolder}
              className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--background)]"
              title="Upload all files from a folder on your computer"
            >
              <FolderUp className="h-4 w-4" />
              {!compact && "Upload folder"}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => onViewModeChange("grid")}
          className={`touch-target rounded p-2 ${viewMode === "grid" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : "text-[var(--muted)]"}`}
          title="Grid view"
          aria-label="Grid view"
        >
          <LayoutGrid className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange("list")}
          className={`touch-target rounded p-2 ${viewMode === "list" ? "bg-[var(--accent)]/20 text-[var(--accent)]" : "text-[var(--muted)]"}`}
          title="List view"
          aria-label="List view"
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          className="touch-target rounded p-2 text-[var(--muted)] hover:bg-[var(--background)]"
          title="Refresh"
          aria-label="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded p-2 text-[var(--muted)] hover:bg-[var(--background)]"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </header>
  );
}
