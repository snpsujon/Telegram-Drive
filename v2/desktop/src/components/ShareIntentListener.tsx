import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isLoggedIn } from "@tgdrive/client/auth";
import { getSelectedAccountId } from "../lib/account-selection";
import { enqueueSharedFiles, setShareIntentNotice } from "../lib/share-intent-bridge";
import { isAndroid } from "../lib/platform";

const OAUTH_DEEP_LINK_PREFIX = "tgdrive://auth/oauth-complete";

type SharedFilePayload = {
  path: string;
  name: string;
  stored_name: string;
  size: number;
};

type TakePendingResponse = {
  files?: SharedFilePayload[];
};

/** Polls the Android share plugin and enqueues files into the upload queue. */
export function ShareIntentListener() {
  const navigate = useNavigate();

  const processShare = useCallback(async () => {
    if (!isAndroid() || !isLoggedIn()) return;

    let payload: TakePendingResponse;
    try {
      payload = await invoke<TakePendingResponse>("plugin:share|takePending", {
        payload: {},
      });
    } catch {
      return;
    }

    const files = payload.files ?? [];
    if (files.length === 0) return;

    if (!getSelectedAccountId()) {
      setShareIntentNotice(
        `Link a Telegram account to upload ${files.length} shared file${files.length === 1 ? "" : "s"}`
      );
      return;
    }

    enqueueSharedFiles(
      files.map((f) => ({
        path: f.path,
        name: f.name,
        stored_name: f.stored_name,
        size: f.size,
      }))
    );

    navigate("/dashboard", { replace: false });
  }, [navigate]);

  useEffect(() => {
    void processShare();

    let unlistenOpened: (() => void) | undefined;
    void listen<string[] | undefined>("share-opened", (event) => {
      const urls = event.payload;
      if (Array.isArray(urls) && urls.length > 0) {
        const shareUris = urls.filter((u) => !u.startsWith(OAUTH_DEEP_LINK_PREFIX));
        if (shareUris.length === 0) return;
        void invoke("plugin:share|ingestUris", { payload: { uris: shareUris } }).finally(() => {
          void processShare();
        });
        return;
      }
      void processShare();
    }).then((fn) => {
      unlistenOpened = fn;
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void processShare();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      unlistenOpened?.();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [processShare]);

  return null;
}
