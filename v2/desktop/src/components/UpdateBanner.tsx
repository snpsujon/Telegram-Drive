import { Download, RefreshCw, X } from "lucide-react";

type Props = {
  available: boolean;
  version: string | null;
  downloading: boolean;
  progress: number;
  onUpdate: () => void;
  onDismiss: () => void;
};

export function UpdateBanner({
  available,
  version,
  downloading,
  progress,
  onUpdate,
  onDismiss,
}: Props) {
  if (!available) return null;

  return (
    <div
      className="fixed top-0 right-0 left-0 z-[60] border-b border-[var(--accent)]/40 bg-[var(--accent)]/95 px-4 py-2.5 text-white shadow-lg backdrop-blur-sm"
      role="status"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-3 text-sm">
        {downloading ? (
          <>
            <RefreshCw className="h-4 w-4 shrink-0 animate-spin" />
            <span>Downloading update… {progress}%</span>
            <div className="h-2 w-32 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </>
        ) : (
          <>
            <span className="font-medium">
              Version {version} is available.
            </span>
            <button
              type="button"
              onClick={onUpdate}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-[var(--accent)] hover:bg-white/90"
            >
              <Download className="h-4 w-4" />
              Update now
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="rounded p-1 text-white/80 hover:text-white"
              title="Dismiss"
              aria-label="Dismiss update"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
