"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CreditCard,
  Globe,
  LayoutDashboard,
  Menu,
  Palette,
  LogOut,
  Mail,
  Package,
  ScrollText,
  Shield,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { clearAdminKey, hasAdminKey } from "@/lib/admin-auth";
import { AdminThemeProvider } from "./AdminThemeProvider";
import { AdminThemeToggle } from "./AdminThemeToggle";

const nav = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/plans", label: "Packages", icon: Package },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/email", label: "Email", icon: Mail },
  { href: "/admin/oauth", label: "Google OAuth", icon: Globe },
  { href: "/admin/apps", label: "App downloads", icon: Smartphone },
  { href: "/admin/site", label: "Site & SEO", icon: Palette },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
];

/** Table-heavy pages use a wider centered column. */
const wideAdminPaths = new Set([
  "/admin/users",
  "/admin/payments",
  "/admin/plans",
  "/admin/audit",
]);

function adminContentWidth(pathname: string): string {
  if (wideAdminPaths.has(pathname)) return "max-w-6xl";
  if (pathname === "/admin") return "max-w-4xl";
  return "max-w-2xl";
}

const pageTitles: Record<string, string> = {
  "/admin": "Overview",
  "/admin/plans": "Packages",
  "/admin/users": "Users",
  "/admin/payments": "Payments",
  "/admin/email": "Email & verification",
  "/admin/oauth": "Google OAuth",
  "/admin/apps": "App downloads",
  "/admin/site": "Site & SEO",
  "/admin/audit": "Audit log",
};

function AdminShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (pathname === "/admin/login") return;
    if (!hasAdminKey()) {
      router.replace("/admin/login");
    }
  }, [pathname, router]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  if (pathname === "/admin/login") {
    return (
      <div className="admin-login-wrap flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--accent)]" />
            <span className="text-sm font-semibold">Telegram Drive Admin</span>
          </div>
          <AdminThemeToggle />
        </header>
        <div className="flex flex-1 items-center justify-center p-6">{children}</div>
      </div>
    );
  }

  const pageTitle = pageTitles[pathname] ?? "Admin";

  return (
    <div className="flex min-h-screen">
      {mobileMenuOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          aria-label="Close menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex w-60 max-w-[85vw] flex-col border-r border-[var(--border)] p-4 transition-transform duration-200 ease-out lg:static lg:z-auto lg:max-w-none lg:shrink-0 lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="admin-brand-icon flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)]/20 text-[var(--accent)]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">Control center</p>
              <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                Telegram Drive
              </p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-[var(--muted)] transition hover:bg-[var(--background)] hover:text-[var(--foreground)] lg:hidden"
            aria-label="Close menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-0.5">
          {nav.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`admin-nav-link flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition ${
                  active
                    ? "bg-[var(--accent)]/15 font-medium text-[var(--accent)]"
                    : "text-[var(--muted)] hover:bg-[var(--background)] hover:text-[var(--foreground)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-80" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-2 border-t border-[var(--border)] pt-4 text-xs">
          <Link
            href="/dashboard"
            className="admin-footer-link block rounded-lg px-3 py-2 text-[var(--muted)] transition hover:bg-[var(--background)] hover:text-[var(--accent)]"
          >
            ← User dashboard
          </Link>
          <button
            type="button"
            onClick={() => {
              clearAdminKey();
              router.push("/admin/login");
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-red-400 transition hover:bg-red-500/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="admin-topbar sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--border)] p-2 text-[var(--foreground)] transition hover:border-[var(--accent)]/40 hover:bg-[var(--card)] lg:hidden"
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm font-medium text-[var(--muted)]">
              <span className="text-[var(--foreground)]">{pageTitle}</span>
            </p>
          </div>
          <AdminThemeToggle />
        </header>
        <main className="admin-main min-h-0 flex-1 overflow-auto p-6">
          <div className={`mx-auto w-full ${adminContentWidth(pathname)}`}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AdminThemeProvider>
      <AdminShellInner>{children}</AdminShellInner>
    </AdminThemeProvider>
  );
}
