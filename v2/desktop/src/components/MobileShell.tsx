import { NavLink, useMatch } from "react-router-dom";
import { ArrowDownUp, HardDrive, LayoutDashboard, LogOut, Settings } from "lucide-react";
import type { AuthUser } from "@tgdrive/client/auth";
import { useActiveTransferCount } from "../lib/transfer-queue-bridge";

type MobileShellProps = {
  user: AuthUser | null;
  onLogout: () => void;
  children: React.ReactNode;
};

function navClass({ isActive }: { isActive: boolean }) {
  return `relative flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 px-2 text-[10px] font-medium transition ${
    isActive
      ? "text-[var(--accent)]"
      : "text-[var(--muted)] hover:text-[var(--foreground)]"
  }`;
}

function TransfersNavItem() {
  const activeCount = useActiveTransferCount();
  return (
    <>
      <ArrowDownUp className="h-5 w-5" aria-hidden />
      Transfers
      {activeCount > 0 && (
        <span
          className="absolute top-1 right-[calc(50%-1.25rem)] flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white"
          aria-label={`${activeCount} active transfers`}
        >
          {activeCount > 9 ? "9+" : activeCount}
        </span>
      )}
    </>
  );
}

export function MobileShell({ user, onLogout, children }: MobileShellProps) {
  const onLinkFlow = Boolean(useMatch("/link"));

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)] pt-[env(safe-area-inset-top,0px)]">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)] px-4 py-2">
        <span className="text-sm font-semibold tracking-tight">Telegram Drive</span>
        <div className="flex min-w-0 items-center gap-1">
          {user?.email && (
            <span className="max-w-[9rem] truncate text-xs text-[var(--muted)]" title={user.email}>
              {user.email}
            </span>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="touch-target flex items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--background)] hover:text-[var(--foreground)]"
            aria-label="Sign out"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main
        className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
          onLinkFlow ? "" : "pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))]"
        }`}
      >
        {children}
      </main>

      {!onLinkFlow && (
      <nav
        className="fixed right-0 bottom-0 left-0 z-50 border-t border-[var(--border)] bg-[var(--card)] pb-[env(safe-area-inset-bottom,0px)]"
        aria-label="Main"
      >
        <div className="flex h-14 items-stretch">
          <NavLink to="/dashboard" end className={navClass}>
            <HardDrive className="h-5 w-5" aria-hidden />
            Drive
          </NavLink>
          <NavLink to="/hub" className={navClass}>
            <LayoutDashboard className="h-5 w-5" aria-hidden />
            Hub
          </NavLink>
          <NavLink to="/transfers" className={navClass}>
            <TransfersNavItem />
          </NavLink>
          <NavLink to="/settings" className={navClass}>
            <Settings className="h-5 w-5" aria-hidden />
            Settings
          </NavLink>
        </div>
      </nav>
      )}
    </div>
  );
}
