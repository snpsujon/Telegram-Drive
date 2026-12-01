import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  createTelegramAccount,
  listTelegramAccounts,
  relinkTelegramAccount,
  type TelegramAccount,
} from "@tgdrive/client/api";
import { KeyboardSafeScroll } from "../components/KeyboardSafeScroll";
import { TelegramApiCredentialsNote } from "../components/TelegramApiCredentialsNote";
import { TelegramLinkWizard } from "../components/TelegramLinkWizard";
import { isMobileUi } from "../lib/platform";

type Phase = "loading" | "setup" | "link";

const inputClass =
  "min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-base outline-none focus:border-[var(--accent)]";

const submitClass =
  "touch-target w-full rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-white disabled:opacity-50";

export default function LinkPage() {
  const navigate = useNavigate();
  const mobile = isMobileUi();
  const [searchParams] = useSearchParams();
  const accountIdParam = searchParams.get("accountId");
  const relinkParam = searchParams.get("relink") === "1";

  const [phase, setPhase] = useState<Phase>("loading");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [accountLabel, setAccountLabel] = useState("");
  const [initialPhone, setInitialPhone] = useState("");
  const [accountLimit, setAccountLimit] = useState(1);
  const [accountCount, setAccountCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setError(null);
      try {
        const meta = await listTelegramAccounts();
        if (cancelled) return;

        setAccountLimit(meta.account_limit);
        setAccountCount(meta.account_count);

        if (accountIdParam) {
          const acc = meta.accounts.find((a) => a.id === accountIdParam);
          if (!acc) {
            setError("Account not found");
            setPhase("setup");
            return;
          }
          if (acc.status === "linked") {
            navigate("/dashboard", { replace: true });
            return;
          }
          if (acc.status === "error" && relinkParam) {
            await relinkTelegramAccount(acc.id);
          }
          beginLink(acc);
          return;
        }

        if (meta.account_count >= meta.account_limit) {
          setError(
            `Account limit reached (${meta.account_limit}). Upgrade your plan or remove an account.`
          );
          setPhase("setup");
          return;
        }

        setPhase("setup");
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load accounts");
          setPhase("setup");
        }
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [accountIdParam, relinkParam, navigate]);

  function beginLink(acc: TelegramAccount) {
    setAccountId(acc.id);
    setAccountLabel(acc.label);
    setInitialPhone(acc.phone ?? phone);
    setPhase("link");
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const parsedApiId = parseInt(apiId, 10);
      if (!Number.isFinite(parsedApiId) || parsedApiId <= 0) {
        throw new Error("API ID must be a positive number");
      }
      const created = await createTelegramAccount({
        label: label.trim(),
        api_id: parsedApiId,
        api_hash: apiHash.trim(),
        phone: phone.trim() || undefined,
      });
      beginLink(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setSubmitting(false);
    }
  }

  function handleLinked() {
    navigate("/dashboard", { replace: true });
  }

  function handleCancel() {
    navigate("/dashboard");
  }

  const atLimit = accountCount >= accountLimit;

  const content = (
    <>
      <div
        className={`flex shrink-0 items-center justify-between gap-3 ${mobile ? "mb-4" : "mb-6"}`}
      >
        <div className="min-w-0">
          <h1 className={`font-semibold ${mobile ? "text-xl" : "text-2xl"}`}>
            Link Telegram account
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Add API credentials, then verify your phone with Telegram.
          </p>
        </div>
        <Link
          to="/dashboard"
          className="touch-target shrink-0 px-2 text-sm text-[var(--muted)] hover:text-[var(--accent)]"
        >
          Back
        </Link>
      </div>

      {error && (
        <p className="mb-4 shrink-0 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
          {error}
        </p>
      )}

      {phase === "loading" && (
        <p className="text-sm text-[var(--muted)]">Loading…</p>
      )}

      {phase === "setup" && !accountId && (
        <form
          onSubmit={handleCreate}
          className={`rounded-xl border border-[var(--border)] bg-[var(--card)] ${mobile ? "space-y-4 p-4" : "p-6"}`}
        >
          <TelegramApiCredentialsNote compact={mobile} />
          <p className="text-xs text-[var(--muted)]">
            {accountCount}/{accountLimit} accounts used on your plan.
          </p>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Label</span>
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Personal, Work…"
              autoComplete="off"
              className={inputClass}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">API ID</span>
            <input
              required
              inputMode="numeric"
              value={apiId}
              onChange={(e) => setApiId(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">API Hash</span>
            <input
              required
              value={apiHash}
              onChange={(e) => setApiHash(e.target.value)}
              autoComplete="off"
              className={`${inputClass} font-mono text-sm`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Phone (optional)</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1234567890"
              className={inputClass}
            />
          </label>
          <button type="submit" disabled={submitting || atLimit} className={submitClass}>
            {submitting ? "Saving…" : "Save & continue to link"}
          </button>
          {atLimit && (
            <p className="text-center text-xs text-[var(--muted)]">
              Remove an account from the dashboard or upgrade your plan to add another.
            </p>
          )}
        </form>
      )}

      {phase === "link" && accountId && (
        <TelegramLinkWizard
          accountId={accountId}
          accountLabel={accountLabel}
          initialPhone={initialPhone}
          onLinked={handleLinked}
          onCancel={handleCancel}
        />
      )}
    </>
  );

  if (mobile) {
    return (
      <KeyboardSafeScroll className="px-3 py-4 pb-6">
        <div className="mx-auto w-full max-w-lg">{content}</div>
      </KeyboardSafeScroll>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-10">
      {content}
    </main>
  );
}
