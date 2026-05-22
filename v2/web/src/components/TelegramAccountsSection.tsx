"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { TelegramLinkWizard } from "@/components/TelegramLinkWizard";
import {
  createTelegramAccount,
  deleteTelegramAccount,
  listTelegramAccounts,
  type TelegramAccount,
} from "@/lib/api";


function statusBadge(status: TelegramAccount["status"]) {
  const styles: Record<TelegramAccount["status"], string> = {
    pending: "bg-amber-500/20 text-amber-300",
    linked: "bg-emerald-500/20 text-emerald-300",
    error: "bg-red-500/20 text-red-300",
  };
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${styles[status]}`}
    >
      {status}
    </span>
  );
}

type Props = {
  onBrowse?: (account: TelegramAccount) => void;
  browseAccountId?: string | null;
};

export function TelegramAccountsSection({ onBrowse, browseAccountId }: Props = {}) {
  const [accounts, setAccounts] = useState<TelegramAccount[]>([]);
  const [accountLimit, setAccountLimit] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [linkingId, setLinkingId] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await listTelegramAccounts();
      setAccounts(data.accounts);
      setAccountLimit(data.account_limit);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const atLimit = accounts.length >= accountLimit;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const parsedApiId = parseInt(apiId, 10);
      if (!Number.isFinite(parsedApiId) || parsedApiId <= 0) {
        throw new Error("API ID must be a positive number");
      }
      await createTelegramAccount({
        label,
        api_id: parsedApiId,
        api_hash: apiHash.trim(),
        phone: phone.trim() || undefined,
      });
      setLabel("");
      setApiId("");
      setApiHash("");
      setPhone("");
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add account");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this Telegram account from your profile?")) return;
    setError(null);
    try {
      await deleteTelegramAccount(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    }
  }

  return (
    <section className="mt-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Telegram accounts</h2>
          <p className="text-sm text-[var(--muted)]">
            Link pending accounts with your phone + Telegram code. Limit:{" "}
            {accountLimit} account(s).
          </p>
        </div>
        {!atLimit && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            {showForm ? "Cancel" : "Add Telegram account"}
          </button>
        )}
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
          {error}
        </p>
      )}

      {showForm && !atLimit && (
        <form
          onSubmit={handleCreate}
          className="mb-6 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
        >
          <p className="mb-4 text-sm text-[var(--muted)]">
            Get credentials from{" "}
            <a
              href="https://my.telegram.org/apps"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent)] hover:underline"
            >
              my.telegram.org
            </a>
            . After saving, use <strong>Link Telegram</strong> to connect.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-[var(--muted)]">Label</span>
              <input
                required
                placeholder="Personal, Work…"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">API ID</span>
              <input
                required
                inputMode="numeric"
                placeholder="12345678"
                value={apiId}
                onChange={(e) => setApiId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">API Hash</span>
              <input
                required
                placeholder="From my.telegram.org"
                value={apiHash}
                onChange={(e) => setApiHash(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-[var(--muted)]">
                Phone (optional, for display)
              </span>
              <input
                placeholder="+1234567890"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-4 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Save account (pending link)"}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-[var(--muted)]">Loading accounts…</p>
      ) : accounts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center">
          <p className="text-[var(--muted)]">No Telegram accounts yet.</p>
          {!atLimit && !showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="mt-4 text-sm text-[var(--accent)] hover:underline"
            >
              Add your first account
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {accounts.map((acc) => (
            <li
              key={acc.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{acc.label}</span>
                  {statusBadge(acc.status)}
                </div>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  API ID {acc.api_id}
                  {acc.phone ? ` · ${acc.phone}` : ""}
                </p>
                {acc.status_message && (
                  <p className="mt-1 text-xs text-[var(--muted)]">{acc.status_message}</p>
                )}
                <p className="mt-1 font-mono text-xs text-[var(--muted)]">{acc.id}</p>
              </div>
              <div className="flex flex-col gap-2">
                {acc.status === "linked" && onBrowse && (
                  <button
                    type="button"
                    onClick={() => onBrowse(acc)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                      browseAccountId === acc.id
                        ? "bg-[var(--accent)]/20 text-[var(--accent)] ring-1 ring-[var(--accent)]"
                        : "bg-[var(--accent)] text-white hover:opacity-90"
                    }`}
                  >
                    {browseAccountId === acc.id ? "Browsing…" : "Browse files"}
                  </button>
                )}
                {acc.status === "pending" && linkingId !== acc.id && (
                  <button
                    type="button"
                    onClick={() => setLinkingId(acc.id)}
                    className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90"
                  >
                    Link Telegram
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(acc.id)}
                  className="rounded-lg border border-red-500/40 px-3 py-1.5 text-sm text-red-400 hover:bg-red-500/10"
                >
                  Remove
                </button>
              </div>
              {linkingId === acc.id && acc.status === "pending" && (
                <div className="w-full basis-full">
                  <TelegramLinkWizard
                    accountId={acc.id}
                    accountLabel={acc.label}
                    initialPhone={acc.phone ?? ""}
                    onLinked={() => {
                      setLinkingId(null);
                      load();
                    }}
                    onCancel={() => setLinkingId(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
