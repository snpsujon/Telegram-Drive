import { issueStreamToken } from "@tgdrive/client/media";
import { openInBrowser } from "./open-external";

/** Open a drive file stream URL in the system browser / external viewer (Android fallback). */
export async function openMediaInExternalApp(
  accountId: string,
  messageId: number,
  folderId: number | null
): Promise<void> {
  const { stream_url } = await issueStreamToken(accountId, messageId, folderId);
  await openInBrowser(stream_url);
}
