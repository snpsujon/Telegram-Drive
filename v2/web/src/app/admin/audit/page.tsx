"use client";

import { useEffect, useState } from "react";
import { listAdminAudit, type AuditEntry } from "@/lib/admin-api";

export default function AdminAuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listAdminAudit()
      .then(setEntries)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-bold">Audit log</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Admin actions: plan changes, suspensions, impersonation, gateway toggles.
      </p>
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      <ul className="mt-6 space-y-2">
        {entries.map((e) => (
          <li
            key={e.id}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm"
          >
            <span className="font-mono text-xs text-[var(--muted)]">{e.created_at}</span>
            <span className="ml-3 font-medium">{e.action}</span>
            {e.target_user_id && (
              <span className="ml-2 text-[var(--muted)]">user {e.target_user_id.slice(0, 8)}…</span>
            )}
          </li>
        ))}
        {entries.length === 0 && !error && (
          <li className="text-[var(--muted)]">No audit entries yet</li>
        )}
      </ul>
    </div>
  );
}
