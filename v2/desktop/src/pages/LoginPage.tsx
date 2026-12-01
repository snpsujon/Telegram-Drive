import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { login } from "@tgdrive/client/api";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import { persistTokens } from "../lib/token-store";
import { isMobileUi } from "../lib/platform";

type Props = {
  oauthError?: string | null;
  onClearOauthError?: () => void;
};

export default function LoginPage({ oauthError, onClearOauthError }: Props) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const registered = searchParams.get("registered") === "1";
  const registeredNotice = searchParams.get("notice");
  const registeredEmail = searchParams.get("email");

  async function submit(e: FormEvent) {
    e.preventDefault();
    onClearOauthError?.();
    setError(null);
    setLoading(true);
    try {
      const result = await login(email, password, totp);
      if (result.totp_required) {
        setNeedTotp(true);
        return;
      }
      await persistTokens(result);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-16">
      <h1 className="mb-2 text-3xl font-bold">Sign in</h1>
      <p className="mb-8 text-[var(--muted)]">
        Access your Telegram Drive Cloud account.
      </p>
      <form
        onSubmit={submit}
        className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
      >
        {(oauthError || error) && (
          <p className="mb-4 text-sm text-red-400">{oauthError ?? error}</p>
        )}
        {registered && !oauthError && !error && (
          <p className="mb-4 text-sm text-amber-300">
            {registeredNotice ??
              (registeredEmail
                ? `Account created for ${registeredEmail}. Check your email to verify before signing in.`
                : "Account created. Check your email to verify before signing in.")}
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </label>
        {needTotp && (
          <label className="mb-4 block text-sm">
            <span className="mb-1 block text-[var(--muted)]">2FA code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            />
          </label>
        )}
        <button
          type="submit"
          disabled={loading}
          className="min-h-11 w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Please wait…" : "Sign in"}
        </button>
      </form>

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-[var(--border)]" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-[var(--background)] px-2 text-[var(--muted)]">or</span>
        </div>
      </div>

      <GoogleSignInButton disabled={loading} />
      <p className="mt-3 text-center text-xs text-[var(--muted)]">
        {isMobileUi()
          ? "Google sign-in opens in your browser (Chrome Custom Tab), then returns to Telegram Drive."
          : "Google sign-in opens in your default browser, then returns to this app."}
      </p>

      <p className="mt-6 text-center text-xs text-[var(--muted)]">
        New here?{" "}
        <Link to="/register" className="text-[var(--accent)]">
          Create an account
        </Link>
      </p>
    </main>
  );
}
