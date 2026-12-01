import { Link } from "react-router-dom";
import { Plus, Settings } from "lucide-react";
import type { TelegramAccount, TelegramAccountsMeta } from "@tgdrive/client/api";
import type { AuthUser } from "@tgdrive/client/auth";
import { AccountSidebarView } from "@tgdrive/ui/dashboard";
import { useTelegramAccounts } from "../../hooks/useTelegramAccounts";
import { AccountListRow } from "./account-status";

type Props = {
  user: AuthUser;
  selectedId: string | null;
  initialMeta?: TelegramAccountsMeta | null;
  onSelect: (account: TelegramAccount | null) => void;
  onAccountsChange?: (data: TelegramAccountsMeta) => void;
};

/** Desktop sidebar — use MobileAccountSwitcher on Android. */
export function AccountSidebar({
  user,
  selectedId,
  initialMeta,
  onSelect,
  onAccountsChange,
}: Props) {
  const { accounts, plan, limit, loading, error, atLimit } = useTelegramAccounts({
    initialMeta,
    onAccountsChange,
  });

  return (
    <AccountSidebarView
      userEmail={user.email}
      plan={plan}
      accountsCount={accounts.length}
      accountLimit={limit}
      loading={loading}
      error={error}
      accounts={accounts}
      selectedId={selectedId}
      settingsLink={
        <Link
          to="/settings"
          className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline"
        >
          <Settings className="h-3.5 w-3.5" />
          App settings
        </Link>
      }
      addAccountControl={
        !atLimit ? (
          <Link
            to="/link"
            className="rounded p-1 text-[var(--accent)] hover:bg-[var(--accent)]/10"
            title="Link account"
          >
            <Plus className="h-4 w-4" />
          </Link>
        ) : undefined
      }
      emptyState={
        <div className="space-y-3 p-2">
          <p className="text-xs text-[var(--muted)]">No Telegram accounts linked yet.</p>
          <Link
            to="/link"
            className="inline-flex w-full items-center justify-center rounded-lg bg-[var(--accent)] py-2 text-xs font-semibold text-white"
          >
            Link a Telegram account
          </Link>
        </div>
      }
      renderAccountItem={(acc, active) => (
        <AccountListRow
          account={acc}
          active={active}
          onSelect={() => onSelect(acc)}
        />
      )}
    />
  );
}
