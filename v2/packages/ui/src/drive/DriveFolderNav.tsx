import type { ReactNode } from "react";
import { Folder, HardDrive } from "lucide-react";
import type { DriveFolder } from "@tgdrive/client/types";

export type DriveFolderNavProps = {
  folders: DriveFolder[];
  activeFolderId: number | null;
  loading: boolean;
  error: string | null;
  onSelectFolder: (folderId: number | null) => void;
  onRetry?: () => void;
  retryHint?: string;
  renderFolderTrailing?: (folder: DriveFolder, active: boolean) => ReactNode;
  footer?: ReactNode;
  /** Horizontal chip row for narrow / mobile layouts. */
  variant?: "sidebar" | "horizontal";
};

export function DriveFolderNav({
  folders,
  activeFolderId,
  loading,
  error,
  onSelectFolder,
  onRetry,
  retryHint,
  renderFolderTrailing,
  footer,
  variant = "sidebar",
}: DriveFolderNavProps) {
  const horizontal = variant === "horizontal";

  const folderButtons = loading ? (
    <p className={`text-xs text-[var(--muted)] ${horizontal ? "px-3 py-2" : "p-3"}`}>
      Loading folders…
    </p>
  ) : error ? (
    <div className={`space-y-2 text-xs text-red-400 ${horizontal ? "px-3 py-2" : "p-3"}`}>
      <p>{error}</p>
      {retryHint && <p className="text-[var(--muted)]">{retryHint}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="text-[var(--accent)] hover:underline"
        >
          Retry now
        </button>
      )}
    </div>
  ) : (
    <nav className={horizontal ? "flex gap-1 px-2 py-2" : "space-y-1"}>
      {folders.map((folder) => {
        const id = folder.id;
        const active = activeFolderId === id;
        const Icon = id === null ? HardDrive : Folder;
        const trailing = renderFolderTrailing?.(folder, active);
        const baseBtn = horizontal
          ? `flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition touch-target ${
              active
                ? "bg-[var(--accent)]/15 text-[var(--accent)] ring-1 ring-[var(--accent)]/40"
                : "bg-[var(--card)] text-[var(--foreground)]"
            }`
          : `flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
              active
                ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                : "text-[var(--foreground)] hover:bg-[var(--card)]"
            }`;

        if (trailing) {
          return (
            <div
              key={id ?? "saved"}
              className={
                horizontal
                  ? `flex shrink-0 items-center gap-0.5 rounded-full pr-1 ${active ? "bg-[var(--accent)]/15" : "bg-[var(--card)]"}`
                  : `group flex w-full items-center gap-0.5 rounded-lg pr-1 transition ${
                      active
                        ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                        : "text-[var(--foreground)] hover:bg-[var(--card)]"
                    }`
              }
            >
              <button type="button" onClick={() => onSelectFolder(id)} className={baseBtn}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className={horizontal ? "max-w-[8rem] truncate" : "truncate"}>
                  {folder.name}
                </span>
              </button>
              {trailing}
            </div>
          );
        }

        return (
          <button
            key={id ?? "saved"}
            type="button"
            onClick={() => onSelectFolder(id)}
            className={baseBtn}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className={horizontal ? "max-w-[8rem] truncate" : "truncate"}>{folder.name}</span>
          </button>
        );
      })}
    </nav>
  );

  if (horizontal) {
    return (
      <div className="shrink-0 overflow-x-auto border-b border-[var(--border)] bg-[var(--card)]">
        {folderButtons}
        {footer}
      </div>
    );
  }

  return (
    <aside className="w-56 shrink-0 overflow-y-auto border-r border-[var(--border)] p-2">
      {folderButtons}
      {footer}
    </aside>
  );
}
