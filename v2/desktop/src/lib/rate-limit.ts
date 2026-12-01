import { ApiRequestError } from "@tgdrive/client/api";

/** Seconds to wait from a formatted rate-limit message or ApiRequestError. */
export function rateLimitWaitSeconds(error: unknown): number | undefined {
  if (error instanceof ApiRequestError && error.retryAfterSec) {
    return error.retryAfterSec;
  }
  const msg = error instanceof Error ? error.message : String(error);
  const m = msg.match(/wait (\d+) second/i);
  if (m) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const f = msg.match(/FLOOD_WAIT_(\d+)/i);
  if (f) {
    const n = parseInt(f[1], 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}

export function isRateLimitMessage(message: string): boolean {
  return /rate limit|FLOOD_WAIT/i.test(message);
}
