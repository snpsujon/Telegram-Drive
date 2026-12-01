"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useState, Suspense } from "react";
import { resetPassword } from "@/lib/api";

function ResetForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await resetPassword(token, password);
      setDone(true);
      setMsg("Password updated. You can sign in now.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Reset failed");
    }
  }

  if (!token) {
    return <p className="text-red-400">Invalid reset link.</p>;
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
      <input
        type="password"
        required
        minLength={8}
        placeholder="New password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
      />
      {msg && <p className={`text-sm ${done ? "text-emerald-400" : "text-red-400"}`}>{msg}</p>}
      <button type="submit" className="w-full rounded-lg bg-[var(--accent)] py-2 text-sm font-semibold text-white">
        Set password
      </button>
      {done && (
        <p className="text-center text-sm">
          <Link href="/login" className="text-[var(--accent)]">
            Sign in
          </Link>
        </p>
      )}
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-bold">Reset password</h1>
      <Suspense>
        <ResetForm />
      </Suspense>
    </main>
  );
}
