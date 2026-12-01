import { FormEvent, useState } from "react";
import {
  linkPassword,
  linkRequestCode,
  linkSignIn,
  type LinkFlowResult,
} from "@tgdrive/client/api";
import { isMobileUi } from "../lib/platform";

type Step = "phone" | "code" | "password";

const STEPS: Step[] = ["phone", "code", "password"];

type Props = {
  accountId: string;
  accountLabel: string;
  initialPhone?: string;
  onLinked: () => void;
  onCancel: () => void;
};

const inputClass =
  "min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-base outline-none focus:border-[var(--accent)]";

const buttonClass =
  "touch-target w-full rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-white disabled:opacity-50";

export function TelegramLinkWizard({
  accountId,
  accountLabel,
  initialPhone = "",
  onLinked,
  onCancel,
}: Props) {
  const mobile = isMobileUi();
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

  const stepIndex = STEPS.indexOf(step);

  return (
    <div
      className={`rounded-xl border border-[var(--accent)]/40 bg-[var(--card)] ${mobile ? "p-4" : "p-6"}`}
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            Link <span className="text-[var(--accent)]">{accountLabel}</span>
          </p>
          {mobile && (
            <p className="mt-1 text-[10px] text-[var(--muted)]">
              Step {stepIndex + 1} of 3 ·{" "}
              {step === "phone" ? "Phone" : step === "code" ? "Code" : "2FA password"}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="touch-target shrink-0 px-2 text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          Cancel
        </button>
      </div>

      {mobile && (
        <div className="mb-4 flex gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <div
              key={s}
              className={`h-1 flex-1 rounded-full ${
                i <= stepIndex ? "bg-[var(--accent)]" : "bg-[var(--border)]"
              }`}
            />
          ))}
        </div>
      )}

      {error && (
        <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
      )}

      {step === "phone" && (
        <form onSubmit={handlePhone} className="space-y-3">
          <p className="text-xs text-[var(--muted)]">
            Enter the phone number for this Telegram account (international format, e.g.
            +1234567890).
          </p>
          <input
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1234567890"
            className={inputClass}
          />
          <button type="submit" disabled={loading} className={buttonClass}>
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
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="12345"
            className={inputClass}
          />
          <button type="submit" disabled={loading} className={buttonClass}>
            {loading ? "Verifying…" : "Verify code"}
          </button>
          <button
            type="button"
            className="touch-target w-full py-2 text-xs text-[var(--muted)] hover:underline"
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Cloud password"
            className={inputClass}
          />
          <button type="submit" disabled={loading} className={buttonClass}>
            {loading ? "Checking…" : "Submit password"}
          </button>
        </form>
      )}
    </div>
  );
}
