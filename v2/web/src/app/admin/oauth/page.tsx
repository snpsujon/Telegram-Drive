"use client";



import { useCallback, useEffect, useState } from "react";

import {

  fetchGoogleOAuthConfig,

  saveGoogleOAuthConfig,

  setGoogleOAuthEnabled,

  type SMTPConfigField,

} from "@/lib/admin-api";
import { AdminSwitch } from "@/components/admin/AdminSwitch";

export default function AdminOAuthPage() {

  const [fields, setFields] = useState<SMTPConfigField[]>([]);

  const [values, setValues] = useState<Record<string, string>>({});

  const [configured, setConfigured] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [redirectUri, setRedirectUri] = useState<string | null>(null);

  const [msg, setMsg] = useState<string | null>(null);

  const [err, setErr] = useState<string | null>(null);



  const load = useCallback(async () => {

    const cfg = await fetchGoogleOAuthConfig();

    setFields(cfg.fields);

    setConfigured(cfg.configured);

    setEnabled(cfg.enabled);
    setRedirectUri(cfg.redirect_uri ?? null);

    const v: Record<string, string> = {};

    for (const f of cfg.fields) {

      if (!f.secret && f.masked) v[f.key] = f.masked;

    }

    setValues(v);

  }, []);



  useEffect(() => {

    load().catch((e) => setErr(e instanceof Error ? e.message : "Load failed"));

  }, [load]);



  async function save() {

    setErr(null);

    setMsg(null);

    try {

      await saveGoogleOAuthConfig(values);

      setMsg("Google OAuth credentials saved.");

      await load();

    } catch (e) {

      setErr(e instanceof Error ? e.message : "Save failed");

    }

  }



  async function toggleActive(checked: boolean) {

    setErr(null);

    try {

      await setGoogleOAuthEnabled(checked);

      setEnabled(checked);

      setMsg(checked ? "Google sign-in activated." : "Google sign-in deactivated.");

    } catch (e) {

      setErr(e instanceof Error ? e.message : "Could not update status");

    }

  }



  return (

    <div>

      <h1 className="text-2xl font-bold">Google OAuth</h1>

      <p className="mt-1 text-sm text-[var(--muted)]">

        Manage Google credentials and turn sign-in on or off. Users only see the Google button when

        credentials are saved and this provider is active.

      </p>

      {err && <p className="mt-4 text-sm text-red-400">{err}</p>}

      {msg && <p className="mt-4 text-sm text-emerald-400">{msg}</p>}



      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">

        <div>

          <p className="text-sm font-medium">Google sign-in</p>

          <p className="text-xs text-[var(--muted)]">

            {configured ? "Credentials configured" : "Not configured — add Client ID and secret below"}

          </p>

        </div>

        <AdminSwitch
          checked={enabled}
          disabled={!configured}
          onCheckedChange={toggleActive}
        />

      </div>



      <div className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">

        {fields.map((f) => (

          <label key={f.key} className="block text-sm">

            <span className="text-[var(--muted)]">{f.label}</span>

            <input

              type={f.secret ? "password" : "text"}

              value={values[f.key] ?? ""}

              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}

              className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2"

            />

          </label>

        ))}

        <button

          type="button"

          onClick={save}

          className="rounded bg-[var(--accent)] px-4 py-2 text-sm text-white"

        >

          Save credentials

        </button>

      </div>



      <p className="mt-4 text-xs text-[var(--muted)]">

        Create credentials in{" "}

        <a

          href="https://console.cloud.google.com/apis/credentials"

          className="text-[var(--accent)]"

          target="_blank"

          rel="noreferrer"

        >

          Google Cloud Console

        </a>

        . Add this <strong>exact</strong> authorized redirect URI (localhost and 127.0.0.1 are different):{" "}
        <code className="rounded bg-[var(--background)] px-1">
          {redirectUri ?? "http://localhost:8080/auth/google/callback"}
        </code>
        . Set <code className="rounded bg-[var(--background)] px-1">API_PUBLIC_URL</code> in{" "}
        <code className="rounded bg-[var(--background)] px-1">v2/.env</code> if you need a different host.

      </p>

    </div>

  );

}

