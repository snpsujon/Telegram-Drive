import { useCallback, useEffect, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isDesktopNative } from "../lib/platform";

type UpdateState = {
  checking: boolean;
  available: boolean;
  downloading: boolean;
  progress: number;
  error: string | null;
  version: string | null;
  upToDate: boolean;
};

const initialState: UpdateState = {
  checking: false,
  available: false,
  downloading: false,
  progress: 0,
  error: null,
  version: null,
  upToDate: false,
};

export function useUpdateCheck() {
  const [state, setState] = useState<UpdateState>(initialState);
  const [update, setUpdate] = useState<Update | null>(null);

  const checkForUpdates = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!isDesktopNative()) return;

    setState((s) => ({
      ...s,
      checking: true,
      error: null,
      upToDate: false,
    }));

    try {
      const updateInfo = await check();
      if (updateInfo) {
        setUpdate(updateInfo);
        setState((s) => ({
          ...s,
          checking: false,
          available: true,
          version: updateInfo.version,
        }));
      } else {
        setUpdate(null);
        setState((s) => ({
          ...s,
          checking: false,
          available: false,
          upToDate: !opts?.quiet,
        }));
        if (opts?.quiet) {
          setTimeout(() => setState((s) => ({ ...s, upToDate: false })), 4000);
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to check for updates";
      setState((s) => ({
        ...s,
        checking: false,
        error: message,
      }));
      if (opts?.quiet) {
        setTimeout(() => setState((s) => ({ ...s, error: null })), 6000);
      }
    }
  }, []);

  const downloadAndInstall = useCallback(async () => {
    if (!update) return;

    setState((s) => ({ ...s, downloading: true, progress: 0 }));
    let downloaded = 0;
    let contentLength = 0;

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          contentLength = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength ?? 0;
          if (contentLength > 0) {
            const pct = Math.round((downloaded / contentLength) * 100);
            setState((s) => ({ ...s, progress: Math.min(pct, 100) }));
          }
        }
      });

      await relaunch();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to install update";
      setState((s) => ({
        ...s,
        downloading: false,
        error: message,
      }));
    }
  }, [update]);

  const dismissUpdate = useCallback(() => {
    setState((s) => ({ ...s, available: false }));
    setUpdate(null);
  }, []);

  useEffect(() => {
    if (!isDesktopNative()) return;
    const timer = setTimeout(() => {
      void checkForUpdates({ quiet: true });
    }, 5000);
    return () => clearTimeout(timer);
  }, [checkForUpdates]);

  return {
    ...state,
    checkForUpdates,
    downloadAndInstall,
    dismissUpdate,
  };
}
