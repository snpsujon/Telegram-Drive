import { useEffect, useState, useSyncExternalStore } from "react";
import type { DownloadQueueItem, UploadQueueItem } from "./queue-types";
import { countActiveTransfers } from "../components/transfer/transfer-display";

type Snapshot = {
  downloads: DownloadQueueItem[];
  uploads: UploadQueueItem[];
};

export type TransferActions = {
  cancelAllDownloads?: () => void;
  clearFinishedDownloads?: () => void;
  cancelAllUploads?: () => void;
  clearFinishedUploads?: () => void;
};

export type TransferMeta = {
  uploadPaused?: boolean;
  isOnline?: boolean;
  deferredUploadCount?: number;
};

let snapshot: Snapshot = { downloads: [], uploads: [] };
let actions: TransferActions = {};
let meta: TransferMeta = {};
let activeFolderId: number | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishDownloadQueue(downloads: DownloadQueueItem[]) {
  snapshot = { ...snapshot, downloads };
  notify();
}

export function publishUploadQueue(uploads: UploadQueueItem[]) {
  snapshot = { ...snapshot, uploads };
  notify();
}

export function publishTransferMeta(next: TransferMeta) {
  meta = { ...meta, ...next };
  notify();
}

export function registerTransferActions(next: TransferActions) {
  actions = { ...actions, ...next };
}

export function unregisterTransferActions(keys: (keyof TransferActions)[]) {
  for (const key of keys) {
    delete actions[key];
  }
}

export function subscribeTransferQueues(listener: () => void): () => void {
  return subscribe(listener);
}

export function getTransferQueues(): Snapshot {
  return snapshot;
}

export function getTransferActions(): TransferActions {
  return actions;
}

export function getTransferMeta(): TransferMeta {
  return meta;
}

export function publishActiveFolderId(folderId: number | null) {
  activeFolderId = folderId;
  notify();
}

export function getActiveFolderId(): number | null {
  return activeFolderId;
}

export function useActiveFolderId(): number | null {
  return useSyncExternalStore(subscribe, getActiveFolderId, getActiveFolderId);
}

export function getActiveTransferCount(): number {
  return countActiveTransfers(snapshot.downloads, snapshot.uploads);
}

function getSnapshot() {
  return snapshot;
}

export function useTransferQueues() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useActiveTransferCount(): number {
  const { downloads, uploads } = useTransferQueues();
  return countActiveTransfers(downloads, uploads);
}

export function useTransferActions(): TransferActions {
  return useSyncExternalStore(subscribe, getTransferActions, getTransferActions);
}

export function useTransferMeta(): TransferMeta {
  return useSyncExternalStore(subscribe, getTransferMeta, getTransferMeta);
}

/** @deprecated Use useTransferQueues().downloads */
export function usePublishedDownloadQueue(): DownloadQueueItem[] {
  const [downloads, setDownloads] = useState(() => getTransferQueues().downloads);
  useEffect(
    () =>
      subscribeTransferQueues(() => {
        setDownloads(getTransferQueues().downloads);
      }),
    []
  );
  return downloads;
}

/** @deprecated Use useTransferQueues().uploads */
export function usePublishedUploadQueue(): UploadQueueItem[] {
  const [uploads, setUploads] = useState(() => getTransferQueues().uploads);
  useEffect(
    () =>
      subscribeTransferQueues(() => {
        setUploads(getTransferQueues().uploads);
      }),
    []
  );
  return uploads;
}
