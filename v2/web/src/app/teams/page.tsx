"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createTeam, inviteTeamMember, listTeams, type TeamRow } from "@/lib/api";

export default function TeamsPage() {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [name, setName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    listTeams().then(setTeams).catch(() => setTeams([]));
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const t = await createTeam(name.trim());
    setTeams((prev) => [...prev, t]);
    setName("");
    setMsg("Team created.");
  }

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    if (!selectedTeam) return;
    await inviteTeamMember(selectedTeam, inviteEmail.trim());
    setInviteEmail("");
    setMsg("Invite sent (if SMTP is configured).");
  }

  return (
    <main className="mx-auto max-w-lg p-8">
      <Link href="/dashboard" className="text-sm text-[var(--accent)] hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 text-2xl font-bold">Teams</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Invite colleagues by email. Shared org drive vault UI is coming — today you can create teams
        and send invites.
      </p>
      {msg && <p className="mt-4 text-sm text-emerald-400">{msg}</p>}

      <form onSubmit={onCreate} className="mt-6 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <label className="block text-sm">
          <span className="text-[var(--muted)]">New team name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2"
          />
        </label>
        <button type="submit" className="rounded bg-[var(--accent)] px-4 py-2 text-sm text-white">
          Create team
        </button>
      </form>

      <ul className="mt-6 space-y-2">
        {teams.map((t) => (
          <li
            key={t.id}
            className={`rounded-lg border px-4 py-3 ${
              selectedTeam === t.id ? "border-[var(--accent)]" : "border-[var(--border)]"
            }`}
          >
            <button
              type="button"
              className="w-full text-left font-medium"
              onClick={() => setSelectedTeam(t.id)}
            >
              {t.name} <span className="text-xs text-[var(--muted)]">({t.role})</span>
            </button>
          </li>
        ))}
      </ul>

      {selectedTeam && (
        <form onSubmit={onInvite} className="mt-6 space-y-2 rounded-xl border border-[var(--border)] p-4">
          <label className="block text-sm">
            <span className="text-[var(--muted)]">Invite by email</span>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2"
            />
          </label>
          <button type="submit" className="rounded border border-[var(--border)] px-4 py-2 text-sm">
            Send invite
          </button>
        </form>
      )}
    </main>
  );
}
