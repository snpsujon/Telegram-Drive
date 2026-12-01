import { useCallback, useEffect, useRef, useState } from "react";

import { invoke } from "@tauri-apps/api/core";

import { uploadDriveFile, uploadDriveFilesUrl } from "@tgdrive/client/api";

import { getAccessToken } from "@tgdrive/client/auth";

import { getClientHeader } from "@tgdrive/client/platform";

import { newTransferId, subscribeTransferEvents } from "@tgdrive/client/transfer";

import { formatTransferError } from "../lib/download-errors";

import type { UploadQueueItem } from "../lib/queue-types";

import { isAndroid } from "../lib/platform";
import {
  publishTransferMeta,
  publishUploadQueue,
  registerTransferActions,
  unregisterTransferActions,
} from "../lib/transfer-queue-bridge";
import { isTauri } from "../lib/tauri-env";

import { probeApiHealth } from "../lib/api-connection";
import {
  deletePersistedJob,
  getPersistedBlob,
  isUploadQueueDbAvailable,
  listPersistedJobs,
  syncPersistedPending,
  toPersistedJob,
} from "../lib/upload-queue-db";

import { isRetryableUploadError, retryDelayMs } from "../lib/upload-retry";

import { isUploadPaused, subscribeUploadPause } from "../lib/upload-pause";

import {

  isOverUploadLimit,

  maxUploadLabel,

  MAX_UPLOAD_BYTES,

} from "../lib/upload-limits";

import { uploadDisplayName, uploadStoredFilename } from "../lib/upload-path";

import { useNetworkStatus } from "./useNetworkStatus";
import { registerShareEnqueue } from "../lib/share-intent-bridge";



type PickedFileEntry = {

  path: string;

  name: string;

  stored_name: string;

  size: number;

};



function fileWithStoredName(file: File): File {

  const stored = uploadStoredFilename(file);

  if (stored === file.name) return file;

  const tagged = file as File & { __tdStoredName?: string };

  tagged.__tdStoredName = stored;

  return tagged;

}



function initialUploadStatus(isOnline: boolean): UploadQueueItem["status"] {

  return isOnline ? "pending" : "deferred";

}



function deferReasonForOffline(): string {
  return "Offline — will upload when connected";
}

function offlineQueueNotice(count: number): string {
  return `Queued ${count} file${count === 1 ? "" : "s"} — will upload when connected`;
}



