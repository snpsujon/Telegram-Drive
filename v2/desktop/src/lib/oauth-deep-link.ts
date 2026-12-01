import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import type { AuthTokens } from "@tgdrive/client/auth";
import { isTauri } from "./tauri-env";

const OAUTH_PATH_PREFIX = "tgdrive://auth/oauth-complete";

export type OAuthDeepLinkResult =
  | { ok: true; tokens: AuthTokens }
  | { ok: false; error: string };

export function parseOAuthDeepLink(url: string): OAuthDeepLinkResult | null {
  if (!url.startsWith(OAUTH_PATH_PREFIX)) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "Invalid sign-in link" };
  }

  const oauthError = parsed.searchParams.get("oauth_error");
  if (oauthError) {
    return { ok: false, error: oauthError };
  }

  const hash = parsed.hash.replace(/^#/, "");
  if (!hash) {
    return { ok: false, error: "Missing sign-in data" };
  }

  const params = new URLSearchParams(hash);
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  const expires_at = params.get("expires_at");
  if (!access_token || !refresh_token) {
    return { ok: false, error: "Incomplete sign-in response" };
  }

  return {
    ok: true,
    tokens: {
      access_token,
      refresh_token,
      expires_at:
        expires_at ?? new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      token_type: params.get("token_type") ?? "Bearer",
    },
  };
}

let initPromise: Promise<void> | null = null;

/** Listen for tgdrive://auth/oauth-complete deep links (Tauri desktop + Android). */
export function initOAuthDeepLink(
  handler: (result: OAuthDeepLinkResult) => void
): Promise<void> {
  if (!isTauri()) return Promise.resolve();

  const handleUrls = (urls: string[]) => {
    for (const url of urls) {
      const result = parseOAuthDeepLink(url);
      if (result) handler(result);
    }
  };

  if (!initPromise) {
    initPromise = (async () => {
      const start = await getCurrent();
      if (start?.length) handleUrls(start);
      await onOpenUrl(handleUrls);
    })().catch((err) => {
      initPromise = null;
      console.warn("OAuth deep link listener unavailable:", err);
    });
  }

  return initPromise;
}
