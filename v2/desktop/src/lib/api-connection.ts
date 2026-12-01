import { getApiUrl } from "@tgdrive/client/api-url";
import { isAndroid } from "./platform";

export type ApiHealthResult = {
  ok: boolean;
  message: string;
};

/** Probe GET /health on the configured API (or override URL). */
export async function probeApiHealth(baseUrl?: string): Promise<ApiHealthResult> {
  const root = (baseUrl ?? getApiUrl()).trim().replace(/\/$/, "");
  if (!root) {
    return { ok: false, message: "No API URL configured" };
  }

  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(`${root}/health`, {
      signal: ctrl.signal,
      cache: "no-store",
      credentials: "omit",
    });
    window.clearTimeout(timer);
    if (res.ok) {
      return { ok: true, message: `Connected (${root})` };
    }
    return { ok: false, message: `API returned HTTP ${res.status}` };
  } catch (err) {
    const detail =
      err instanceof Error
        ? err.name === "AbortError"
          ? "Timed out"
          : err.message
        : "Network error";
    return { ok: false, message: detail };
  }
}

/** Placeholder for the API URL field in Settings. */
export function getApiUrlPlaceholder(): string {
  if (isAndroid()) {
    return "http://10.0.2.2:8080";
  }
  return "http://localhost:8080";
}

/** Short hints shown under API settings (Android dev). */
export function getApiUrlHints(): string[] {
  if (isAndroid()) {
    return [
      "Android emulator: use http://10.0.2.2:8080 to reach your PC's localhost:8080.",
      "Physical device: use http://<your-PC-LAN-IP>:8080 on the same Wi‑Fi (find IP with ipconfig / ifconfig).",
      "Production: https://api.yourdomain.com (HTTPS only in release builds).",
      "After changing the URL, tap Save — the connection test below should show Connected.",
    ];
  }
  return [
    "Default local API: http://localhost:8080",
    "Override is stored in Tauri settings.json and applies on next request.",
  ];
}
