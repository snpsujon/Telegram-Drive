"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { downloadDriveFile } from "@/lib/api";
import type { DownloadQueueItem } from "@/lib/queue-types";
import type { DriveFile } from "@/lib/types";
import { newTransferId, subscribeTransferEvents } from "@/lib/transfer";

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function useFileDownload(accountId: string) {
  const [downloadQueue, setDownloadQueue] = useState<DownloadQueueItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const cancelledRef = useRef<Set<string>>(new Set());

  const processItem = useCallback(
    async (item: DownloadQueueItem) => {
      setProcessing(true);
      setDownloadQueue((q) =>
        q.map((i) =>
          i.id === item.id ? { ...i, status: "downloading", progress: 0 } : i
        )
      );

      const transferId = newTransferId();
      const abort = new AbortController();

      const progressPromise = subscribeTransferEvents(
        accountId,
        transferId,
        (ev) => {
          if (cancelledRef.current.has(item.id)) return;
          setDownloadQueue((q) =>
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
        const blob = await downloadDriveFile(
          accountId,
          item.messageId,
          item.folderId,
          transferId
        );
        await progressPromise;
        if (cancelledRef.current.has(item.id)) {
          cancelledRef.current.delete(item.id);
        } else {
          triggerBrowserDownload(blob, item.filename);
          setDownloadQueue((q) =>
            q.map((i) =>
              i.id === item.id ? { ...i, status: "success", progress: 100 } : i
            )
          );
        }
      } catch (e) {
        if (!cancelledRef.current.has(item.id)) {
          setDownloadQueue((q) =>
            q.map((i) =>
              i.id === item.id
                ? { ...i, status: "error", error: String(e) }
                : i
            )
          );
        } else {
          cancelledRef.current.delete(item.id);
        }
      } finally {
        abort.abort();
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

  const queueBulkDownload = useCallback(
    (files: DriveFile[], folderId: number | null) => {
      for (const file of files) {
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

  return {
    downloadQueue,
    queueDownload,
    queueBulkDownload,
    cancelAll,
    clearFinished,
  };
}
