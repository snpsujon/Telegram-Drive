"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadDriveFile } from "@/lib/api";
import type { UploadQueueItem } from "@/lib/queue-types";
import { uploadDisplayName, uploadStoredFilename } from "@/lib/upload-path";
import { newTransferId, subscribeTransferEvents } from "@/lib/transfer";

function fileWithStoredName(file: File): File {
  const stored = uploadStoredFilename(file);
  if (stored === file.name) return file;
  const tagged = file as File & { __tdStoredName?: string };
  tagged.__tdStoredName = stored;
  return tagged;
}

export function useFileUpload(accountId: string, activeFolderId: number | null) {
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const cancelledRef = useRef<Set<string>>(new Set());

  const processItem = useCallback(
    async (item: UploadQueueItem) => {
      setProcessing(true);
      setUploadQueue((q) =>
        q.map((i) =>
          i.id === item.id ? { ...i, status: "uploading", progress: 0 } : i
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
        await uploadDriveFile(
          accountId,
          item.folderId,
          fileWithStoredName(item.file),
          transferId
        );
        await progressPromise;
        if (cancelledRef.current.has(item.id)) {
          cancelledRef.current.delete(item.id);
        } else {
          setUploadQueue((q) =>
            q.map((i) =>
              i.id === item.id ? { ...i, status: "success", progress: 100 } : i
            )
          );
        }
      } catch (e) {
        if (!cancelledRef.current.has(item.id)) {
          setUploadQueue((q) =>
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
    const next = uploadQueue.find((i) => i.status === "pending");
    if (next) processItem(next);
  }, [uploadQueue, processing, processItem]);

  const enqueueFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.size >= 0 && !f.name.startsWith("."));
      const items: UploadQueueItem[] = list.map((file) => ({
        id: newTransferId(),
        name: uploadDisplayName(file),
        file,
        folderId: activeFolderId,
        status: "pending",
      }));
      setUploadQueue((prev) => [...prev, ...items]);
    },
    [activeFolderId]
  );

  const pickFiles = useCallback(
    (opts?: { directory?: boolean }) => {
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
    [enqueueFiles]
  );

  const handleManualUpload = useCallback(() => pickFiles(), [pickFiles]);

  const handleFolderUpload = useCallback(() => pickFiles({ directory: true }), [pickFiles]);

  const cancelAll = useCallback(() => {
    setUploadQueue((q) => {
      const uploading = q.find((i) => i.status === "uploading");
      if (uploading) cancelledRef.current.add(uploading.id);
      return q
        .filter((i) => i.status !== "pending")
        .map((i) =>
          i.status === "uploading" ? { ...i, status: "cancelled" as const } : i
        );
    });
  }, []);

  const clearFinished = useCallback(() => {
    setUploadQueue((q) => q.filter((i) => i.status !== "success"));
  }, []);

  return {
    uploadQueue,
    handleManualUpload,
    handleFolderUpload,
    enqueueFiles,
    cancelAll,
    clearFinished,
  };
}
