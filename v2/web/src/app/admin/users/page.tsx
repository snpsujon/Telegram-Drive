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
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [limitDrafts, setLimitDrafts] = useState<Record<string, string>>({});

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
          page: currentPage,
          per_page: perPage,
        }),
        listAdminPlans(),
      ]);
      setUsers(result.users);
      setTotal(result.total);
      setTotalPages(result.total_pages);
      setPlans(p);
      const drafts: Record<string, string> = {};
      for (const u of result.users) {
        drafts[u.id] =
          u.tg_account_limit_override != null
            ? String(u.tg_account_limit_override)
            : "";
      }
      setLimitDrafts(drafts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [search, planFilter, statusFilter, roleFilter, page, perPage]);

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
        Search, filter, set per-user Telegram account limits, change plans, or impersonate for support.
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
                  <th className="px-4 py-2">Plan</th>
                  <th className="px-4 py-2">Role</th>
                  <th className="px-4 py-2">TG limit</th>
                  <th className="px-4 py-2">TG accounts</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--muted)]">
                      No users match these filters.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="border-t border-[var(--border)]">
                      <td className="px-4 py-3">{u.email}</td>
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
    </div>
  );
}
