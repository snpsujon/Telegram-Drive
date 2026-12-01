import { ApiRequestError } from "@tgdrive/client/api";

/** Whether a failed upload should stay queued and retry when online (or after delay). */
export function isRetryableUploadError(e: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return true;
  }

  if (e instanceof ApiRequestError) {
    if (e.code === "BANDWIDTH_LIMIT") return false;
    if (e.retryAfterSec != null && e.retryAfterSec > 0) return true;
    const msg = e.message.toLowerCase();
    if (/bandwidth/.test(msg) && /limit/.test(msg)) return false;
    if (/exceeds|too large|413|payload too large/.test(msg)) return false;
    if (/unauthorized|forbidden|invalid.*token|401|403/.test(msg)) return false;
    if (/flood_wait|rate limit|too many requests/.test(msg)) return true;
    return false;
  }

  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
  if (/could not read file|could not open file|no such file|enoent/.test(msg)) {
    return false;
  }
  if (/bandwidth|413|exceeds.*500|file exceeds/.test(msg)) return false;
  if (
    /failed to fetch|network|connection|timed out|timeout|econnrefused|dns|offline|unreachable|could not connect/.test(
      msg
    )
  ) {
    return true;
  }
  if (/upload failed \(http (5\d\d|429)\)/.test(msg)) return true;
  if (/upload failed \(http/.test(msg)) return false;

  return false;
}

export function retryDelayMs(e: unknown): number | null {
  if (e instanceof ApiRequestError && e.retryAfterSec != null && e.retryAfterSec > 0) {
    return (e.retryAfterSec + 1) * 1000;
  }
  return null;
}
