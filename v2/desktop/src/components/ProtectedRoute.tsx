import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { isLoggedIn } from "@tgdrive/client/auth";
import { hasPersistedSession } from "../lib/token-store";

export function ProtectedRoute() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = isLoggedIn() || (await hasPersistedSession());
      if (!cancelled) setAllowed(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (allowed === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[var(--muted)]">
        Loading…
      </div>
    );
  }

  if (!allowed) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export function GuestRoute() {
  const [guest, setGuest] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loggedIn = isLoggedIn() || (await hasPersistedSession());
      if (!cancelled) setGuest(!loggedIn);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (guest === null) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[var(--muted)]">
        Loading…
      </div>
    );
  }

  if (!guest) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}
