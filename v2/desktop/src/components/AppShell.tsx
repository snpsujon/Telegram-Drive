import { Link } from "react-router-dom";
import type { AuthUser } from "@tgdrive/client/auth";
import { isAndroid } from "../lib/platform";
import { MobileShell } from "./MobileShell";
import { SyncFolderRunner } from "./SyncFolderRunner";

type AppShellProps = {
  user: AuthUser | null;
  onLogout: () => void;
  children: React.ReactNode;
};

export function AppShell({ user, onLogout, children }: AppShellProps) {
  if (isAndroid()) {
    return (
      <MobileShell user={user} onLogout={onLogout}>
        {children}
      </MobileShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--card)] px-6 py-3">
        <div className="flex items-center gap-4">
          <span className="text-sm font-semibold tracking-tight">Telegram Drive</span>
          <nav className="flex gap-3 text-sm">
            <Link to="/dashboard" className="text-[var(--muted)] hover:text-[var(--foreground)]">
              Dashboard
            </Link>
            <Link to="/settings" className="text-[var(--muted)] hover:text-[var(--foreground)]">
              Settings
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {user?.email && (
            <span className="text-[var(--muted)]">{user.email}</span>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      {user && !isAndroid() && <SyncFolderRunner />}
    </div>
  );
}
