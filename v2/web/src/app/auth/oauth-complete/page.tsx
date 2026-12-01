"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { setTokens } from "@/lib/auth";

function CompleteOAuth() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(window.location.search);
    const nativeClient = params.get("client");
    const useAppLink = nativeClient === "desktop" || nativeClient === "android";

    if (!hash) {
      setError("Missing sign-in data. Try again from the login page.");
      return;
    }

    if (useAppLink) {
      window.location.replace(`tgdrive://auth/oauth-complete#${hash}`);
      return;
    }

    const frag = new URLSearchParams(hash);
    const access = frag.get("access_token");
    const refresh = frag.get("refresh_token");
    const expires = frag.get("expires_at");
    if (!access || !refresh) {
      setError("Incomplete sign-in response.");
      return;
    }
    setTokens({
      access_token: access,
      refresh_token: refresh,
      expires_at: expires ?? new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      token_type: frag.get("token_type") ?? "Bearer",
    });
    window.history.replaceState(null, "", "/auth/oauth-complete");
    router.replace("/dashboard");
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      {error ? (
        <p className="text-red-400">{error}</p>
      ) : (
        <p className="text-[var(--muted)]">Signing you in…</p>
      )}
    </main>
  );
}

export default function OAuthCompletePage() {
  return (
    <Suspense>
      <CompleteOAuth />
    </Suspense>
  );
}
