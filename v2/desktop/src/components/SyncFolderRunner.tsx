import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  applySyncFolderRuntime,
  loadSyncFolderConfig,
  type SyncFolderConfig,
} from "../lib/sync-folder-store";
import { uploadSyncFile, type SyncUploadJob } from "../lib/sync-folder-upload";
import { isTauri } from "../lib/tauri-env";

type PickedEntry = {
  path: string;
  name: string;
  stored_name: string;
  size: number;
};

type SyncActivity = {
  id: string;
  name: string;
  status: "pending" | "uploading" | "done" | "error";
  error?: string;
};

const DEBOUNCE_MS = 1500;
const MAX_ACTIVITY = 8;

/**
 * Background service: watches the configured PC folder and uploads new/changed files.
 */
export function SyncFolderRunner() {
  const [config, setConfig] = useState<SyncFolderConfig | null>(null);
  const [activity, setActivity] = useState<SyncActivity[]>([]);
  const configRef = useRef<SyncFolderConfig | null>(null);
  const queueRef = useRef<SyncUploadJob[]>([]);
  const processingRef = useRef(false);
  const pendingRef = useRef<Map<string, PickedEntry>>(new Map());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshConfig = useCallback(async () => {
    const next = await loadSyncFolderConfig();
    setConfig(next);
    configRef.current = next;
    await applySyncFolderRuntime(next);
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    void refreshConfig();
    const onFocus = () => void refreshConfig();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshConfig]);

  const processQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;

    while (queueRef.current.length > 0) {
      const job = queueRef.current.shift()!;
      const cfg = configRef.current;
      if (!cfg?.enabled || !cfg.accountId) continue;

      setActivity((prev) => {
        const next = [
          { id: job.id, name: job.name, status: "uploading" as const },
          ...prev.filter((a) => a.id !== job.id),
        ];
        return next.slice(0, MAX_ACTIVITY);
      });

      const result = await uploadSyncFile(cfg, job);

      setActivity((prev) => {
        const next = [
          {
            id: job.id,
            name: job.name,
            status: result.ok ? ("done" as const) : ("error" as const),
            error: result.error,
          },
          ...prev.filter((a) => a.id !== job.id),
        ];
        return next.slice(0, MAX_ACTIVITY);
      });
    }

    processingRef.current = false;
  }, []);

  const enqueueEntries = useCallback(
    (entries: PickedEntry[]) => {
      const cfg = configRef.current;
      if (!cfg?.enabled || !cfg.accountId) return;

      for (const entry of entries) {
        if (entry.size < 0 || entry.name.startsWith(".")) continue;
        const id = `sync-${entry.path}`;
        const existing = queueRef.current.find((j) => j.id === id);
        if (!existing) {
          queueRef.current.push({
            id,
            name: entry.name,
            path: entry.path,
            storedName: entry.stored_name,
            size: entry.size,
          });
        }
        setActivity((prev) => {
          const next = [
            { id, name: entry.name, status: "pending" as const },
            ...prev.filter((a) => a.id !== id),
          ];
          return next.slice(0, MAX_ACTIVITY);
        });
      }
      void processQueue();
    },
    [processQueue]
  );

  const flushPending = useCallback(() => {
    const batch = Array.from(pendingRef.current.values());
    pendingRef.current.clear();
    if (batch.length) enqueueEntries(batch);
  }, [enqueueEntries]);

  useEffect(() => {
    if (!isTauri()) return;

    let unlisten: UnlistenFn | undefined;
    listen<PickedEntry>("sync-folder-file", (event) => {
      const entry = event.payload;
      pendingRef.current.set(entry.path, entry);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(flushPending, DEBOUNCE_MS);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      unlisten?.();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [flushPending]);

  if (!isTauri() || !config?.enabled || activity.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 shadow-lg">
      <p className="mb-2 text-xs font-semibold text-[var(--accent)]">PC folder sync</p>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
        {activity.map((item) => (
          <li key={item.id} className="flex items-center gap-2 text-[var(--muted)]">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                item.status === "uploading"
                  ? "bg-blue-500 animate-pulse"
                  : item.status === "done"
                    ? "bg-emerald-500"
                    : item.status === "error"
                      ? "bg-red-500"
                      : "bg-amber-500"
              }`}
            />
            <span className="flex-1 truncate" title={item.name}>
              {item.name}
            </span>
            <span className="shrink-0 capitalize">{item.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Call after saving sync settings in Settings page. */
export async function reloadSyncFolderService(): Promise<void> {
  await applySyncFolderRuntime(await loadSyncFolderConfig());
}
