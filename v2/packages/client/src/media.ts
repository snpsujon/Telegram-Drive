import { apiFetch } from "./api";
import { enqueueThumbnail } from "./thumbnail-queue";

export type StreamTokenResponse = {
  token: string;
  stream_url: string;
  expires_at: string;
};

export async function issueStreamToken(
  accountId: string,
  messageId: number,
  folderId: number | null
): Promise<StreamTokenResponse> {
  const q = folderId !== null ? `?folder_id=${folderId}` : "";
  const res = await apiFetch(
    `/tg-accounts/${accountId}/files/${messageId}/stream-token${q}`,
    { method: "POST" }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? "Failed to get stream token");
  }
  return res.json() as Promise<StreamTokenResponse>;
}

export async function fetchThumbnailObjectUrl(
  accountId: string,
  messageId: number,
  folderId: number | null
): Promise<string | null> {
  return enqueueThumbnail(async () => {
    const q = folderId !== null ? `?folder_id=${folderId}` : "";
    const res = await apiFetch(
      `/tg-accounts/${accountId}/files/${messageId}/thumbnail${q}`
    );
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size) return null;
    return URL.createObjectURL(blob);
  });
}

export async function fetchPreviewObjectUrl(
  accountId: string,
  messageId: number,
  folderId: number | null
): Promise<string | null> {
  const q = folderId !== null ? `?folder_id=${folderId}` : "";
  const res = await apiFetch(
    `/tg-accounts/${accountId}/files/${messageId}/preview${q}`
  );
  if (!res.ok) return null;
  const blob = await res.blob();
  if (!blob.size) return null;
  return URL.createObjectURL(blob);
}

const MAX_VIEW_BYTES = 8 * 1024 * 1024;

/** Download full file via stream token (documents, text, docx). */
export async function fetchStreamBlob(
  accountId: string,
  messageId: number,
  folderId: number | null
): Promise<Blob> {
  const { stream_url } = await issueStreamToken(accountId, messageId, folderId);
  const res = await fetch(stream_url);
  if (!res.ok) {
    throw new Error("Failed to load file");
  }
  const blob = await res.blob();
  if (blob.size > MAX_VIEW_BYTES) {
    throw new Error(
      `File is too large to preview (${Math.round(blob.size / 1024 / 1024)} MB max 8 MB)`
    );
  }
  return blob;
}
