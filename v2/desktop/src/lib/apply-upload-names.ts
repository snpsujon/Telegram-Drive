import type { DriveFile } from "@tgdrive/client/types";
import type { UploadQueueItem } from "./queue-types";

/** Patch generic Telegram names using recent successful uploads. */
export function applyUploadNames(
  files: DriveFile[],
  uploadQueue: UploadQueueItem[]
): DriveFile[] {
  const recent = uploadQueue.filter((i) => i.status === "success");
  if (recent.length === 0) return files;

  const bySize = new Map<number, string[]>();
  for (const item of recent) {
    const list = bySize.get(item.size) ?? [];
    list.push(item.name);
    bySize.set(item.size, list);
  }

  return files.map((f) => {
    if (!isGenericTelegramName(f.name)) return f;
    const candidates = bySize.get(f.size);
    if (!candidates?.length) return f;
    const name = candidates.shift()!;
    bySize.set(f.size, candidates);
    const ext = name.includes(".") ? name.split(".").pop() : undefined;
    return { ...f, name, file_ext: ext ?? f.file_ext };
  });
}

function isGenericTelegramName(name: string): boolean {
  return name === "file" || /^file_\d+(\.[a-z0-9]+)?$/i.test(name) || /^doc\d+_/i.test(name);
}
