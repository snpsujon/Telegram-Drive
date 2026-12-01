import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { initOAuthDeepLink } from "../lib/oauth-deep-link";
import { persistTokens } from "../lib/token-store";
import { isDesktopNative, isTauri } from "../lib/platform";

type Props = {
  onError?: (message: string) => void;
};

/**
 * Handles tgdrive://auth/oauth-complete after Google sign-in (desktop + Android).
 */
export function OAuthDeepLinkListener({ onError }: Props) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isTauri()) return;

    void initOAuthDeepLink(async (result) => {
      if (!result.ok) {
        onError?.(result.error);
        navigate("/login", { replace: true });
        return;
      }

      await persistTokens(result.tokens);
      if (isDesktopNative()) {
        try {
          const win = getCurrentWindow();
          await win.show();
          await win.unminimize();
          await win.setFocus();
        } catch {
          /* Android has no window chrome */
        }
      }
      navigate("/dashboard", { replace: true });
    });
  }, [navigate, onError]);

  return null;
}
