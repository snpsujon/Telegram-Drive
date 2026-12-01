import { useCallback, useEffect, useState } from "react";
import { probeApiHealth } from "../lib/api-connection";
import { isAndroid } from "../lib/platform";

const DEFAULT_POLL_MS = 30_000;
const OFFLINE_POLL_MS = 8_000;

/**
 * Browser online state plus a lightweight API /health probe.
 * Used to defer uploads until the API is reachable again (desktop + Android).
 */
export function useNetworkStatus(pollMs = DEFAULT_POLL_MS): boolean {
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine
  );

  const probe = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOnline(false);
      return;
    }
    const result = await probeApiHealth();
    setIsOnline(result.ok);
  }, []);

  useEffect(() => {
    const onOnline = () => void probe();
    const onOffline = () => setIsOnline(false);
    const onVisible = () => {
      if (document.visibilityState === "visible") void probe();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    void probe();

    const intervalMs = isOnline ? pollMs : isAndroid() ? OFFLINE_POLL_MS : pollMs;
    const interval = window.setInterval(() => void probe(), intervalMs);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [probe, pollMs, isOnline]);

  return isOnline;
}
