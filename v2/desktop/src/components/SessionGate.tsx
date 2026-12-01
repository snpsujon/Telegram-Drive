import { useEffect, useState } from "react";
import { ensureSessionHydrated } from "../lib/token-store";

type Props = {
  children: React.ReactNode;
};

/**
 * Ensures plugin-store tokens are in localStorage before protected routes run.
 * Complements the await in main.tsx (covers late mounts / strict-mode edge cases).
 */
export function SessionGate({ children }: Props) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureSessionHydrated()
      .catch((err) => {
        console.warn("[SessionGate] hydrate failed:", err);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] text-[var(--muted)]">
        Loading…
      </div>
    );
  }

  return <>{children}</>;
}
