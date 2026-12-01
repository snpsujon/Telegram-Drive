"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  impersonateUser,
  listAdminPlans,
  listAdminUsers,
  patchAdminUser,
  type AdminUser,
  type SubscriptionPlan,
} from "@/lib/admin-api";
import { saveTokenBackup } from "@/lib/admin-auth";
import { setTokens } from "@/lib/auth";

const PER_PAGE_OPTIONS = [10, 20, 50];

export default function AdminUsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [limitDrafts, setLimitDrafts] = useState<Record<string, string>>({});
  const [bandwidthDrafts, setBandwidthDrafts] = useState<Record<string, string>>({});

  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState("user");
  const [editVerified, setEditVerified] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const load = useCallback(async (pageOverride?: number) => {
    const currentPage = pageOverride ?? page;
    setError(null);
    setLoading(true);
    try {
      const [result, p] = await Promise.all([
        listAdminUsers({
          search: search.trim() || undefined,
          plan: planFilter !== "all" ? planFilter : undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          role: roleFilter !== "all" ? roleFilter : undefined,
          verified: verifiedFilter !== "all" ? verifiedFilter : undefined,
          page: currentPage,
          per_page: perPage,
        }),
        listAdminPlans(),
      ]);
      setUsers(result.users);
      setTotal(result.total);
      setTotalPages(result.total_pages);
      setPlans(p);
      const tgDrafts: Record<string, string> = {};
      const bwDrafts: Record<string, string> = {};
      for (const u of result.users) {
        tgDrafts[u.id] =
          u.tg_account_limit_override != null ? String(u.tg_account_limit_override) : "";
        bwDrafts[u.id] =
          u.bandwidth_gb_month_override != null ? String(u.bandwidth_gb_month_override) : "";
      }
      setLimitDrafts(tgDrafts);
      setBandwidthDrafts(bwDrafts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [search, planFilter, statusFilter, roleFilter, verifiedFilter, page, perPage]);

  useEffect(() => {
    load();
  }, [load]);

  function applyFilters() {
    setPage(1);
    void load(1);
  }

  async function changePlan(id: string, plan: string) {
    await patchAdminUser(id, { plan });
    await load();
  }

  async function toggleSuspend(u: AdminUser) {
    await patchAdminUser(u.id, { suspended: !u.suspended });
    await load();
  }

  async function toggleVerified(u: AdminUser) {
    const next = !u.email_verified;
    if (!next && !confirm(`Mark ${u.email} as unverified? They may be blocked from signing in until they verify again.`)) {
      return;
    }
    try {
      await patchAdminUser(u.id, { email_verified: next });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update verification");
    }
  }

  function openEdit(u: AdminUser) {
    setEditing(u);
    setEditEmail(u.email);
    setEditRole(u.role || "user");
    setEditVerified(u.email_verified);
    setEditError(null);
  }

  async function saveEdit() {
    if (!editing) return;
    const email = editEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      setEditError("Enter a valid email address");
      return;
    }
    const patch: { email?: string; role?: string; email_verified?: boolean } = {};
    if (email !== editing.email) patch.email = email;
    if (editRole !== editing.role) patch.role = editRole;
    if (editVerified !== editing.email_verified) patch.email_verified = editVerified;
    if (Object.keys(patch).length === 0) {
      setEditing(null);
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      await patchAdminUser(editing.id, patch);
      setEditing(null);
      await load();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Failed to save user");
    } finally {
      setEditSaving(false);
    }
  }

  function formatDate(iso?: string | null): string {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
  }

  async function saveTgLimit(u: AdminUser) {
    const raw = limitDrafts[u.id]?.trim() ?? "";
    if (raw === "") {
      await patchAdminUser(u.id, { clear_tg_account_limit: true });
    } else {
      const n = parseInt(raw, 10);
      if (!Number.isFinite(n) || n < 1) {
        setError("TG limit must be a positive number, or leave empty for plan default");
        return;
      }
      await patchAdminUser(u.id, { tg_account_limit: n });
    }
    await load();
  }

  async function saveBandwidthLimit(u: AdminUser) {
    const raw = bandwidthDrafts[u.id]?.trim() ?? "";
    if (raw === "") {
      await patchAdminUser(u.id, { clear_bandwidth_gb_month: true });
    } else {
      const n = parseInt(raw, 10);
      if (!Number.isFinite(n) || n < 0) {
        setError("Bandwidth must be 0 (unlimited), a positive GB number, or leave empty for plan default");
        return;
      }
      await patchAdminUser(u.id, { bandwidth_gb_month: n });
    }
    await load();
  }

  function monthlyUsageGb(u: AdminUser): number {
    const up = u.bytes_uploaded_month ?? 0;
    const down = u.bytes_downloaded_month ?? 0;
    return (up + down) / 1024 ** 3;
  }

  function formatPlanBw(gb: number): string {
    return gb <= 0 ? "unlimited" : `${gb} GB`;
  }

  async function loginAs(u: AdminUser) {
    if (!confirm(`Open dashboard as ${u.email}? Your admin session tokens will be backed up.`)) return;
    const result = await impersonateUser(u.id);
    saveTokenBackup();
    setTokens({
      access_token: result.access_token,
      refresh_token: "",
      expires_at: result.expires_at,
      token_type: result.token_type,
    });
    sessionStorage.setItem("td_impersonating", u.email);
    router.push("/dashboard");
  }

  const from = total === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);

  return (
    <div>
      <h1 className="text-2xl font-bold">Users</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Search, filter, see and edit account info (email, verification, role), set per-user Telegram account
        and bandwidth limits, change plans, or impersonate for support.
      </p>

      <div className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs text-[var(--muted)]">
          Email search
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && applyFilters()}
            placeholder="contains…"
            className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          Plan
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-2 text-sm"
          >
            <option value="all">All plans</option>
            {plans.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.display_name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          Status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-2 text-sm"
          >
            <option value="all">Any</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          Role
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-2 text-sm"
          >
            <option value="all">Any</option>
            <option value="user">user</option>
            <option value="admin">admin</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          Email verified
          <select
            value={verifiedFilter}
            onChange={(e) => setVerifiedFilter(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-2 text-sm"
          >
            <option value="all">Any</option>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          Per page
          <select
            value={perPage}
            onChange={(e) => {
              setPerPage(Number(e.target.value));
              setPage(1);
            }}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-2 text-sm"
          >
            {PER_PAGE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={applyFilters}
          className="rounded bg-[var(--accent)] px-4 py-2 text-sm text-white"
        >
          Search
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      {loading ? (
        <p className="mt-6 text-[var(--muted)]">Loading…</p>
      ) : (
        <>
          <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--card)] text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Verified</th>
                  <th className="px-4 py-2">Plan</th>
                  <th className="px-4 py-2">Role</th>
                  <th className="px-4 py-2">TG limit</th>
                  <th className="px-4 py-2">Bandwidth (GB/mo)</th>
                  <th className="px-4 py-2">TG accounts</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[var(--muted)]">
                      No users match these filters.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="border-t border-[var(--border)]">
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span>{u.email}</span>
                          <span className="flex flex-wrap gap-1 text-[10px] text-[var(--muted)]">
                            {u.has_password && (
                              <span className="rounded border border-[var(--border)] px-1">password</span>
                            )}
                            {u.google_linked && (
                              <span className="rounded border border-[var(--border)] px-1">Google</span>
                            )}
                            {u.totp_enabled && (
                              <span className="rounded border border-[var(--border)] px-1">2FA</span>
                            )}
                            <span>joined {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          {u.email_verified ? (
                            <span
                              className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-400"
                              title={u.email_verified_at ? `Verified ${formatDate(u.email_verified_at)}` : undefined}
                            >
                              Verified
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">
                              Unverified
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleVerified(u)}
                            className="text-[10px] text-[var(--muted)] underline hover:text-[var(--foreground)]"
                          >
                            {u.email_verified ? "Mark unverified" : "Mark verified"}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.plan}
                          onChange={(e) => changePlan(u.id, e.target.value)}
                          className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs"
                        >
                          {plans.map((p) => (
                            <option key={p.slug} value={p.slug}>
                              {p.display_name} ({p.slug})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--muted)]">{u.role}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              placeholder={`${u.plan_tg_limit}`}
                              value={limitDrafts[u.id] ?? ""}
                              onChange={(e) =>
                                setLimitDrafts((d) => ({ ...d, [u.id]: e.target.value }))
                              }
                              className="w-16 rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs"
                              title="Empty = plan default"
                            />
                            <button
                              type="button"
                              onClick={() => saveTgLimit(u)}
                              className="rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)]"
                            >
                              Save
                            </button>
                          </div>
                          <span className="text-[10px] text-[var(--muted)]">
                            {u.tg_account_limit_override != null
                              ? `override · plan ${u.plan_tg_limit}`
                              : `plan default (${u.plan_tg_limit})`}
                            {" · "}
                            {u.tg_account_count}/{u.tg_account_limit} linked
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              placeholder={
                                (u.plan_bandwidth_gb_month ?? 10) <= 0
                                  ? "∞"
                                  : String(u.plan_bandwidth_gb_month ?? 10)
                              }
                              value={bandwidthDrafts[u.id] ?? ""}
                              onChange={(e) =>
                                setBandwidthDrafts((d) => ({ ...d, [u.id]: e.target.value }))
                              }
                              className="w-16 rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs"
                              title="Empty = plan default · 0 = unlimited GB/month"
                            />
                            <button
                              type="button"
                              onClick={() => saveBandwidthLimit(u)}
                              className="rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)]"
                            >
                              Save
                            </button>
                          </div>
                          <span className="text-[10px] text-[var(--muted)]">
                            {u.bandwidth_gb_month_override != null
                              ? u.bandwidth_gb_month_override === 0
                                ? "override · unlimited"
                                : `override · plan ${formatPlanBw(u.plan_bandwidth_gb_month ?? 10)}`
                              : `plan default (${formatPlanBw(u.plan_bandwidth_gb_month ?? 10)})`}
                            {" · "}
                            {monthlyUsageGb(u).toFixed(2)} GB used
                            {(u.bandwidth_gb_month ?? 0) > 0
                              ? ` / ${u.bandwidth_gb_month} GB cap`
                              : " · unlimited cap"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">{u.tg_account_count}</td>
                      <td className="px-4 py-3">
                        {u.suspended ? (
                          <span className="text-red-400">Suspended</span>
                        ) : (
                          <span className="text-emerald-400">Active</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSuspend(u)}
                            className="rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)]"
                          >
                            {u.suspended ? "Unsuspend" : "Suspend"}
                          </button>
                          <button
                            type="button"
                            disabled={u.suspended}
                            onClick={() => loginAs(u)}
                            className="rounded bg-[var(--accent)] px-2 py-1 text-xs text-white disabled:opacity-40"
                          >
                            Login as user
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--muted)]">
            <span>
              Showing {from}–{to} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--border)] px-3 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[var(--border)] px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !editSaving && setEditing(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-user-title"
            className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="edit-user-title" className="text-lg font-semibold">
              Edit user
            </h2>
            <p className="mt-1 break-all text-xs text-[var(--muted)]">{editing.id}</p>

            <div className="mt-5 flex flex-col gap-4">
              <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                Email
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm">
                <span>
                  Email verified
                  <span className="block text-[10px] text-[var(--muted)]">
                    {editing.email_verified
                      ? `Verified ${formatDate(editing.email_verified_at)}`
                      : "Not verified yet"}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={editVerified}
                  onChange={(e) => setEditVerified(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                Role
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="rounded border border-[var(--border)] bg-[var(--background)] px-2 py-2 text-sm text-[var(--foreground)]"
                >
                  <option value="user">user</option>
                  <option value="admin">admin</option>
                </select>
              </label>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded border border-[var(--border)] px-3 py-3 text-xs">
                <dt className="text-[var(--muted)]">Plan</dt>
                <dd>{editing.plan}</dd>
                <dt className="text-[var(--muted)]">Status</dt>
                <dd>{editing.suspended ? "Suspended" : "Active"}</dd>
                <dt className="text-[var(--muted)]">Sign-in methods</dt>
                <dd>
                  {[editing.has_password && "Password", editing.google_linked && "Google"]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </dd>
                <dt className="text-[var(--muted)]">Two-factor auth</dt>
                <dd>{editing.totp_enabled ? "Enabled" : "Off"}</dd>
                <dt className="text-[var(--muted)]">Telegram accounts</dt>
                <dd>
                  {editing.tg_account_count}/{editing.tg_account_limit}
                </dd>
                <dt className="text-[var(--muted)]">Usage this month</dt>
                <dd>{monthlyUsageGb(editing).toFixed(2)} GB</dd>
                <dt className="text-[var(--muted)]">Joined</dt>
                <dd>{formatDate(editing.created_at)}</dd>
              </dl>
            </div>

            {editError && <p className="mt-4 text-sm text-red-400">{editError}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={editSaving}
                onClick={() => setEditing(null)}
                className="rounded border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editSaving}
                onClick={saveEdit}
                className="rounded bg-[var(--accent)] px-4 py-2 text-sm text-white disabled:opacity-40"
              >
                {editSaving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
