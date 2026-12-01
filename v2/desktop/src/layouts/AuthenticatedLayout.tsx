import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { fetchMe, logout } from "@tgdrive/client/api";
import type { AuthUser } from "@tgdrive/client/auth";
import { AppShell } from "../components/AppShell";
import { ShareIntentListener } from "../components/ShareIntentListener";
import { TransferSessionProvider } from "../contexts/TransferSessionContext";
import { useSelectedAccountId } from "../hooks/useSelectedAccountId";
import { clearPersistedTokens } from "../lib/token-store";

export type AuthOutletContext = {
  user: AuthUser | null;
  onLogout: () => Promise<void>;
};

export function AuthenticatedLayout() {
  const navigate = useNavigate();
  const selectedAccountId = useSelectedAccountId();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(async () => {
        await clearPersistedTokens();
        if (!cancelled) navigate("/login", { replace: true });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  async function handleLogout() {
    await logout().catch(() => {});
    await clearPersistedTokens();
    setUser(null);
    navigate("/login", { replace: true });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[var(--muted)]">
        Loading…
      </div>
    );
  }

  return (
    <TransferSessionProvider accountId={selectedAccountId}>
      <ShareIntentListener />
      <AppShell user={user} onLogout={handleLogout}>
        <Outlet
          context={{ user, onLogout: handleLogout } satisfies AuthOutletContext}
        />
      </AppShell>
    </TransferSessionProvider>
  );
}
