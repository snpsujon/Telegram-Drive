export type UploadQueueItem = {
  id: string;
  name: string;
  storedName: string;
  size: number;
  file?: File;
  filePath?: string;
  folderId: number | null;
  status: "pending" | "deferred" | "uploading" | "success" | "error" | "cancelled";
  error?: string;
  progress?: number;
  /** Shown when status is deferred (offline / waiting to retry). */
  deferReason?: string;
};

export type DownloadQueueItem = {
  id: string;
  messageId: number;
  filename: string;
  folderId: number | null;
  status: "pending" | "downloading" | "success" | "error" | "cancelled";
  progress?: number;
  error?: string;
  destPath?: string;
};