export function useFileUpload(accountId: string, activeFolderId: number | null) {

  const isOnline = useNetworkStatus();

  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);

  const [processing, setProcessing] = useState(false);

  const [sizeWarning, setSizeWarning] = useState<string | null>(null);

  const [uploadPaused, setUploadPaused] = useState(isUploadPaused);

  const [hydrated, setHydrated] = useState(false);

  const [restoredNotice, setRestoredNotice] = useState<string | null>(null);
  const [queueNotice, setQueueNotice] = useState<string | null>(null);

  const cancelledRef = useRef<Set<string>>(new Set());

  const retryTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedAccountRef = useRef<string | null>(null);

  useEffect(() => subscribeUploadPause(() => setUploadPaused(isUploadPaused())), []);

  useEffect(() => {
    publishUploadQueue(uploadQueue);
  }, [uploadQueue]);

  // Load persisted queue when account changes
  useEffect(() => {
    let cancelled = false;
    hydratedAccountRef.current = null;
    setHydrated(false);
    setUploadQueue([]);



    (async () => {
      try {
        if (!isUploadQueueDbAvailable()) {
          return;
        }

        const jobs = await listPersistedJobs(accountId);

        if (cancelled || jobs.length === 0) {
          return;
        }

        const health = await probeApiHealth();
        const online = health.ok;

        const items: UploadQueueItem[] = [];

        for (const job of jobs) {
          let file: File | undefined;

          if (!job.filePath) {
            const blob = await getPersistedBlob(job.id);
            if (!blob) continue;

            file = new File([blob], job.storedName, {
              type: blob.type || "application/octet-stream",
            });
          }

          items.push({
            id: job.id,
            name: job.name,
            storedName: job.storedName,
            size: job.size,
            filePath: job.filePath,
            file,
            folderId: job.folderId,
            status: online ? "pending" : "deferred",
            deferReason: online ? undefined : deferReasonForOffline(),
          });
        }



        if (!cancelled && items.length > 0) {

          setUploadQueue(items);

          setRestoredNotice(`Restored ${items.length} queued upload(s)`);

        }

      } catch (e) {

        console.warn("Failed to restore upload queue:", e);

      } finally {
        if (!cancelled) {
          hydratedAccountRef.current = accountId;
          setHydrated(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accountId]);

  // Persist pending / deferred jobs (debounced)
  useEffect(() => {
    if (!hydrated || hydratedAccountRef.current !== accountId) return;



    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);

    persistTimerRef.current = setTimeout(() => {

      const pending = uploadQueue.filter(

        (i) => i.status === "pending" || i.status === "deferred"

      );

      const jobs = pending.map((item) => toPersistedJob(accountId, item));

      const filesById = new Map<string, File>();

      for (const item of pending) {

        if (item.file && !item.filePath) {

          filesById.set(item.id, item.file);

        }

      }

      syncPersistedPending(accountId, jobs, filesById).catch((e) => {

        console.warn("Failed to persist upload queue:", e);

      });

    }, 400);



    return () => {

      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);

    };

  }, [uploadQueue, accountId, hydrated]);



  // When back online, promote deferred → pending

  useEffect(() => {

    if (!isOnline) return;

    setUploadQueue((q) =>

      q.map((i) =>

        i.status === "deferred"

          ? { ...i, status: "pending", deferReason: undefined, error: undefined }

          : i

      )

    );

  }, [isOnline]);



  // While offline, new work should not stay as active pending

  useEffect(() => {

    if (isOnline) return;

    setUploadQueue((q) => {

      const needsDefer = q.some((i) => i.status === "pending");

      if (!needsDefer) return q;

      return q.map((i) =>

        i.status === "pending"

          ? { ...i, status: "deferred", deferReason: deferReasonForOffline() }

          : i

      );

    });

  }, [isOnline]);



  const scheduleRetry = useCallback((itemId: string, delayMs: number, reason: string) => {

    const existing = retryTimersRef.current.get(itemId);

    if (existing) clearTimeout(existing);



    const timer = setTimeout(() => {

      retryTimersRef.current.delete(itemId);

      setUploadQueue((q) =>

        q.map((i) =>

          i.id === itemId && i.status === "deferred"

            ? { ...i, status: "pending", deferReason: undefined, error: undefined }

            : i

        )

      );

    }, delayMs);



    retryTimersRef.current.set(itemId, timer);

    setUploadQueue((q) =>

      q.map((i) =>

        i.id === itemId

          ? { ...i, status: "deferred", progress: 0, deferReason: reason, error: undefined }

          : i

      )

    );

  }, []);



  useEffect(() => {

    return () => {

      for (const timer of retryTimersRef.current.values()) {

        clearTimeout(timer);

      }

      retryTimersRef.current.clear();

    };

  }, []);



  const processItem = useCallback(

    async (item: UploadQueueItem) => {

      setProcessing(true);

      setUploadQueue((q) =>

        q.map((i) =>

          i.id === item.id ? { ...i, status: "uploading", progress: 0, error: undefined } : i

        )

      );



      const transferId = newTransferId();

      const abort = new AbortController();



      const progressPromise = subscribeTransferEvents(

        accountId,

        transferId,

        (ev) => {

          if (cancelledRef.current.has(item.id)) return;

          setUploadQueue((q) =>

            q.map((i) =>

              i.id === item.id

                ? {

                    ...i,

                    progress: ev.percent,

                    status:

                      ev.status === "error"

                        ? "error"

                        : ev.status === "done"

                          ? "success"

                          : "uploading",

                    error: ev.error,

                  }

                : i

            )

          );

        },

        abort.signal

      ).catch(() => {});



      try {
        const pathIsContentUri = item.filePath?.startsWith("content://") ?? false;
        const useRustPath =
          isTauri() && item.filePath && !pathIsContentUri && !(isAndroid() && item.file);

        if (useRustPath) {
          const token = getAccessToken();
          await invoke("upload_file_to_api", {
            url: uploadDriveFilesUrl(accountId),
            filePath: item.filePath,
            filename: item.storedName,
            authHeader: token ? `Bearer ${token}` : "",
            clientHeader: getClientHeader(),
            transferId,
            folderId: item.folderId,
          });
        } else if (item.file) {
          await uploadDriveFile(
            accountId,
            item.folderId,
            fileWithStoredName(item.file),
            transferId
          );
        } else if (pathIsContentUri) {
          throw new Error(
            "Could not read this file. Use the + button to pick files from your device."
          );
        } else {
          throw new Error("No file source for upload");
        }



        await progressPromise;



        if (cancelledRef.current.has(item.id)) {

          cancelledRef.current.delete(item.id);

        } else {
          void deletePersistedJob(item.id).catch(() => {});
          setUploadQueue((q) =>
            q.map((i) =>
              i.id === item.id ? { ...i, status: "success", progress: 100 } : i
            )
          );
        }

      } catch (e) {

        if (!cancelledRef.current.has(item.id)) {

          if (isRetryableUploadError(e)) {

            const delay = retryDelayMs(e);

            const reason = delay

              ? `Rate limited — retrying in ${Math.ceil(delay / 1000)}s`

              : isOnline

                ? "Upload failed — will retry when connected"

                : deferReasonForOffline();

            if (delay) {

              scheduleRetry(item.id, delay, reason);

            } else {

              setUploadQueue((q) =>

                q.map((i) =>

                  i.id === item.id

                    ? {

                        ...i,

                        status: "deferred",

                        progress: 0,

                        deferReason: reason,

                        error: formatTransferError(e),

                      }

                    : i

                )

              );

            }

          } else {

            setUploadQueue((q) =>

              q.map((i) =>

                i.id === item.id

                  ? { ...i, status: "error", error: formatTransferError(e) }

                  : i

              )

            );

          }

        } else {

          cancelledRef.current.delete(item.id);

        }

      } finally {

        abort.abort();

        setProcessing(false);

      }

    },

    [accountId, isOnline, scheduleRetry]

  );



  useEffect(() => {

    if (processing || uploadPaused || !isOnline || !hydrated) return;

    const next = uploadQueue.find((i) => i.status === "pending");

    if (next) processItem(next);

  }, [uploadQueue, processing, processItem, uploadPaused, isOnline, hydrated]);



  const enqueueEntries = useCallback(

    (

      entries: Array<{

        name: string;

        storedName: string;

        size: number;

        file?: File;

        filePath?: string;

      }>

    ) => {

      const items: UploadQueueItem[] = [];

      let skipped = 0;

      const status = initialUploadStatus(isOnline);



      for (const entry of entries) {

        if (entry.size < 0 || entry.name.startsWith(".")) continue;

        if (isOverUploadLimit(entry.size)) {

          skipped += 1;

          continue;

        }

        items.push({

          id: newTransferId(),

          name: entry.name,

          storedName: entry.storedName,

          size: entry.size,

          file: entry.file,

          filePath: entry.filePath,

          folderId: activeFolderId,

          status,

          deferReason: status === "deferred" ? deferReasonForOffline() : undefined,

        });

      }



      if (skipped > 0) {

        setSizeWarning(

          `${skipped} file(s) skipped — each file must be ${maxUploadLabel()} or smaller (API limit).`

        );

      }



      if (items.length > 0) {
        setUploadQueue((prev) => [...prev, ...items]);
        if (!isOnline) {
          setQueueNotice(offlineQueueNotice(items.length));
        } else if (isAndroid()) {
          setQueueNotice(
            `Added ${items.length} file${items.length === 1 ? "" : "s"} to upload queue`
          );
        }
      }
    },

    [activeFolderId, isOnline]

  );



  const enqueueFiles = useCallback(

    (files: FileList | File[]) => {

      const list = Array.from(files).filter((f) => f.size >= 0 && !f.name.startsWith("."));

      enqueueEntries(

        list.map((file) => ({

          name: uploadDisplayName(file),

          storedName: uploadStoredFilename(file),

          size: file.size,

          file,

        }))

      );

    },

    [enqueueEntries]

  );



  const enqueuePaths = useCallback(

    (picked: PickedFileEntry[]) => {

      enqueueEntries(

        picked.map((p) => ({

          name: p.name,

          storedName: p.stored_name,

          size: p.size,

          filePath: p.path,

        }))

      );

    },

    [enqueueEntries]

  );



  const pickFiles = useCallback(
    async (opts?: { directory?: boolean }) => {
      if (opts?.directory && isAndroid()) {
        setSizeWarning("Folder upload is not available on Android. Select files instead.");
        return;
      }

      // Android WebView file picker → File blobs → uploadDriveFile (handles content:// URIs).
      if (isAndroid()) {
        const input = document.createElement("input");
        input.type = "file";
        input.multiple = true;
        input.accept = "*/*";
        input.onchange = () => {
          if (input.files?.length) enqueueFiles(input.files);
        };
        input.click();
        return;
      }

      if (isTauri()) {
        const picked = await invoke<PickedFileEntry[]>("cmd_pick_open_paths", {
          directory: !!opts?.directory,
        });
        if (picked.length) enqueuePaths(picked);
        return;
      }

      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      if (opts?.directory) {
        input.setAttribute("webkitdirectory", "");
        input.setAttribute("directory", "");
      }
      input.onchange = () => {
        if (input.files?.length) enqueueFiles(input.files);
      };
      input.click();
    },
    [enqueueFiles, enqueuePaths]
  );



  const handleManualUpload = useCallback(() => pickFiles(), [pickFiles]);



  const handleFolderUpload = useCallback(

    () => pickFiles({ directory: true }),

    [pickFiles]

  );



  const cancelAll = useCallback(() => {

    setUploadQueue((q) => {

      const uploading = q.find((i) => i.status === "uploading");

      if (uploading) cancelledRef.current.add(uploading.id);

      for (const id of retryTimersRef.current.keys()) {

        const t = retryTimersRef.current.get(id);

        if (t) clearTimeout(t);

      }

      retryTimersRef.current.clear();

      return q

        .filter((i) => i.status !== "pending" && i.status !== "deferred")

        .map((i) =>

          i.status === "uploading" ? { ...i, status: "cancelled" as const } : i

        );

    });

  }, []);



  const clearFinished = useCallback(() => {

    setUploadQueue((q) => q.filter((i) => i.status !== "success"));

  }, []);



  const clearSizeWarning = useCallback(() => setSizeWarning(null), []);



  const clearRestoredNotice = useCallback(() => setRestoredNotice(null), []);

  const clearQueueNotice = useCallback(() => setQueueNotice(null), []);

  const deferredCount = uploadQueue.filter((i) => i.status === "deferred").length;

  useEffect(() => {
    publishTransferMeta({
      uploadPaused,
      isOnline,
      deferredUploadCount: deferredCount,
    });
  }, [uploadPaused, isOnline, deferredCount]);

  useEffect(() => {
    registerTransferActions({
      cancelAllUploads: cancelAll,
      clearFinishedUploads: clearFinished,
    });
    return () =>
      unregisterTransferActions(["cancelAllUploads", "clearFinishedUploads"]);
  }, [cancelAll, clearFinished]);

  useEffect(() => {
    registerShareEnqueue((picked) => {
      enqueuePaths(picked);
      if (!isOnline) {
        setQueueNotice(offlineQueueNotice(picked.length));
      } else {
        setQueueNotice(
          `Added ${picked.length} file${picked.length === 1 ? "" : "s"} from share`
        );
      }
    });
    return () => registerShareEnqueue(null);
  }, [enqueuePaths, isOnline]);

  return {
    uploadQueue,
    uploadPaused,
    isOnline,
    deferredCount,
    restoredNotice,
    clearRestoredNotice,
    queueNotice,
    clearQueueNotice,
    sizeWarning,
    clearSizeWarning,
    handleManualUpload,
    handleFolderUpload,
    enqueueFiles,
    enqueuePaths,
    cancelAll,
    clearFinished,
    maxUploadBytes: MAX_UPLOAD_BYTES,
  };
}

