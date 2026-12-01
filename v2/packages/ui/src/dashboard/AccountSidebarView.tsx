import type { ReactNode } from "react";
import { User } from "lucide-react";
import type { TelegramAccount } from "@tgdrive/client/api";

export type AccountSidebarViewProps = {
  userEmail: string;
  plan: string;
  accountsCount: number;
  accountLimit: number;
  loading: boolean;
  error: string | null;
  accounts: TelegramAccount[];
  selectedId: string | null;
  settingsLink: ReactNode;
  addAccountControl?: ReactNode;
  beforeList?: ReactNode;
  renderAccountItem: (account: TelegramAccount, active: boolean) => ReactNode;
  emptyState?: ReactNode;
  footer?: ReactNode;
};

/** Presentational account sidebar shell shared by web and desktop. */
export function AccountSidebarView({
  userEmail,
  plan,
  accountsCount,
  accountLimit,
  loading,
  error,
  accounts,
  selectedId: _selectedId,
  settingsLink,
  addAccountControl,
  beforeList,
  renderAccountItem,
  emptyState,
  footer,
}: AccountSidebarViewProps) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--card)]">
      <div className="border-b border-[var(--border)] p-4">
        <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <User className="h-4 w-4 shrink-0" />
          <span className="truncate">{userEmail}</span>
        </div>
        <p className="mt-1 text-xs capitalize text-[var(--muted)]">
          {plan} · {accountsCount}/{accountLimit} accounts
        </p>
        {settingsLink}
      </div>

      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Telegram accounts
        </span>
        {addAccountControl}
      </div>

      {error && (
        <p className="mx-3 mb-2 rounded bg-red-500/10 px-2 py-1 text-xs text-red-400">{error}</p>
      )}

      {beforeList}

      <nav className="flex-1 overflow-y-auto p-2">
        {loading ? (
          <p className="p-2 text-xs text-[var(--muted)]">Loading…</p>
        ) : accounts.length === 0 ? (
          emptyState ?? (
            <p className="p-2 text-xs text-[var(--muted)]">No accounts yet.</p>
          )
        ) : (
          <ul className="space-y-1">
            {accounts.map((acc) => {
              const active = _selectedId === acc.id;
              return <li key={acc.id}>{renderAccountItem(acc, active)}</li>;
            })}
          </ul>
        )}
      </nav>

      {footer}
    </aside>
  );
}
