"use client";

import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { changeAccountPassword, fetchUsage, listSessions, revokeSession, type UsageSummary, type UserSession } from "@/lib/api";
import { SubscriptionPlans } from "@/components/settings/SubscriptionPlans";
import type { AuthUser } from "@/lib/auth";

type Props = {
  user: AuthUser;
  readOnly?: boolean;
};

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && (
        <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function AccountSettings({ user, readOnly = false }: Props) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdErr, setPwdErr] = useState<string | null>(null);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);

  useEffect(() => {
    if (readOnly) return;
    fetchUsage().then(setUsage).catch(() => {});
    listSessions().then(setSessions).catch(() => {});
  }, [readOnly]);

  function fmtBytes(n: number) {
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPwdErr(null);
    setPwdMsg(null);
    if (newPassword !== confirmPassword) {
      setPwdErr("New passwords do not match");
      return;
    }
    setPwdLoading(true);
    try {
      await changeAccountPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwdMsg("Password changed. Other devices were signed out.");
    } catch (err) {
      setPwdErr(err instanceof Error ? err.message : "Update failed");
    } finally {
      setPwdLoading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <SettingsSection
        title="Subscription"
        description="Choose a package or upgrade. Limits apply to linked Telegram accounts."
      >
        <SubscriptionPlans user={user} readOnly={readOnly} />
      </SettingsSection>

      {!readOnly && usage && (
        <SettingsSection title="Usage this month" description={`Billing period: ${usage.usage_month || "current"}`}>
          <ul className="space-y-2 text-sm">
            <li>Uploaded: {fmtBytes(usage.bytes_uploaded_month)}</li>
            <li>Downloaded: {fmtBytes(usage.bytes_downloaded_month)}</li>
            <li>
              Bandwidth cap:{" "}
              {usage.max_bandwidth_gb_month <= 0 ? "Unlimited" : `${usage.max_bandwidth_gb_month} GB`} · TG
              accounts: {usage.max_telegram_accounts}
            </li>
          </ul>
        </SettingsSection>
      )}

      {!readOnly && sessions.length > 0 && (
        <SettingsSection title="Active sessions" description="Sign out devices you do not recognize.">
          <ul className="space-y-2 text-sm">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 rounded border border-[var(--border)] px-3 py-2">
                <span className="truncate text-[var(--muted)]">
                  {s.user_agent || "Unknown device"} · {s.ip_address || "—"}
                </span>
                <button
                  type="button"
                  className="shrink-0 text-xs text-red-400"
                  onClick={async () => {
                    await revokeSession(s.id);
                    setSessions(await listSessions());
                  }}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </SettingsSection>
      )}

      <SettingsSection
        title="Password"
        description="At least 8 characters. Changing password signs out other browsers."
      >
        {readOnly ? (
          <p className="text-sm text-[var(--muted)]">Not available in impersonation mode.</p>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {pwdErr && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
                {pwdErr}
              </p>
            )}
            {pwdMsg && (
              <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
                {pwdMsg}
              </p>
            )}
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Current password</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">New password</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Confirm new password</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
            </label>
            <button
              type="submit"
              disabled={pwdLoading}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {pwdLoading ? "Saving…" : "Change password"}
            </button>
          </form>
        )}
      </SettingsSection>
    </div>
  );
}
