"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchPublicShareInfo, getApiUrl } from "@/lib/api";

export default function PublicSharePage() {
  const params = useParams();
  const token = typeof params.token === "string" ? params.token : "";
  const [info, setInfo] = useState<{
    file_name: string;
    requires_password: boolean;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetchPublicShareInfo(token).then(setInfo).catch((e) => {
      setErr(e instanceof Error ? e.message : "Link not found");
    });
  }, [token]);

  function download() {
    const q = password ? `?password=${encodeURIComponent(password)}` : "";
    window.location.href = `${getApiUrl()}/share/${encodeURIComponent(token)}/download${q}`;
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-8">
        <h1 className="text-xl font-bold">Shared file</h1>
        {err && <p className="mt-4 text-sm text-red-400">{err}</p>}
        {info && (
          <>
            <p className="mt-2 text-sm text-[var(--muted)]">{info.file_name}</p>
            {info.requires_password && (
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-4 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              />
            )}
            <button
              type="button"
              onClick={download}
              className="mt-6 w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white"
            >
              Download
            </button>
          </>
        )}
      </div>
    </main>
  );
}
