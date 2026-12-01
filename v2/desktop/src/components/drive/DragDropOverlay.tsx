import { Upload } from "lucide-react";

type Props = {
  visible: boolean;
  folderName?: string;
};

export function DragDropOverlay({ visible, folderName }: Props) {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      aria-hidden={!visible}
    >
      <div className="mx-4 max-w-md rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--card)] px-8 py-10 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent)]/20">
          <Upload className="h-8 w-8 text-[var(--accent)]" />
        </div>
        <h3 className="text-lg font-semibold">Drop files to upload</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {folderName
            ? `Files will be uploaded to ${folderName}.`
            : "Release to add files to this folder."}
        </p>
      </div>
    </div>
  );
}
