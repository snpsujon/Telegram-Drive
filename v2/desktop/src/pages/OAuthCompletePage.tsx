import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { persistTokens } from "../lib/token-store";

/** Handles Google OAuth redirect when running desktop in the browser (npm run dev). */
export default function OAuthCompletePage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) {
      setError("Missing sign-in data. Try again from the login page.");
      return;
    }

    const params = new URLSearchParams(hash);
    const access = params.get("access_token");
    const refresh = params.get("refresh_token");
    const expires = params.get("expires_at");
    if (!access || !refresh) {
      setError("Incomplete sign-in response.");
      return;
    }

    void (async () => {
      await persistTokens({
        access_token: access,
        refresh_token: refresh,
        expires_at:
          expires ?? new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        token_type: params.get("token_type") ?? "Bearer",
      });
      window.history.replaceState(null, "", "/auth/oauth-complete");
      navigate("/dashboard", { replace: true });
    })();
  }, [navigate]);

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
