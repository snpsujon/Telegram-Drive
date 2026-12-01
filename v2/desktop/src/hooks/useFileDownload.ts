import { useCallback, useEffect, useRef, useState } from "react";

import { invoke } from "@tauri-apps/api/core";

import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import {

  ApiRequestError,

  downloadDriveFile,

  downloadDriveFileUrl,

} from "@tgdrive/client/api";

import { getAccessToken } from "@tgdrive/client/auth";

import { getClientHeader } from "@tgdrive/client/platform";

import { newTransferId, subscribeTransferEvents } from "@tgdrive/client/transfer";

import type { DriveFile } from "@tgdrive/client/types";

import { formatDownloadError } from "../lib/download-errors";

import type { DownloadQueueItem } from "../lib/queue-types";

import { isAndroid } from "../lib/platform";

import {
  publishDownloadQueue,
  registerTransferActions,
  unregisterTransferActions,
} from "../lib/transfer-queue-bridge";

import { isTauri } from "../lib/tauri-env";



type RustDownloadProgress = {

  transfer_id: string;

  percent: number;

};



function triggerBrowserDownload(blob: Blob, filename: string) {

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;

  a.download = filename;

  a.click();

  URL.revokeObjectURL(url);

}



async function resolveDestPath(filename: string): Promise<string | null> {

  if (isAndroid()) {

    return invoke<string>("cmd_resolve_download_path", { filename });

  }

  return invoke<string | null>("cmd_pick_save_path", { filename });

}



export function useFileDownload(accountId: string) {

  const [downloadQueue, setDownloadQueue] = useState<DownloadQueueItem[]>([]);

  const [processing, setProcessing] = useState(false);

  const cancelledRef = useRef<Set<string>>(new Set());

  const rustProgressRef = useRef<Map<string, number>>(new Map());



  useEffect(() => {
    publishDownloadQueue(downloadQueue);
  }, [downloadQueue]);



  const processItem = useCallback(

    async (item: DownloadQueueItem) => {

      setProcessing(true);

      setDownloadQueue((q) =>

        q.map((i) =>

          i.id === item.id ? { ...i, status: "downloading", progress: 0 } : i

        )

      );



      let destPath: string | null = null;

      if (isTauri()) {

        try {

          destPath = await resolveDestPath(item.filename);

        } catch (e) {

          const msg = e instanceof Error ? e.message : "Could not choose save location";

          setDownloadQueue((q) =>

            q.map((i) => (i.id === item.id ? { ...i, status: "error", error: msg } : i))

          );

          setProcessing(false);

          return;

        }

        if (!destPath) {

          setDownloadQueue((q) => q.filter((i) => i.id !== item.id));

          setProcessing(false);

          return;

        }

      }



      const transferId = newTransferId();

      const abort = new AbortController();

      let unlistenRust: UnlistenFn | null = null;



      if (isTauri()) {

        unlistenRust = await listen<RustDownloadProgress>("download-progress", (ev) => {

          if (ev.payload.transfer_id !== transferId) return;

          rustProgressRef.current.set(item.id, ev.payload.percent);

          if (cancelledRef.current.has(item.id)) return;

          setDownloadQueue((q) =>

            q.map((i) => {

              if (i.id !== item.id) return i;

              const sse = i.progress ?? 0;

              return {

                ...i,

                progress: Math.max(sse, ev.payload.percent),

              };

            })

          );

        });

      }



      const progressPromise = subscribeTransferEvents(

        accountId,

        transferId,

        (ev) => {

          if (cancelledRef.current.has(item.id)) return;

          const rust = rustProgressRef.current.get(item.id) ?? 0;

          const percent = Math.max(ev.percent, rust);

          setDownloadQueue((q) =>

            q.map((i) =>

              i.id === item.id

                ? {

                    ...i,

                    progress: percent,

                    status:

                      ev.status === "error"

                        ? "error"

                        : ev.status === "done"

                          ? "success"

                          : "downloading",

                    error: ev.error,

                  }

                : i

            )

          );

        },

        abort.signal

      ).catch(() => {});



      try {

        if (isTauri() && destPath) {

          const token = getAccessToken();

          const url = downloadDriveFileUrl(

            accountId,

            item.messageId,

            item.folderId,

            transferId

          );

          await invoke("download_to_path", {

            url,

            destPath,

            authHeader: token ? `Bearer ${token}` : "",

            clientHeader: getClientHeader(),

            transferId,

          });

        } else {

          const blob = await downloadDriveFile(

            accountId,

            item.messageId,

            item.folderId,

            transferId

          );

          triggerBrowserDownload(blob, item.filename);

        }



        await progressPromise;



        if (cancelledRef.current.has(item.id)) {

          cancelledRef.current.delete(item.id);

          rustProgressRef.current.delete(item.id);

        } else {

          setDownloadQueue((q) =>

            q.map((i) =>

              i.id === item.id

                ? { ...i, status: "success", progress: 100, destPath: destPath ?? undefined }

                : i

            )

          );

        }

      } catch (e) {

        if (!cancelledRef.current.has(item.id)) {

          const msg = formatDownloadError(e);

          setDownloadQueue((q) =>

            q.map((i) =>

              i.id === item.id ? { ...i, status: "error", error: msg } : i

            )

          );

        } else {

          cancelledRef.current.delete(item.id);

        }

        if (e instanceof ApiRequestError && e.code === "BANDWIDTH_LIMIT") {

          /* surfaced via formatDownloadError */

        }

      } finally {

        abort.abort();

        unlistenRust?.();

        rustProgressRef.current.delete(item.id);

        setProcessing(false);

      }

    },

    [accountId]

  );



  useEffect(() => {

    if (processing) return;

    const next = downloadQueue.find((i) => i.status === "pending");

    if (next) processItem(next);

  }, [downloadQueue, processing, processItem]);



  const queueDownload = useCallback(

    (messageId: number, filename: string, folderId: number | null) => {

      setDownloadQueue((prev) => [

        ...prev,

        {

          id: newTransferId(),

          messageId,

          filename,

          folderId,

          status: "pending",

        },

      ]);

    },

    []

  );



  const queueFileDownload = useCallback(

    (file: DriveFile, folderId: number | null) => {

      queueDownload(file.id, file.name, folderId);

    },

    [queueDownload]

  );



  const queueBulkDownload = useCallback(

    (fileList: DriveFile[], folderId: number | null) => {

      for (const file of fileList) {

        queueDownload(file.id, file.name, folderId);

      }

    },

    [queueDownload]

  );



  const cancelAll = useCallback(() => {

    setDownloadQueue((q) => {

      const downloading = q.find((i) => i.status === "downloading");

      if (downloading) cancelledRef.current.add(downloading.id);

      return q

        .filter((i) => i.status !== "pending")

        .map((i) =>

          i.status === "downloading" ? { ...i, status: "cancelled" as const } : i

        );

    });

  }, []);



  const clearFinished = useCallback(() => {

    setDownloadQueue((q) => q.filter((i) => i.status !== "success"));

  }, []);

  useEffect(() => {
    registerTransferActions({
      cancelAllDownloads: cancelAll,
      clearFinishedDownloads: clearFinished,
    });
    return () =>
      unregisterTransferActions(["cancelAllDownloads", "clearFinishedDownloads"]);
  }, [cancelAll, clearFinished]);

  return {

    downloadQueue,

    queueDownload,

    queueFileDownload,

    queueBulkDownload,

    cancelAll,

    clearFinished,

  };

}

