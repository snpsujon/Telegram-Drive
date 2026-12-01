"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getApiUrl } from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";

/** Client-only footer links and API status (avoids hydration mismatches). */
export function LandingFooterActions() {
  const [mounted, setMounted] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [apiOk, setApiOk] = useState<boolean | null>(null);

  const checkApi = useCallback(async () => {
    try {
      const res = await fetch(`${getApiUrl()}/health`, { cache: "no-store" });
      setApiOk(res.ok);
    } catch {
      setApiOk(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    setLoggedIn(isLoggedIn());
    void checkApi();
  }, [checkApi]);

  if (!mounted) {
    return (
      <div className="flex items-center gap-3">
        <Link href="/pricing" className="hover:text-[var(--accent)]">
          Pricing
        </Link>
        <Link href="/login" className="hover:text-[var(--accent)]">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${
          apiOk === true
            ? "border-emerald-500/30 text-emerald-400"
            : apiOk === false
              ? "border-red-500/30 text-red-400"
              : "border-[var(--border)]"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            apiOk === true
              ? "bg-emerald-400"
              : apiOk === false
                ? "bg-red-400"
                : "bg-[var(--muted)]"
          }`}
        />
        API {apiOk === true ? "online" : apiOk === false ? "offline" : "…"}
      </span>
      <Link href="/pricing" className="hover:text-[var(--accent)]">
        Pricing
      </Link>
      <Link href="/login" className="hover:text-[var(--accent)]">
        Sign in
      </Link>
      {loggedIn && (
        <Link href="/settings" className="hover:text-[var(--accent)]">
          Settings
        </Link>
      )}
    </div>
  );
}
