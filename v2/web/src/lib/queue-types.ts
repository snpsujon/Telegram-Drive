export type UploadQueueItem = {
  id: string;
  name: string;
  file: File;
  folderId: number | null;
  status: "pending" | "uploading" | "success" | "error" | "cancelled";
  error?: string;
  progress?: number;
};

export type DownloadQueueItem = {
  id: string;
  messageId: number;
  filename: string;
  folderId: number | null;
  status: "pending" | "downloading" | "success" | "error" | "cancelled";
  error?: string;
  progress?: number;
};
