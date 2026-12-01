import { ExternalLink } from "lucide-react";
import { openInBrowser } from "../../lib/open-external";
import { billingSettingsUrl, privacyPolicyUrl } from "../../lib/web-url";
import { isMobileUi } from "../../lib/platform";
import { SettingsSection } from "./SettingsSection";

export function ExternalLinksSettings() {
  const mobile = isMobileUi();

  function linkButton(label: string, url: string) {
    return (
      <button
        type="button"
        onClick={() => void openInBrowser(url)}
        className={`touch-target flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-4 py-3 text-left text-sm hover:bg-[var(--background)] ${
          mobile ? "min-h-12" : ""
        }`}
      >
        <span>{label}</span>
        <ExternalLink className="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden />
      </button>
    );
  }

  return (
    <SettingsSection
      title="Web account"
      description={
        mobile
          ? "Subscription and billing are managed in your browser."
          : "Open the web app for subscription and billing."
      }
    >
      <div className="space-y-2">
        {linkButton("Manage plan & billing", billingSettingsUrl())}
        {linkButton("Privacy policy", privacyPolicyUrl())}
      </div>
    </SettingsSection>
  );
}
