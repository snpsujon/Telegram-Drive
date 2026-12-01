import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { DriveFolder } from "@tgdrive/client/types";

type Props = {
  open: boolean;
  title: string;
  folders: DriveFolder[];
  busy?: boolean;
  onClose: () => void;
  onConfirm: (targetFolderId: number | null) => void;
};

export function MobileMoveSheet({ open, title, folders, busy, onClose, onConfirm }: Props) {
  const [target, setTarget] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    setTarget("");
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  function submit() {
    const folderId = target === "" ? null : parseInt(target, 10);
    onConfirm(Number.isFinite(folderId as number) ? folderId : null);
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex flex-col justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Move files"
      onClick={onClose}
    >
      <div
        className="max-h-[min(70vh,24rem)] overflow-hidden rounded-t-2xl border-t border-[var(--border)] bg-[var(--card)] pb-[env(safe-area-inset-bottom,0px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="touch-target rounded-lg p-2" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-4">
          <label className="block text-xs text-[var(--muted)]">Destination folder</label>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
          >
            <option value="">Select folder…</option>
            {folders.map((f) => (
              <option key={String(f.id)} value={f.id === null ? "" : String(f.id)}>
                {f.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || target === ""}
            onClick={submit}
            className="touch-target mt-4 w-full rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Moving…" : "Move here"}
          </button>
        </div>
      </div>
    </div>
  );
}
