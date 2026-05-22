"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountSettings } from "@/components/settings/AccountSettings";
import { fetchMe, logout } from "@/lib/api";
import type { AuthUser } from "@/lib/auth";
import { restoreTokenBackup } from "@/lib/admin-auth";
import { clearTokens } from "@/lib/auth";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMe()
      .then(setUser)
      .catch(() => router.replace("/login"))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center text-[var(--muted)]">
        Loading…
      </main>
    );
  }

  const impersonating = Boolean(user.impersonation);

  return (
    <main className="flex min-h-screen flex-col">
      {impersonating && (
        <div className="flex items-center justify-between bg-amber-500/20 px-6 py-2 text-sm text-amber-200">
          <span>
            Support mode: viewing as <strong>{user.email}</strong>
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
          <h1 className="text-lg font-bold">Account settings</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="text-sm text-[var(--muted)] hover:text-[var(--accent)]"
          >
            Dashboard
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

      <div className="flex-1 px-6 py-10">
        <AccountSettings user={user} readOnly={impersonating} />
      </div>
    </main>
  );
}
