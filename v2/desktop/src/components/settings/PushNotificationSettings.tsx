import { useEffect, useState } from "react";
import {
  fetchPushStatus,
  registerPushDevice,
  unregisterPushDevice,
} from "@tgdrive/client/api";
import {
  deletePushToken,
  getPushToken,
  requestPushPermission,
} from "../../lib/push-notifications";
import { loadPushPreference, savePushPreference } from "../../lib/settings-store";
import { SettingsSection } from "./SettingsSection";

export function PushNotificationSettings() {
  const [enabled, setEnabled] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [preference, status] = await Promise.all([
          loadPushPreference(),
          fetchPushStatus(),
        ]);
        if (cancelled) return;
        setEnabled(preference.enabled);
        setConfigured(status.configured);
        if (preference.enabled && status.configured) {
          const token = await getPushToken();
          await registerPushDevice(token);
          await savePushPreference(true, token);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load notification settings");
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(next: boolean) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      if (next) {
        if (!configured) {
          throw new Error("Push notifications are not configured on this server.");
        }
        const permission = await requestPushPermission();
        if (!permission.authorized) {
          setMessage("Allow notifications in the Android prompt, then tap Enable again.");
          return;
        }
        const token = await getPushToken();
        await registerPushDevice(token);
        await savePushPreference(true, token);
        setEnabled(true);
        setMessage("Transfer-complete notifications enabled.");
        return;
      }

      const preference = await loadPushPreference();
      if (preference.token) {
        await unregisterPushDevice(preference.token);
      }
      await deletePushToken().catch(() => {});
      await savePushPreference(false);
      setEnabled(false);
      setMessage("Transfer-complete notifications disabled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change notification settings");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection
      title="Notifications"
      description="Get an Android notification when an upload or download completes."
    >
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy || (configured === false && !enabled)}
          onChange={(event) => void toggle(event.target.checked)}
          className="h-4 w-4 rounded border-[var(--border)]"
        />
        <span>Transfer-complete notifications</span>
      </label>
      {configured === false && (
        <p className="mt-2 text-sm text-[var(--muted)]">
          Not available on this server. Firebase Cloud Messaging has not been configured.
        </p>
      )}
      {message && <p className="mt-2 text-sm text-emerald-400">{message}</p>}
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </SettingsSection>
  );
}
