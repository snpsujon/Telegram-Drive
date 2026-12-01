import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import {
  listTelegramAccounts,
  type TelegramAccount,
  type TelegramAccountsMeta,
} from "@tgdrive/client/api";
import { AccountSidebar } from "../components/dashboard/AccountSidebar";
import { MobileAccountSwitcher } from "../components/dashboard/MobileAccountSwitcher";
import { CommandCenterLite } from "../components/dashboard/CommandCenterLite";
import { DriveBrowser } from "../components/drive/DriveBrowser";
import {
  getSelectedAccountId,
  setSelectedAccountId,
} from "../lib/account-selection";
import { isMobileUi } from "../lib/platform";
import type { AuthOutletContext } from "../layouts/AuthenticatedLayout";

export default function DashboardPage() {
  const { user } = useOutletContext<AuthOutletContext>();
  const [searchParams] = useSearchParams();
  const mobile = isMobileUi();
  const requestedAccountId = searchParams.get("accountId");
  const [selectedAccount, setSelectedAccount] = useState<TelegramAccount | null>(
    null
  );
  const [accountsMeta, setAccountsMeta] = useState<TelegramAccountsMeta | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);

  const applySelection = useCallback(
    (accounts: TelegramAccount[], preferredId: string | null) => {
      const linked = accounts.filter((a) => a.status === "linked");
      let next: TelegramAccount | null = null;

      if (preferredId) {
        next =
          accounts.find((a) => a.id === preferredId) ??
          linked.find((a) => a.id === preferredId) ??
          null;
      }
      if (!next && linked.length > 0) {
        next = linked[0];
      }
      if (!next && accounts.length > 0) {
        next = accounts[0];
      }

      setSelectedAccount(next);
      setSelectedAccountId(next?.id ?? null);
      selectedIdRef.current = next?.id ?? null;
    },
    []
  );

  const handleAccountsChange = useCallback(
    (data: TelegramAccountsMeta) => {
      setAccountsMeta(data);
      applySelection(data.accounts, selectedIdRef.current);
    },
    [applySelection]
  );

  useEffect(() => {
    if (!user) return;
    listTelegramAccounts()
      .then((data) => {
        setAccountsMeta(data);
        applySelection(data.accounts, requestedAccountId ?? getSelectedAccountId());
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Failed to load accounts");
      })
      .finally(() => setLoading(false));
  }, [user, applySelection, requestedAccountId]);

  function handleSelect(acc: TelegramAccount | null) {
    setSelectedAccount(acc);
    setSelectedAccountId(acc?.id ?? null);
    selectedIdRef.current = acc?.id ?? null;
  }

  if (!user) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-[var(--muted)]">
        Loading accounts…
      </div>
    );
  }

  const linkedAccount =
    selectedAccount?.status === "linked" ? selectedAccount : null;
  const hasAccounts = (accountsMeta?.accounts.length ?? 0) > 0;

  return (
    <div
      className={
        mobile ? "flex min-h-0 flex-1 flex-col" : "flex min-h-0 flex-1 flex-col md:flex-row"
      }
    >
      {!mobile && (
        <AccountSidebar
          user={user}
          selectedId={selectedAccount?.id ?? null}
          initialMeta={accountsMeta}
          onSelect={handleSelect}
          onAccountsChange={handleAccountsChange}
        />
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--background)]">
        {mobile && (
          <MobileAccountSwitcher
            userEmail={user.email}
            selectedId={selectedAccount?.id ?? null}
            selectedAccount={selectedAccount}
            initialMeta={accountsMeta}
            onSelect={handleSelect}
            onAccountsChange={handleAccountsChange}
          />
        )}

        {!mobile && <CommandCenterLite accounts={accountsMeta?.accounts ?? []} />}

        {error && (
          <p className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-400 md:px-6">
            {error}
          </p>
        )}

        {!hasAccounts ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <p className="max-w-sm text-[var(--muted)]">
              Link a Telegram account to browse files stored in your channels.
            </p>
            <Link
              to="/link"
              className="touch-target inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white"
            >
              Link a Telegram account
            </Link>
          </div>
        ) : !selectedAccount ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <p className="text-[var(--muted)]">
              {mobile
                ? "Open the account menu above to choose a Telegram account."
                : "Select a Telegram account in the sidebar."}
            </p>
          </div>
        ) : !linkedAccount ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <h2 className="text-lg font-semibold">{selectedAccount.label}</h2>
            <p className="max-w-md text-sm text-[var(--muted)]">
              {selectedAccount.status === "pending"
                ? "This account is not linked yet. Complete the link flow to browse files."
                : "This account needs to be relinked before you can browse files."}
            </p>
            <Link
              to={
                selectedAccount.status === "pending"
                  ? `/link?accountId=${selectedAccount.id}`
                  : `/link?accountId=${selectedAccount.id}&relink=1`
              }
              className="touch-target inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white"
            >
              {selectedAccount.status === "pending" ? "Finish linking" : "Relink account"}
            </Link>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DriveBrowser
              key={linkedAccount.id}
              accountId={linkedAccount.id}
              accountLabel={linkedAccount.label}
            />
          </div>
        )}
      </div>
    </div>
  );
}
