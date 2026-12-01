"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { deleteShareLink, listShareLinks, type ShareLinkRow } from "@/lib/api";

export default function SharesPage() {
  const [shares, setShares] = useState<ShareLinkRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    listShareLinks()
      .then(setShares)
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  async function remove(id: string) {
    await deleteShareLink(id);
    setShares((s) => s.filter((x) => x.id !== id));
  }

  return (
    <main className="mx-auto max-w-3xl p-8">
      <Link href="/dashboard" className="text-sm text-[var(--accent)] hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 text-2xl font-bold">Share links</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Public download links you created from the drive. Create new links via Share link in the file
        browser.
      </p>
      {err && <p className="mt-4 text-red-400">{err}</p>}
      <ul className="mt-6 space-y-3">
        {shares.length === 0 && !err ? (
          <li key="empty" className="text-sm text-[var(--muted)]">
            No share links yet.
          </li>
        ) : (
          shares.map((s, index) => (
            <li
              key={s.id || `share-${s.telegram_account_id}-${s.message_id}-${index}`}
              className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3"
            >
              <div>
                <p className="font-medium">{s.file_name || `Message ${s.message_id}`}</p>
                <p className="text-xs text-[var(--muted)]">
                  Downloads: {s.download_count}
                  {s.expires_at ? ` · Expires ${new Date(s.expires_at).toLocaleString()}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(s.id)}
                className="text-sm text-red-400 hover:underline"
              >
                Revoke
              </button>
            </li>
          ))
        )}
      </ul>
    </main>
  );
}
