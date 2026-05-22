"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  createAdminPlan,
  deleteAdminPlan,
  listAdminPlans,
  updateAdminPlan,
  type SubscriptionPlan,
} from "@/lib/admin-api";

const emptyDraft = (): Omit<SubscriptionPlan, "slug"> & { slug: string } => ({
  slug: "",
  display_name: "",
  description: "",
  price_usd_cents: 0,
  price_bdt_cents: 0,
  max_telegram_accounts: 1,
  features: [],
  sort_order: 0,
  enabled: true,
  highlighted: false,
  is_default: false,
});

function formatUsd(cents: number) {
  return cents === 0 ? "Free" : `$${(cents / 100).toFixed(2)}`;
}

function formatBdt(cents: number) {
  return cents === 0 ? "—" : `৳${(cents / 100).toLocaleString()}`;
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft());
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPlans(await listAdminPlans());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function startEdit(p: SubscriptionPlan) {
    setShowCreate(false);
    setEditing(p.slug);
    setDraft({
      ...p,
      features: [...p.features],
    });
  }

  function featuresFromText(text: string) {
    return text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...draft,
        features: featuresFromText(draft.features.join("\n")),
      };
      if (showCreate) {
        await createAdminPlan(payload);
        setShowCreate(false);
        setDraft(emptyDraft());
      } else if (editing) {
        const { slug: _s, ...rest } = payload;
        await updateAdminPlan(editing, rest);
        setEditing(null);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(slug: string) {
    if (!confirm(`Delete plan "${slug}"? Only works if no users are on this plan.`)) return;
    setError(null);
    try {
      await deleteAdminPlan(slug);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const formOpen = showCreate || editing;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Subscription packages</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Control SaaS tiers: pricing, Telegram account limits, and what users see on the pricing page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreate(true);
            setEditing(null);
            setDraft(emptyDraft());
          }}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
        >
          New package
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="mt-6 rounded-xl border border-[var(--accent)]/40 bg-[var(--card)] p-6"
        >
          <h2 className="text-lg font-semibold">
            {showCreate ? "Create package" : `Edit ${editing}`}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {showCreate && (
              <label className="block text-sm sm:col-span-2">
                <span className="text-[var(--muted)]">Slug (id)</span>
                <input
                  required
                  pattern="[a-z][a-z0-9_-]{0,31}"
                  value={draft.slug}
                  onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase() })}
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm"
                  placeholder="e.g. business"
                />
              </label>
            )}
            <label className="block text-sm">
              <span className="text-[var(--muted)]">Display name</span>
              <input
                required
                value={draft.display_name}
                onChange={(e) => setDraft({ ...draft, display_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-[var(--muted)]">Sort order</span>
              <input
                type="number"
                value={draft.sort_order}
                onChange={(e) =>
                  setDraft({ ...draft, sort_order: parseInt(e.target.value, 10) || 0 })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-[var(--muted)]">Description</span>
              <input
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-[var(--muted)]">Price USD (cents)</span>
              <input
                type="number"
                min={0}
                value={draft.price_usd_cents}
                onChange={(e) =>
                  setDraft({ ...draft, price_usd_cents: parseInt(e.target.value, 10) || 0 })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              />
              <span className="text-xs text-[var(--muted)]">{formatUsd(draft.price_usd_cents)}</span>
            </label>
            <label className="block text-sm">
              <span className="text-[var(--muted)]">Price BDT (poisha)</span>
              <input
                type="number"
                min={0}
                value={draft.price_bdt_cents}
                onChange={(e) =>
                  setDraft({ ...draft, price_bdt_cents: parseInt(e.target.value, 10) || 0 })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              />
              <span className="text-xs text-[var(--muted)]">{formatBdt(draft.price_bdt_cents)}</span>
            </label>
            <label className="block text-sm">
              <span className="text-[var(--muted)]">Max Telegram accounts</span>
              <input
                type="number"
                min={1}
                required
                value={draft.max_telegram_accounts}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    max_telegram_accounts: parseInt(e.target.value, 10) || 1,
                  })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              />
            </label>
            <label className="flex items-center gap-4 text-sm sm:col-span-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                />
                Enabled
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.highlighted}
                  onChange={(e) => setDraft({ ...draft, highlighted: e.target.checked })}
                />
                Highlighted
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.is_default}
                  onChange={(e) => setDraft({ ...draft, is_default: e.target.checked })}
                />
                Default for new users
              </label>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-[var(--muted)]">Features (one per line)</span>
              <textarea
                rows={4}
                value={draft.features.join("\n")}
                onChange={(e) =>
                  setDraft({ ...draft, features: e.target.value.split("\n") })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm"
              />
            </label>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save package"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setEditing(null);
              }}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="mt-6 text-[var(--muted)]">Loading…</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--card)] text-[var(--muted)]">
              <tr>
                <th className="px-4 py-2">Package</th>
                <th className="px-4 py-2">USD</th>
                <th className="px-4 py-2">BDT</th>
                <th className="px-4 py-2">TG limit</th>
                <th className="px-4 py-2">Flags</th>
                <th className="px-4 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.slug} className="border-t border-[var(--border)]">
                  <td className="px-4 py-3">
                    <p className="font-medium">{p.display_name}</p>
                    <p className="font-mono text-xs text-[var(--muted)]">{p.slug}</p>
                  </td>
                  <td className="px-4 py-3">{formatUsd(p.price_usd_cents)}</td>
                  <td className="px-4 py-3">{formatBdt(p.price_bdt_cents)}</td>
                  <td className="px-4 py-3">{p.max_telegram_accounts}</td>
                  <td className="px-4 py-3 text-xs">
                    {!p.enabled && <span className="text-red-400">disabled </span>}
                    {p.highlighted && <span className="text-[var(--accent)]">★ </span>}
                    {p.is_default && <span className="text-emerald-400">default</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--card)]"
                      >
                        Edit
                      </button>
                      {!p.is_default && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p.slug)}
                          className="rounded border border-red-500/40 px-2 py-1 text-xs text-red-400 hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
