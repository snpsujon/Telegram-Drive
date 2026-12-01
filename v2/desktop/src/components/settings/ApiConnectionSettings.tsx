import { FormEvent, useCallback, useEffect, useState } from "react";
import { getApiUrl } from "@tgdrive/client/api-url";
import {
  getApiUrlHints,
  getApiUrlPlaceholder,
  probeApiHealth,
  type ApiHealthResult,
} from "../../lib/api-connection";
import {
  loadApiUrlOverride,
  saveApiUrlOverride,
} from "../../lib/settings-store";
import { SettingsSection } from "./SettingsSection";

export function ApiConnectionSettings() {
  const [apiUrl, setApiUrl] = useState("");
  const [saved, setSaved] = useState(false);
  const [health, setHealth] = useState<ApiHealthResult | null>(null);
  const [probing, setProbing] = useState(false);

  const runProbe = useCallback(async (url?: string) => {
    setProbing(true);
    try {
      const result = await probeApiHealth(url?.trim() || undefined);
      setHealth(result);
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    void loadApiUrlOverride().then((stored) => {
      const fallback = import.meta.env.VITE_API_URL || getApiUrlPlaceholder();
      setApiUrl(stored || fallback);
    });
  }, []);

  useEffect(() => {
    if (!apiUrl) return;
    const t = window.setTimeout(() => void runProbe(apiUrl), 400);
    return () => window.clearTimeout(t);
  }, [apiUrl, runProbe]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    await saveApiUrlOverride(apiUrl);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    await runProbe(apiUrl);
  }

  async function resetDefault() {
    const fallback = import.meta.env.VITE_API_URL || getApiUrlPlaceholder();
    setApiUrl(fallback);
    await saveApiUrlOverride("");
    await runProbe(fallback);
  }

  return (
    <SettingsSection
      title="API connection"
      description={`Active API: ${getApiUrl()}`}
    >
      <ul className="mb-4 list-inside list-disc space-y-1 text-xs text-[var(--muted)]">
        {getApiUrlHints().map((hint) => (
          <li key={hint}>{hint}</li>
        ))}
      </ul>
      <form onSubmit={submit}>
        <label className="mb-4 block text-sm">
          <span className="mb-1 block text-[var(--muted)]">API URL</span>
          <input
            type="url"
            required
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder={getApiUrlPlaceholder()}
            className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => void resetDefault()}
            className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--muted)]"
          >
            Use build default
          </button>
          <button
            type="button"
            disabled={probing}
            onClick={() => void runProbe(apiUrl)}
            className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--muted)] disabled:opacity-50"
          >
            {probing ? "Testing…" : "Test connection"}
          </button>
        </div>
        {saved && (
          <p className="mt-4 text-sm text-emerald-400">Settings saved.</p>
        )}
      </form>
      {health && (
        <p
          className={`mt-4 text-sm ${health.ok ? "text-emerald-400" : "text-red-400"}`}
          role="status"
        >
          {health.message}
        </p>
      )}
    </SettingsSection>
  );
}
