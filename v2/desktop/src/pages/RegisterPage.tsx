import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { register } from "@tgdrive/client/api";
import { persistTokens } from "../lib/token-store";
import { openInBrowser } from "../lib/open-external";
import { registerUrl } from "../lib/web-url";

type RegisterResultState = {
  message?: string;
  email_verified?: boolean;
  email?: string;
};

export default function RegisterPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RegisterResultState | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await register(email, password, undefined);

      if (res.access_token && res.refresh_token) {
        await persistTokens({
          access_token: res.access_token,
          refresh_token: res.refresh_token,
          expires_at:
            res.expires_at ?? new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          token_type: res.token_type ?? "Bearer",
        });
        navigate("/dashboard", { replace: true });
        return;
      }

      // Email verification required: return user to login with a notice.
      setResult({
        message: res.message,
        email_verified: res.email_verified,
        email,
      });
      navigate(
        `/login?registered=1&email=${encodeURIComponent(
          email
        )}&notice=${encodeURIComponent(res.message ?? "Account created.")}`,
        { replace: true }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Registration failed";
      if (msg.toLowerCase().includes("recaptcha")) {
        await openInBrowser(registerUrl());
        setError("Registration needs reCAPTCHA. Opened the web registration page.");
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-16">
      <h1 className="mb-2 text-3xl font-bold">Create account</h1>
      <p className="mb-8 text-[var(--muted)]">
        Register to manage Telegram accounts in the cloud.
      </p>

      <form
        onSubmit={submit}
        className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
      >
        {(error || result?.message) && (
          <p
            className={`mb-4 text-sm ${
              error ? "text-red-400" : "text-amber-300"
            }`}
          >
            {error ?? result?.message}
          </p>
        )}

        <label className="mb-4 block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </label>

        <label className="mb-4 block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Password</span>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          className="min-h-11 w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Please wait…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[var(--muted)]">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => navigate("/login")}
          className="text-[var(--accent)]"
        >
          Sign in
        </button>
      </p>
    </main>
  );
}

