import { useCallback, useEffect, useState } from "react";
import { check } from "@tauri-apps/plugin-updater";
import { useOutletContext } from "react-router-dom";
import {
  listFolders,
  listTelegramAccounts,
  type DriveFolder,
  type TelegramAccount,
} from "@tgdrive/client/api";
import { reloadSyncFolderService } from "../components/SyncFolderRunner";
import { allowApiUrlOverride } from "../lib/app-config";
import { ApiConnectionSettings } from "../components/settings/ApiConnectionSettings";
import { ApiUrlReadOnly } from "../components/settings/ApiUrlReadOnly";
import { ExternalLinksSettings } from "../components/settings/ExternalLinksSettings";
import { PushNotificationSettings } from "../components/settings/PushNotificationSettings";
import { SettingsSection } from "../components/settings/SettingsSection";
import { UsageSettings } from "../components/settings/UsageSettings";
import { getSelectedAccountId } from "../lib/account-selection";
import { APP_VERSION } from "../lib/app-version";
import {
  loadSyncFolderConfig,
  pickSyncFolderPath,
  saveSyncFolderConfig,
  scanSyncFolder,
  type SyncFolderConfig,
} from "../lib/sync-folder-store";
import { uploadSyncFile } from "../lib/sync-folder-upload";
import { isAndroid, isDesktopNative, isMobileUi, isTauri } from "../lib/platform";
import {
  isUploadPaused,
  setUploadPaused,
  subscribeUploadPause,
} from "../lib/upload-pause";
import type { AuthOutletContext } from "../layouts/AuthenticatedLayout";

