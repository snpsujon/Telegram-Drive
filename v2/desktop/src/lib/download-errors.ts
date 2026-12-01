import { ApiRequestError } from "@tgdrive/client/api";

export function formatTransferError(e: unknown): string {
  if (e instanceof ApiRequestError) {
    if (e.code === "BANDWIDTH_LIMIT") {
      return (
        e.message ||
        "Monthly bandwidth limit reached. Upgrade your plan or wait until the next billing period."
      );
    }
    return e.message;
  }
  if (typeof e === "string") {
    if (/bandwidth/i.test(e)) return e;
    return e;
  }
  if (e instanceof Error) return e.message;
  return String(e);
}

/** @deprecated Use formatTransferError */
export const formatDownloadError = formatTransferError;
