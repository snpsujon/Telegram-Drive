"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearAdminKey, hasAdminKey } from "@/lib/admin-auth";
import { useEffect } from "react";

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/plans", label: "Packages" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/audit", label: "Audit log" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (pathname === "/admin/login") return;
    if (!hasAdminKey()) {
      router.replace("/admin/login");
    }
  }, [pathname, router]);

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--card)] p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          Admin panel
        </p>
        <p className="mb-6 text-xs text-[var(--muted)]">Telegram Drive Cloud</p>
        <nav className="flex flex-1 flex-col gap-1">
          {nav.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-2 text-sm ${
                  active
                    ? "bg-[var(--accent)]/15 font-medium text-[var(--accent)]"
                    : "text-[var(--muted)] hover:bg-[var(--background)] hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2 border-t border-[var(--border)] pt-4 text-xs">
          <Link href="/dashboard" className="block text-[var(--muted)] hover:text-[var(--accent)]">
            ← User dashboard
          </Link>
          <button
            type="button"
            onClick={() => {
              clearAdminKey();
              router.push("/admin/login");
            }}
            className="text-red-400 hover:underline"
          >
            Sign out admin
          </button>
        </div>
      </aside>
      <main className="min-h-0 flex-1 overflow-auto p-6">{children}</main>
    </div>
  );
}
