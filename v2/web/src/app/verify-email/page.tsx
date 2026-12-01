"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { verifyEmailToken } from "@/lib/api";

function VerifyContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [msg, setMsg] = useState("Verifying…");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!token) {
      setMsg("Missing verification token.");
      return;
    }
    verifyEmailToken(token)
      .then((r) => {
        setOk(true);
        setMsg(r.message);
      })
      .catch((e) => setMsg(e instanceof Error ? e.message : "Verification failed"));
  }, [token]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16 text-center">
      <h1 className="text-2xl font-bold">Email verification</h1>
      <p className={`mt-4 text-sm ${ok ? "text-emerald-400" : "text-[var(--muted)]"}`}>{msg}</p>
      {ok && (
        <Link href="/login" className="mt-6 text-[var(--accent)] hover:underline">
          Sign in
        </Link>
      )}
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyContent />
    </Suspense>
  );
}
