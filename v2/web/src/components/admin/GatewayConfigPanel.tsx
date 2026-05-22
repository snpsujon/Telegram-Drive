"use client";

import { useCallback, useEffect, useState } from "react";
import {
  clearGatewayConfig,
  fetchGatewayConfig,
  saveGatewayConfig,
  type GatewayConfigView,
  type PaymentGateway,
} from "@/lib/admin-api";

type Props = {
  gateway: PaymentGateway;
  onSaved: () => void;
};

export function GatewayConfigPanel({ gateway, onSaved }: Props) {
  const [config, setConfig] = useState<GatewayConfigView | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [sandbox, setSandbox] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const c = await fetchGatewayConfig(gateway.id);
      setConfig(c);
      setSandbox(c.sandbox);
      setValues({});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load config");
    } finally {
      setLoading(false);
    }
  }, [gateway.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveGatewayConfig(gateway.id, { sandbox, fields: values });
      setValues({});
      await load();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleClear() {
    if (!confirm(`Remove stored credentials for ${gateway.display_name}?`)) return;
    setSaving(true);
    try {
      await clearGatewayConfig(gateway.id);
      setValues({});
      await load();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clear failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="mt-3 text-sm text-[var(--muted)]">Loading credentials…</p>;
  }

  if (!config) {
    return null;
  }

  return (
    <form onSubmit={handleSave} className="mt-3 w-full border-t border-[var(--border)] pt-3">
      <p className="text-xs text-[var(--muted)]">
        Credentials are stored encrypted in the database. Leave secret fields blank to keep the current value.
        {config.has_db_config ? " · saved in DB" : " · using .env only (save to store in DB)"}
      </p>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}

      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={sandbox}
          onChange={(e) => setSandbox(e.target.checked)}
        />
        Sandbox / test mode
      </label>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {config.fields.map((f) => (
          <label key={f.key} className="block text-sm">
            <span className="text-[var(--muted)]">{f.label}</span>
            <input
              type={f.secret ? "password" : "text"}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
              placeholder={f.set ? f.masked || "••••••••" : "Not set"}
              value={values[f.key] ?? ""}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, [f.key]: e.target.value }))
              }
              autoComplete="off"
            />
          </label>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save credentials"}
        </button>
        {config.has_db_config && (
          <button
            type="button"
            disabled={saving}
            onClick={handleClear}
            className="rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-400"
          >
            Clear from DB
          </button>
        )}
      </div>
    </form>
  );
}
