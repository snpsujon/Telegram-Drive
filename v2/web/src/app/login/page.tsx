"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState, Suspense } from "react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { RecaptchaWidget } from "@/components/RecaptchaWidget";
import { login } from "@/lib/api";
import { fetchPublicSiteConfigClient, type PublicSiteConfig } from "@/lib/site-config";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState(
    params.get("registered") ? "Check your email to verify your account before signing in." : null
  );
  const oauthError = params.get("oauth_error");
  const [loading, setLoading] = useState(false);
  const [siteCfg, setSiteCfg] = useState<PublicSiteConfig | null>(null);
  const [recaptchaToken, setRecaptchaToken] = useState("");

  useEffect(() => {
    fetchPublicSiteConfigClient().then(setSiteCfg);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await login(email, password, totp, recaptchaToken);
      if (result.totp_required) {
        setNeedTotp(true);
        return;
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <h1 className="mb-2 text-3xl font-bold">Sign in</h1>
      <p className="mb-8 text-[var(--muted)]">Access your Telegram Drive Cloud account.</p>
      <div className="mb-4 space-y-3">
        <GoogleSignInButton />
      </div>
      <form onSubmit={submit} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
        {oauthError && <p className="mb-4 text-sm text-red-400">{oauthError}</p>}
        {info && <p className="mb-4 text-sm text-amber-300">{info}</p>}
        {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
        <label className="mb-4 block text-sm">
          <span className="mb-1 text-[var(--muted)]">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
          />
        </label>
        <label className="mb-4 block text-sm">
          <span className="mb-1 text-[var(--muted)]">Password</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
          />
        </label>
        {needTotp && (
          <label className="mb-4 block text-sm">
            <span className="mb-1 text-[var(--muted)]">2FA code</span>
            <input
              type="text"
              inputMode="numeric"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
            />
          </label>
        )}
        {siteCfg?.recaptcha_enabled && siteCfg.recaptcha_site_key && (
          <RecaptchaWidget
            siteKey={siteCfg.recaptcha_site_key}
            onToken={setRecaptchaToken}
          />
        )}
        <div className="mb-4 flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs text-[var(--muted)] transition hover:text-[var(--accent)]"
          >
            Forgot password?
          </Link>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Please wait…" : "Sign in"}
        </button>
      </form>

      <div className="mt-8 rounded-xl border border-[var(--border)] bg-[var(--card)]/60 p-6 text-center">
        <p className="text-sm text-[var(--muted)]">Don&apos;t have an account?</p>
        <Link
          href="/register"
          className="mt-3 inline-flex w-full items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-2.5 text-sm font-semibold transition hover:border-[var(--accent)]/50 hover:text-[var(--accent)]"
        >
          Create an account
        </Link>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
