/** Default when no env / runtime config is set (local dev). */
const DEFAULT_API_URL = "http://localhost:8080";

declare global {
  interface Window {
    __TGDRIVE_API_URL?: string;
  }
}

function normalize(url: string | undefined): string {
  if (!url?.trim()) return "";
  return url.trim().replace(/\/$/, "");
}

function readViteEnv(): string {
  if (typeof import.meta === "undefined") return "";
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> })
    .env;
  return normalize(env?.VITE_API_URL);
}

function readProcessEnv(): string {
  if (typeof process !== "undefined" && process.env) {
    return (
      normalize(process.env.API_PUBLIC_URL) ||
      normalize(process.env.NEXT_PUBLIC_API_URL) ||
      normalize(process.env.VITE_API_URL) ||
      ""
    );
  }
  return "";
}

/** Server components / SSR — reads process.env at request time (Docker-friendly). */
export function getServerApiUrl(): string {
  return readProcessEnv() || DEFAULT_API_URL;
}

/**
 * Browser + client components.
 * Prefers window.__TGDRIVE_API_URL injected at runtime, then Vite/Next env vars.
 */
export function getApiUrl(): string {
  if (typeof window !== "undefined" && window.__TGDRIVE_API_URL) {
    return normalize(window.__TGDRIVE_API_URL) || DEFAULT_API_URL;
  }
  return readViteEnv() || readProcessEnv() || DEFAULT_API_URL;
}