export default function SettingsPage() {
  const { user, onLogout } = useOutletContext<AuthOutletContext>();
  const mobile = isMobileUi();
  const [uploadPaused, setUploadPausedState] = useState(isUploadPaused);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [syncConfig, setSyncConfig] = useState<SyncFolderConfig>({
    enabled: false,
    localPath: "",
    accountId: "",
    folderId: null,
  });
  const [syncAccounts, setSyncAccounts] = useState<TelegramAccount[]>([]);
  const [syncFolders, setSyncFolders] = useState<DriveFolder[]>([]);
  const [syncSaving, setSyncSaving] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncScanning, setSyncScanning] = useState(false);

  useEffect(() => subscribeUploadPause(() => setUploadPausedState(isUploadPaused())), []);

  useEffect(() => {
    if (!isDesktopNative()) return;
    loadSyncFolderConfig().then((cfg) => {
      const accountId = cfg.accountId || getSelectedAccountId() || "";
      setSyncConfig({ ...cfg, accountId });
    });
    listTelegramAccounts()
      .then((meta) => setSyncAccounts(meta.accounts.filter((a) => a.status === "linked")))
      .catch(() => setSyncAccounts([]));
  }, []);

  useEffect(() => {
    if (!syncConfig.accountId) {
      setSyncFolders([]);
      return;
    }
    listFolders(syncConfig.accountId)
      .then(setSyncFolders)
      .catch(() => setSyncFolders([]));
  }, [syncConfig.accountId]);

  const handleCheckUpdates = useCallback(async () => {
    if (!isDesktopNative()) return;
    setUpdateChecking(true);
    setUpdateMessage(null);
    setUpdateError(null);
    try {
      const info = await check();
      if (info) {
        setUpdateMessage(
          `Version ${info.version} is available. Use the banner at the top of the app to install.`
        );
      } else {
        setUpdateMessage("You're on the latest version.");
      }
    } catch (err: unknown) {
      setUpdateError(
        err instanceof Error ? err.message : "Failed to check for updates"
      );
    } finally {
      setUpdateChecking(false);
    }
  }, []);

  async function toggleUploadPause() {
    await setUploadPaused(!uploadPaused);
  }

  async function pickSyncFolder() {
    const path = await pickSyncFolderPath();
    if (path) setSyncConfig((c) => ({ ...c, localPath: path }));
  }

  async function saveSyncSettings() {
    setSyncSaving(true);
    setSyncMessage(null);
    setSyncError(null);
    try {
      if (syncConfig.enabled) {
        if (!syncConfig.localPath.trim()) {
          throw new Error("Choose a folder on your PC first");
        }
        if (!syncConfig.accountId) {
          throw new Error("Select a Telegram account for uploads");
        }
      }
      await saveSyncFolderConfig(syncConfig);
      await reloadSyncFolderService();
      setSyncMessage(
        syncConfig.enabled
          ? "PC folder sync enabled. New and changed files will upload automatically."
          : "PC folder sync disabled."
      );
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : "Could not save sync settings");
    } finally {
      setSyncSaving(false);
    }
  }

  async function uploadExistingSyncFiles() {
    if (!syncConfig.localPath || !syncConfig.accountId) {
      setSyncError("Set folder path and Telegram account first");
      return;
    }
    setSyncScanning(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const entries = await scanSyncFolder(syncConfig.localPath);
      let ok = 0;
      let fail = 0;
      for (const entry of entries) {
        const result = await uploadSyncFile(syncConfig, {
          id: `scan-${entry.path}`,
          name: entry.name,
          path: entry.path,
          storedName: entry.stored_name,
          size: entry.size,
        });
        if (result.ok) ok += 1;
        else fail += 1;
      }
      setSyncMessage(`Initial sync finished: ${ok} uploaded${fail ? `, ${fail} failed` : ""}.`);
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : "Initial sync failed");
    } finally {
      setSyncScanning(false);
    }
  }

  const appLabel = isAndroid()
    ? "Telegram Drive for Android"
    : isTauri()
      ? "Telegram Drive desktop"
      : "Telegram Drive";

  return (
    <main
      className={`mx-auto max-w-lg space-y-6 overflow-y-auto px-4 py-6 ${
        mobile ? "pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" : "px-6 py-12"
      }`}
    >
      <div>
        <h1 className="mb-2 text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-[var(--muted)]">
          Signed in as{" "}
          <span className="text-[var(--foreground)]">{user?.email ?? "—"}</span>
        </p>
      </div>

      {allowApiUrlOverride() ? <ApiConnectionSettings /> : isTauri() ? <ApiUrlReadOnly /> : null}

      <UsageSettings />

      <ExternalLinksSettings />

      {isAndroid() && <PushNotificationSettings />}

      {isDesktopNative() && (
        <SettingsSection
          title="PC folder sync"
          description="Mirror a folder on your computer to Telegram Drive. New and changed files upload to the account and folder you choose (one-way: PC → cloud)."
        >
          {!isTauri() ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              Folder sync only works in the <strong>native desktop window</strong>. Close this
              browser tab and run{" "}
              <code className="rounded bg-black/30 px-1">npm run tauri dev</code> from{" "}
              <code className="rounded bg-black/30 px-1">v2/desktop</code>.
            </p>
          ) : (
            <>
              <label className="mb-4 flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={syncConfig.enabled}
                  onChange={(e) =>
                    setSyncConfig((c) => ({ ...c, enabled: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-[var(--border)]"
                />
                <span>Enable folder sync</span>
              </label>

              <div className="space-y-4 text-sm">
                <div>
                  <span className="mb-1 block text-[var(--muted)]">Folder on this PC</span>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      readOnly
                      value={syncConfig.localPath}
                      placeholder="No folder selected"
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void pickSyncFolder()}
                      className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs hover:bg-[var(--background)]"
                    >
                      Browse…
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[var(--muted)]">Telegram account</span>
                  <select
                    value={syncConfig.accountId}
                    onChange={(e) =>
                      setSyncConfig((c) => ({
                        ...c,
                        accountId: e.target.value,
                        folderId: null,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
                  >
                    <option value="">Select account…</option>
                    {syncAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[var(--muted)]">Destination in Telegram</span>
                  <select
                    value={syncConfig.folderId ?? ""}
                    disabled={!syncConfig.accountId}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSyncConfig((c) => ({
                        ...c,
                        folderId: v === "" ? null : Number(v),
                      }));
                    }}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 disabled:opacity-50"
                  >
                    <option value="">Saved Messages</option>
                    {syncFolders
                      .filter((f) => f.id !== null)
                      .map((f) => (
                        <option key={f.id} value={f.id!}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncSaving}
                  onClick={() => void saveSyncSettings()}
                  className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {syncSaving ? "Saving…" : "Save sync settings"}
                </button>
                <button
                  type="button"
                  disabled={syncScanning || !syncConfig.localPath}
                  onClick={() => void uploadExistingSyncFiles()}
                  className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--background)] disabled:opacity-50"
                >
                  {syncScanning ? "Uploading…" : "Upload existing files now"}
                </button>
              </div>
              {syncMessage && (
                <p className="mt-3 text-sm text-emerald-400">{syncMessage}</p>
              )}
              {syncError && <p className="mt-3 text-sm text-red-400">{syncError}</p>}
              <p className="mt-3 text-xs text-[var(--muted)]">
                Subfolders are included. Hidden files, temp files, and items over 500 MB are
                skipped. Downloads from the cloud to your PC are not synced automatically yet.
              </p>
            </>
          )}
        </SettingsSection>
      )}

      {isTauri() && (
        <SettingsSection
          title="Transfers"
          description={
            mobile
              ? "Pause new uploads from the transfer queue."
              : "Also available from the system tray menu."
          }
        >
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={uploadPaused}
              onChange={() => void toggleUploadPause()}
              className="h-4 w-4 rounded border-[var(--border)]"
            />
            <span>Pause uploads</span>
          </label>
          {uploadPaused && (
            <p className="mt-2 text-sm text-amber-300">
              New uploads stay queued until you resume.
            </p>
          )}
        </SettingsSection>
      )}

      <SettingsSection title="About">
        <p className="text-sm text-[var(--muted)]">
          {appLabel} v{APP_VERSION}
        </p>
        <button
          type="button"
          onClick={() => void onLogout()}
          className={`touch-target mt-4 w-full rounded-lg border border-red-500/40 px-4 py-3 text-sm font-medium text-red-400 hover:bg-red-500/10 ${
            mobile ? "min-h-12" : "w-auto"
          }`}
        >
          Sign out
        </button>
      </SettingsSection>

      {isDesktopNative() && (
        <SettingsSection title="Updates">
          <button
            type="button"
            disabled={updateChecking}
            onClick={() => void handleCheckUpdates()}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium hover:bg-[var(--background)] disabled:opacity-50"
          >
            {updateChecking ? "Checking…" : "Check for updates"}
          </button>
          {updateMessage && (
            <p className="mt-3 text-sm text-emerald-400">{updateMessage}</p>
          )}
          {updateError && (
            <p className="mt-3 text-sm text-red-400">{updateError}</p>
          )}
        </SettingsSection>
      )}
    </main>
  );
}
