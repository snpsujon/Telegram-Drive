"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

type Props = {
  title: string;
  subtitle: string;
  submitLabel: string;
  alternateHref: string;
  alternateLabel: string;
  onSubmit: (email: string, password: string) => Promise<void>;
  footer?: React.ReactNode;
};

export function AuthForm({
  title,
  subtitle,
  submitLabel,
  alternateHref,
  alternateLabel,
  onSubmit,
  footer,
}: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onSubmit(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <p className="mb-2 text-sm font-medium uppercase tracking-wider text-[var(--accent)]">
        Telegram Drive Cloud
      </p>
      <h1 className="mb-2 text-3xl font-bold">{title}</h1>
      <p className="mb-8 text-[var(--muted)]">{subtitle}</p>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
      >
        {error && (
          <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
            {error}
          </p>
        )}

        {footer}

        <label className="mb-4 block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </label>

        <label className="mb-6 block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Password</span>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Please wait…" : submitLabel}
        </button>

        <p className="mt-4 text-center text-sm text-[var(--muted)]">
          <Link href={alternateHref} className="text-[var(--accent)] hover:underline">
            {alternateLabel}
          </Link>
        </p>
      </form>
    </main>
  );
}
