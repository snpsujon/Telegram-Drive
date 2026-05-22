"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { HardDrive, Pencil, Plus, Settings, User } from "lucide-react";
import { TelegramLinkWizard } from "@/components/TelegramLinkWizard";
import {
  createTelegramAccount,
  deleteTelegramAccount,
  listTelegramAccounts,
  updateTelegramAccountLabel,
  type TelegramAccount,
  type TelegramAccountsMeta,
} from "@/lib/api";
import type { AuthUser } from "@/lib/auth";

function statusDot(status: TelegramAccount["status"]) {
  const colors: Record<TelegramAccount["status"], string> = {
    pending: "bg-amber-500",
    linked: "bg-emerald-500",
    error: "bg-red-500",
  };
  return <span className={`h-2 w-2 shrink-0 rounded-full ${colors[status]}`} />;
}

type Props = {
  user: AuthUser;
  selectedId: string | null;
  initialMeta?: TelegramAccountsMeta | null;
  onSelect: (account: TelegramAccount | null) => void;
  onAccountsChange?: (data: TelegramAccountsMeta) => void;
};

export function AccountSidebar({
  user,
  selectedId,
  initialMeta,
  onSelect,
  onAccountsChange,
}: Props) {
  const [accounts, setAccounts] = useState<TelegramAccount[]>([]);
  const [plan, setPlan] = useState("free");
  const [limit, setLimit] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [savingLabel, setSavingLabel] = useState(false);

  const [label, setLabel] = useState("");
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("");

  const applyMeta = useCallback((data: TelegramAccountsMeta) => {
    setAccounts(data.accounts);
    setPlan(data.plan);
    setLimit(data.account_limit);
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await listTelegramAccounts();
      applyMeta(data);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load accounts");
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyMeta]);

  useEffect(() => {
    if (initialMeta) {
      applyMeta(initialMeta);
      setLoading(false);
      return;
    }
    load();
  }, [initialMeta, applyMeta, load]);

  const atLimit = accounts.length >= limit;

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
      const updated = await load();
      if (updated) {
        onAccountsChange?.(updated);
        onSelect(created);
      }
      setLinkingId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add account");
    } finally {
      setSubmitting(false);
    }
  }

  function startRename(acc: TelegramAccount, e: React.MouseEvent) {
    e.stopPropagation();
    setEditingId(acc.id);
    setEditLabel(acc.label);
    setError(null);
  }

  async function saveRename(id: string) {
    const next = editLabel.trim();
    if (!next) {
      setError("Label cannot be empty");
      return;
    }
    setSavingLabel(true);
    setError(null);
    try {
      const updated = await updateTelegramAccountLabel(id, next);
      setAccounts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, label: updated.label } : a))
      );
      if (selectedId === id) {
        onSelect({ ...updated });
      }
      const meta = await load();
      if (meta) onAccountsChange?.(meta);
      setEditingId(null);
      setEditLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename");
    } finally {
      setSavingLabel(false);
    }
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm("Remove this Telegram account?")) return;
    setError(null);
    try {
      await deleteTelegramAccount(id);
      if (selectedId === id) onSelect(null);
      const updated = await load();
      if (updated) onAccountsChange?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    }
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--card)]">
      <div className="border-b border-[var(--border)] p-4">
        <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <User className="h-4 w-4 shrink-0" />
          <span className="truncate">{user.email}</span>
        </div>
        <p className="mt-1 text-xs capitalize text-[var(--muted)]">
          {plan} · {accounts.length}/{limit} accounts
        </p>
        <Link
          href="/settings"
          className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline"
        >
          <Settings className="h-3.5 w-3.5" />
          Account settings
        </Link>
      </div>

      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Telegram accounts
        </span>
        {!atLimit && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded p-1 text-[var(--accent)] hover:bg-[var(--accent)]/10"
            title="Add account"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && (
        <p className="mx-3 mb-2 rounded bg-red-500/10 px-2 py-1 text-xs text-red-400">
          {error}
        </p>
      )}

      {showForm && !atLimit && (
        <form onSubmit={handleCreate} className="space-y-2 border-b border-[var(--border)] px-3 pb-3">
          <input
            required
            placeholder="Label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-xs"
          />
          <input
            required
            placeholder="API ID"
            value={apiId}
            onChange={(e) => setApiId(e.target.value)}
            className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-xs"
          />
          <input
            required
            placeholder="API Hash"
            value={apiHash}
            onChange={(e) => setApiHash(e.target.value)}
            className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 font-mono text-xs"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-[var(--accent)] py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Save & link"}
          </button>
        </form>
      )}

      <nav className="flex-1 overflow-y-auto p-2">
        {loading ? (
          <p className="p-2 text-xs text-[var(--muted)]">Loading…</p>
        ) : accounts.length === 0 ? (
          <p className="p-2 text-xs text-[var(--muted)]">No accounts yet. Add one above.</p>
        ) : (
          <ul className="space-y-1">
            {accounts.map((acc) => {
              const active = selectedId === acc.id;
              return (
                <li key={acc.id}>
                  {editingId === acc.id ? (
                    <div className="rounded-lg bg-[var(--accent)]/10 px-2 py-2 ring-1 ring-[var(--accent)]/40">
                      <input
                        type="text"
                        autoFocus
                        maxLength={120}
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveRename(acc.id);
                          if (e.key === "Escape") {
                            setEditingId(null);
                            setEditLabel("");
                          }
                        }}
                        className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-sm"
                      />
                      <div className="mt-1.5 flex gap-1">
                        <button
                          type="button"
                          disabled={savingLabel}
                          onClick={() => saveRename(acc.id)}
                          className="flex-1 rounded bg-[var(--accent)] py-1 text-[10px] font-semibold text-white disabled:opacity-50"
                        >
                          {savingLabel ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditLabel("");
                          }}
                          className="rounded border border-[var(--border)] px-2 py-1 text-[10px]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(acc);
                        if (acc.status === "pending") setLinkingId(acc.id);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                        active
                          ? "bg-[var(--accent)]/15 text-[var(--accent)] ring-1 ring-[var(--accent)]/40"
                          : "hover:bg-[var(--background)]"
                      }`}
                    >
                      <HardDrive className="h-4 w-4 shrink-0" />
                      <span className="flex-1 truncate">{acc.label}</span>
                      {active && (
                        <span
                          role="button"
                          tabIndex={0}
                          title="Rename"
                          onClick={(e) => startRename(acc, e)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") startRename(acc, e as unknown as React.MouseEvent);
                          }}
                          className="rounded p-0.5 hover:bg-[var(--accent)]/20"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </span>
                      )}
                      {statusDot(acc.status)}
                    </button>
                  )}
                  {active && editingId !== acc.id && (
                    <div className="ml-9 mt-0.5 flex gap-3 text-[10px]">
                      <button
                        type="button"
                        onClick={(e) => startRename(acc, e)}
                        className="text-[var(--accent)] hover:underline"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(acc.id, e)}
                        className="text-red-400 hover:underline"
                      >
                        Remove account
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {linkingId && (
        <div className="border-t border-[var(--border)] p-3">
          {(() => {
            const acc = accounts.find((a) => a.id === linkingId);
            if (!acc || acc.status !== "pending") return null;
            return (
              <TelegramLinkWizard
                accountId={acc.id}
                accountLabel={acc.label}
                initialPhone={acc.phone ?? ""}
                onLinked={async () => {
                  setLinkingId(null);
                  const updated = await load();
                  if (updated) onAccountsChange?.(updated);
                }}
                onCancel={() => setLinkingId(null)}
              />
            );
          })()}
        </div>
      )}
    </aside>
  );
}
