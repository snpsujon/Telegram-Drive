"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccountSidebar } from "@/components/dashboard/AccountSidebar";
import { CommandCenter } from "@/components/dashboard/CommandCenter";
import { DriveBrowser } from "@/components/drive/DriveBrowser";
import {
  getSelectedAccountId,
  setSelectedAccountId,
} from "@/lib/account-selection";
import {
  fetchMe,
  listTelegramAccounts,
  type TelegramAccount,
  type TelegramAccountsMeta,
} from "@/lib/api";
import type { AuthUser } from "@/lib/auth";
import { restoreTokenBackup } from "@/lib/admin-auth";
import { clearTokens } from "@/lib/auth";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<TelegramAccount | null>(
    null
  );
  const [accountsMeta, setAccountsMeta] = useState<TelegramAccountsMeta | null>(
    null
  );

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

  const loadDashboard = useCallback(async () => {
    const u = await fetchMe();
    setUser(u);
    const data = await listTelegramAccounts();
    setAccountsMeta(data);
    applySelection(data.accounts, getSelectedAccountId());
  }, [applySelection]);

  useEffect(() => {
    loadDashboard()
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Unauthorized");
        router.replace("/login");
      })
      .finally(() => setLoading(false));
  }, [router, loadDashboard]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      fetchMe()
        .then(setUser)
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  function handleSelect(acc: TelegramAccount | null) {
    setSelectedAccount(acc);
    setSelectedAccountId(acc?.id ?? null);
    selectedIdRef.current = acc?.id ?? null;
  }

  async function handleLogout() {
    const { logout } = await import("@/lib/api");
    await logout();
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-[var(--muted)]">
        Loading…
      </main>
    );
  }

  if (error || !user) {
    return null;
  }

  const showDrive =
    selectedAccount?.status === "linked" ? selectedAccount : null;

  const impersonating = Boolean(user.impersonation);

  return (
    <main className="flex min-h-screen flex-col">
      {impersonating && (
        <div className="flex items-center justify-between bg-amber-500/20 px-6 py-2 text-sm text-amber-200">
          <span>
            Support mode: viewing as <strong>{user.email}</strong> (impersonation — expires in ~30 min)
          </span>
          <button
            type="button"
            className="rounded border border-amber-400/50 px-3 py-1 text-xs hover:bg-amber-500/20"
            onClick={() => {
              if (restoreTokenBackup()) {
                sessionStorage.removeItem("td_impersonating");
                window.location.href = "/admin/users";
              } else {
                clearTokens();
                window.location.href = "/login";
              }
            }}
          >
            Exit impersonation
          </button>
        </div>
      )}
      <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--card)] px-6 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            Telegram Drive Cloud
          </p>
          <h1 className="text-lg font-bold">Dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/settings"
            className="text-sm text-[var(--muted)] hover:text-[var(--accent)]"
          >
            Account settings
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--background)]"
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <AccountSidebar
          user={user}
          selectedId={selectedAccount?.id ?? null}
          initialMeta={accountsMeta}
          onSelect={handleSelect}
          onAccountsChange={handleAccountsChange}
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--background)]">
          <CommandCenter
            accounts={accountsMeta?.accounts ?? []}
            onOpenAccount={(id) => {
              const acc = accountsMeta?.accounts.find((a) => a.id === id);
              if (acc) handleSelect(acc);
            }}
          />
          {!showDrive ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-[var(--muted)]">
                {selectedAccount?.status === "pending"
                  ? "Finish linking this account in the sidebar, or pick a linked account."
                  : "Select a linked Telegram account in the sidebar to browse files."}
              </p>
              {selectedAccount?.status === "pending" && (
                <p className="text-sm text-amber-400">
                  {selectedAccount.label} is pending — complete the link wizard below the account list.
                </p>
              )}
            </div>
          ) : (
            <DriveBrowser
              accountId={showDrive.id}
              accountLabel={showDrive.label}
              onClose={() => handleSelect(null)}
              embedded
            />
          )}
        </div>
      </div>
    </main>
  );
}
