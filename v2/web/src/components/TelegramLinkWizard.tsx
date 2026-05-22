"use client";

import { FormEvent, useState } from "react";
import {
  linkPassword,
  linkRequestCode,
  linkSignIn,
  type LinkFlowResult,
} from "@/lib/api";

type Step = "phone" | "code" | "password";

type Props = {
  accountId: string;
  accountLabel: string;
  initialPhone?: string;
  onLinked: () => void;
  onCancel: () => void;
};

export function TelegramLinkWizard({
  accountId,
  accountLabel,
  initialPhone = "",
  onLinked,
  onCancel,
}: Props) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handlePhone(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await linkRequestCode(accountId, phone);
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send code");
    } finally {
      setLoading(false);
    }
  }

  async function handleCode(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res: LinkFlowResult = await linkSignIn(accountId, code);
      if (res.success || res.next_step === "linked") {
        onLinked();
      } else if (res.next_step === "password") {
        setStep("password");
      } else {
        setError("Unexpected response from server");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  async function handlePassword(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await linkPassword(accountId, password);
      if (res.success || res.next_step === "linked") {
        onLinked();
      } else {
        setError("Password verification failed");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "2FA failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--background)] p-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          Link <span className="text-[var(--accent)]">{accountLabel}</span>
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          Cancel
        </button>
      </div>

      {error && (
        <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
      )}

      {step === "phone" && (
        <form onSubmit={handlePhone} className="space-y-3">
          <p className="text-xs text-[var(--muted)]">
            Enter the phone number for this Telegram account (international format, e.g. +1234567890).
          </p>
          <input
            required
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1234567890"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[var(--accent)] py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? "Sending…" : "Send verification code"}
          </button>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={handleCode} className="space-y-3">
          <p className="text-xs text-[var(--muted)]">
            Enter the code Telegram sent to <strong>{phone}</strong>.
          </p>
          <input
            required
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="12345"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[var(--accent)] py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? "Verifying…" : "Verify code"}
          </button>
          <button
            type="button"
            className="w-full text-xs text-[var(--muted)] hover:underline"
            onClick={() => setStep("phone")}
          >
            Change phone number
          </button>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={handlePassword} className="space-y-3">
          <p className="text-xs text-[var(--muted)]">
            Two-factor authentication is enabled. Enter your Telegram cloud password.
          </p>
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Cloud password"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[var(--accent)] py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? "Checking…" : "Submit password"}
          </button>
        </form>
      )}
    </div>
  );
}
