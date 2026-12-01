import { Download, FolderInput, X } from "lucide-react";

type Props = {
  count: number;
  onMove: () => void;
  onDownload: () => void;
  onClear: () => void;
};

export function MobileSelectionBar({ count, onMove, onDownload, onClear }: Props) {
  if (count <= 0) return null;

  return (
    <div className="shrink-0 border-b border-[var(--border)] bg-[var(--card)] px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--accent)]">{count} selected</span>
        <button type="button" onClick={onClear} className="touch-target rounded p-1 text-[var(--muted)]">
          <X className="h-5 w-5" aria-label="Clear selection" />
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onMove}
          className="touch-target flex flex-1 min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] text-sm"
        >
          <FolderInput className="h-4 w-4" />
          Move
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="touch-target flex flex-1 min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] text-sm"
        >
          <Download className="h-4 w-4" />
          Download
        </button>
      </div>
    </div>
  );
}
