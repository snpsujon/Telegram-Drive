import { getApiUrl } from "@tgdrive/client/api-url";
import { SettingsSection } from "./SettingsSection";

/** Shown on Android release builds when API URL override is disabled. */
export function ApiUrlReadOnly() {
  return (
    <SettingsSection
      title="API server"
      description={`Connected to ${getApiUrl()}`}
    >
      <p className="text-xs text-[var(--muted)]">
        This URL was set when the app was built. For a self-hosted API, use a dev build with{" "}
        <code className="rounded bg-black/20 px-1">VITE_ALLOW_API_URL_OVERRIDE=true</code> or
        rebuild with your <code className="rounded bg-black/20 px-1">VITE_API_URL</code>.
      </p>
    </SettingsSection>
  );
}
