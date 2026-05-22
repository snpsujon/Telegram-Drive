"use client";

import Link from "next/link";
import { HardDrive } from "lucide-react";

export const BRAND = "VaultGram";

type Props = {
  loggedIn?: boolean;
};

export function MarketingHeader({ loggedIn = false }: Props) {
  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)]/80 bg-[var(--background)]/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--accent)] to-cyan-400 text-white shadow-lg shadow-[var(--accent)]/25">
            <HardDrive className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <span className="text-lg font-bold tracking-tight">{BRAND}</span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-[var(--muted)] sm:flex">
          <Link href="/#features" className="transition hover:text-[var(--foreground)]">
            Features
          </Link>
          <Link href="/pricing" className="transition hover:text-[var(--foreground)]">
            Pricing
          </Link>
          <Link href="/#how-it-works" className="transition hover:text-[var(--foreground)]">
            How it works
          </Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          {loggedIn ? (
            <>
              <Link
                href="/settings"
                className="hidden rounded-lg px-3 py-2 text-sm text-[var(--muted)] transition hover:text-[var(--foreground)] sm:inline"
              >
                Account
              </Link>
              <Link
                href="/dashboard"
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[var(--accent)]/30 transition hover:brightness-110"
              >
                Dashboard
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden rounded-lg px-3 py-2 text-sm text-[var(--muted)] transition hover:text-[var(--foreground)] sm:inline"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[var(--accent)]/30 transition hover:brightness-110"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
