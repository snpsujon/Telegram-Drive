import { useEffect } from "react";
import { Download, Eye, FolderInput, Trash2, X } from "lucide-react";
import type { DriveFile } from "@tgdrive/client/types";

type Props = {
  file: DriveFile | null;
  onClose: () => void;
  onOpen: (file: DriveFile) => void;
  onDownload: (file: DriveFile) => void;
  onMove: (file: DriveFile) => void;
  onDelete: (file: DriveFile) => void;
};

export function MobileFileActionSheet({
  file,
  onClose,
  onOpen,
  onDownload,
  onMove,
  onDelete,
}: Props) {
  useEffect(() => {
    if (!file) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [file]);

  if (!file) return null;

  function action(label: string, icon: React.ReactNode, onClick: () => void, danger?: boolean) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`touch-target flex w-full min-h-12 items-center gap-3 rounded-lg px-4 py-3 text-left text-sm ${
          danger ? "text-red-400 hover:bg-red-500/10" : "hover:bg-[var(--background)]"
        }`}
      >
        {icon}
        {label}
      </button>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="File actions"
      onClick={onClose}
    >
      <div
        className="rounded-t-2xl border-t border-[var(--border)] bg-[var(--card)] pb-[env(safe-area-inset-bottom,0px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold" title={file.name}>
              {file.name}
            </p>
            <p className="text-xs text-[var(--muted)]">Choose an action</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-target rounded-lg p-2 text-[var(--muted)]"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-1 p-2">
          {action("Open / preview", <Eye className="h-5 w-5 shrink-0" />, () => {
            onOpen(file);
            onClose();
          })}
          {action("Download", <Download className="h-5 w-5 shrink-0 text-[var(--accent)]" />, () => {
            onDownload(file);
            onClose();
          })}
          {action(
            "Move to folder…",
            <FolderInput className="h-5 w-5 shrink-0 text-[var(--accent)]" />,
            () => onMove(file)
          )}
          {action("Delete", <Trash2 className="h-5 w-5 shrink-0" />, () => {
            onClose();
            onDelete(file);
          }, true)}
        </div>
      </div>
    </div>
  );
}
