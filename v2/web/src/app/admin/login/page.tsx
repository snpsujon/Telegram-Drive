"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setAdminKey } from "@/lib/admin-auth";
import { fetchAdminOverview } from "@/lib/admin-api";

export default function AdminLoginPage() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setAdminKey(key);
    try {
      await fetchAdminOverview();
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid admin key");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
      >
        <h1 className="text-xl font-bold">Admin sign in</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Enter <code className="rounded bg-[var(--background)] px-1">ADMIN_API_KEY</code> from{" "}
          <code className="rounded bg-[var(--background)] px-1">v2/.env</code>
        </p>
        <input
          type="password"
          required
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="Admin API key"
          className="mt-4 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
        />
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="mt-4 w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Checking…" : "Enter admin panel"}
        </button>
      </form>
    </main>
  );
}
