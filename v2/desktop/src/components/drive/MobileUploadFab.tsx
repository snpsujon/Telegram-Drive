import { Upload } from "lucide-react";

type Props = {
  onClick: () => void;
  disabled?: boolean;
};

/** Floating upload button above the mobile bottom nav. */
export function MobileUploadFab({ onClick, disabled }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-lg transition hover:opacity-90 disabled:opacity-50 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))]"
      aria-label="Upload files"
    >
      <Upload className="h-6 w-6" aria-hidden />
    </button>
  );
}
