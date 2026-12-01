import { invoke } from "@tauri-apps/api/core";
import { uploadDriveFilesUrl } from "@tgdrive/client/api";
import { getAccessToken } from "@tgdrive/client/auth";
import { getClientHeader } from "@tgdrive/client/platform";
import { newTransferId } from "@tgdrive/client/transfer";
import { formatTransferError } from "./download-errors";
import type { SyncFolderConfig } from "./sync-folder-store";
import { isOverUploadLimit } from "./upload-limits";
import { isUploadPaused } from "./upload-pause";

export type SyncUploadJob = {
  id: string;
  name: string;
  path: string;
  storedName: string;
  size: number;
};

export type SyncUploadResult = {
  ok: boolean;
  error?: string;
};

export async function uploadSyncFile(
  config: SyncFolderConfig,
  job: SyncUploadJob
): Promise<SyncUploadResult> {
  if (!config.accountId) {
    return { ok: false, error: "No Telegram account configured for sync" };
  }
  if (isUploadPaused()) {
    return { ok: false, error: "Uploads paused" };
  }
  if (isOverUploadLimit(job.size)) {
    return { ok: false, error: "File exceeds 500 MB limit" };
  }

  const transferId = newTransferId();
  const token = getAccessToken();

  try {
    await invoke("upload_file_to_api", {
      url: uploadDriveFilesUrl(config.accountId),
      filePath: job.path,
      filename: job.storedName,
      authHeader: token ? `Bearer ${token}` : "",
      clientHeader: getClientHeader(),
      transferId,
      folderId: config.folderId,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: formatTransferError(e) };
  }
}
