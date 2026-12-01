import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Plus, RefreshCw, X } from "lucide-react";
import type { TelegramAccount, TelegramAccountsMeta } from "@tgdrive/client/api";
import { useTelegramAccounts } from "../../hooks/useTelegramAccounts";
import { AccountListRow, statusDot } from "./account-status";

type Props = {
  userEmail: string;
  selectedId: string | null;
  selectedAccount: TelegramAccount | null;
  initialMeta?: TelegramAccountsMeta | null;
  onSelect: (account: TelegramAccount | null) => void;
  onAccountsChange?: (data: TelegramAccountsMeta) => void;
};

export function MobileAccountSwitcher({
  userEmail,
  selectedId,
  selectedAccount,
  initialMeta,
  onSelect,
  onAccountsChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const { accounts, plan, limit, loading, error, atLimit, reload } =
    useTelegramAccounts({ initialMeta, onAccountsChange });

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function pick(account: TelegramAccount) {
    onSelect(account);
    setOpen(false);
  }

  const triggerLabel = selectedAccount?.label ?? "Select account";

  return (
    <>
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--card)] px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="touch-target flex w-full min-h-11 items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-left"
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wide text-[var(--muted)]">
              Telegram account
            </p>
            <p className="flex items-center gap-2 truncate text-sm font-medium">
              {selectedAccount && statusDot(selectedAccount.status)}
              <span className="truncate">{loading ? "Loading…" : triggerLabel}</span>
            </p>
          </div>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-[var(--muted)] transition ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label="Choose Telegram account"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[min(75vh,32rem)] overflow-hidden rounded-t-2xl border-t border-[var(--border)] bg-[var(--card)] shadow-xl pb-[env(safe-area-inset-bottom,0px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">Telegram accounts</h2>
                <p className="truncate text-xs text-[var(--muted)]">
                  {userEmail} · {plan} · {accounts.length}/{limit}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="touch-target flex items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--background)]"
                  aria-label="Refresh accounts"
                >
                  <RefreshCw className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="touch-target flex items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--background)]"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto px-3 py-3">
              {error && (
                <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
                  {error}
                </p>
              )}

              {loading && accounts.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--muted)]">
                  Loading accounts…
                </p>
              ) : accounts.length === 0 ? (
                <div className="space-y-3 py-4 text-center">
                  <p className="text-sm text-[var(--muted)]">
                    No Telegram accounts linked yet.
                  </p>
                  <Link
                    to="/link"
                    onClick={() => setOpen(false)}
                    className="touch-target inline-flex w-full items-center justify-center rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-white"
                  >
                    Link a Telegram account
                  </Link>
                </div>
              ) : (
                <>
                  <ul className="space-y-1">
                    {accounts.map((acc) => (
                      <li key={acc.id}>
                        <AccountListRow
                          account={acc}
                          active={selectedId === acc.id}
                          onSelect={() => pick(acc)}
                        />
                      </li>
                    ))}
                  </ul>
                  {!atLimit && (
                    <Link
                      to="/link"
                      onClick={() => setOpen(false)}
                      className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border)] text-sm text-[var(--accent)]"
                    >
                      <Plus className="h-4 w-4" />
                      Link another account
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
