import { getServerApiUrl } from "@/lib/api-url";

/** Injects public API URL for client bundles (avoids localhost baked at Docker build). */
export function RuntimeConfigScript() {
  const apiUrl = getServerApiUrl();
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `window.__TGDRIVE_API_URL=${JSON.stringify(apiUrl)};`,
      }}
    />
  );
}
