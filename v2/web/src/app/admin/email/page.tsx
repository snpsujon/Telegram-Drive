"use client";



import { useCallback, useEffect, useState } from "react";

import {

  fetchEmailVerificationSettings,

  fetchSMTPConfig,

  saveSMTPConfig,

  setEmailVerificationEnabled,

  setSMTPEnabled,

  testSMTP,

  type SMTPConfigField,

} from "@/lib/admin-api";
import { AdminSwitch } from "@/components/admin/AdminSwitch";

export default function AdminEmailPage() {

  const [fields, setFields] = useState<SMTPConfigField[]>([]);

  const [values, setValues] = useState<Record<string, string>>({});

  const [configured, setConfigured] = useState(false);

  const [smtpEnabled, setSmtpEnabled] = useState(false);

  const [verifyEnabled, setVerifyEnabled] = useState(true);

  const [testTo, setTestTo] = useState("");

  const [msg, setMsg] = useState<string | null>(null);

  const [err, setErr] = useState<string | null>(null);



  const load = useCallback(async () => {

    setErr(null);

    const [cfg, verify] = await Promise.all([

      fetchSMTPConfig(),

      fetchEmailVerificationSettings(),

    ]);

    setFields(cfg.fields);

    setConfigured(cfg.configured);

    setSmtpEnabled(cfg.enabled);

    setVerifyEnabled(verify.enabled);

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

      await saveSMTPConfig(values);

      setMsg("SMTP settings saved.");

      await load();

    } catch (e) {

      setErr(e instanceof Error ? e.message : "Save failed");

    }

  }



  async function sendTest() {

    setErr(null);

    try {

      await testSMTP(testTo);

      setMsg("Test email sent.");

    } catch (e) {

      setErr(e instanceof Error ? e.message : "Test failed");

    }

  }



  async function toggleSMTP(checked: boolean) {

    setErr(null);

    try {

      await setSMTPEnabled(checked);

      setSmtpEnabled(checked);

      setMsg(checked ? "Outbound email activated." : "Outbound email deactivated.");

    } catch (e) {

      setErr(e instanceof Error ? e.message : "Could not update SMTP status");

    }

  }



  async function toggleVerify(checked: boolean) {

    setErr(null);

    try {

      await setEmailVerificationEnabled(checked);

      setVerifyEnabled(checked);

      setMsg(

        checked

          ? "New users must verify email before sign-in."

          : "Email verification disabled — new accounts are verified immediately."

      );

    } catch (e) {

      setErr(e instanceof Error ? e.message : "Could not update verification setting");

    }

  }



  return (

    <div>

      <h1 className="text-2xl font-bold">Email &amp; verification</h1>

      <p className="mt-1 text-sm text-[var(--muted)]">

        SMTP sends verification, password reset, and team invites. Turn each feature on only when

        ready.

      </p>

      {err && <p className="mt-4 text-sm text-red-400">{err}</p>}

      {msg && <p className="mt-4 text-sm text-emerald-400">{msg}</p>}



      <div className="mt-6 space-y-3">

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">

          <div>

            <p className="text-sm font-medium">Outbound email (SMTP)</p>

            <p className="text-xs text-[var(--muted)]">

              {configured ? "SMTP configured" : "Not configured"}

            </p>

          </div>

          <AdminSwitch
            checked={smtpEnabled}
            disabled={!configured}
            onCheckedChange={toggleSMTP}
          />

        </div>



        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">

          <div>

            <p className="text-sm font-medium">Require email verification</p>

            <p className="text-xs text-[var(--muted)]">

              When off, new registrations skip verification and can sign in immediately.

            </p>

          </div>

          <AdminSwitch checked={verifyEnabled} onCheckedChange={toggleVerify} />

        </div>

      </div>



      <div className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">

        <h2 className="text-sm font-semibold">SMTP credentials</h2>

        {fields.map((f) => (

          <label key={f.key} className="block text-sm">

            <span className="text-[var(--muted)]">

              {f.label}

              {f.secret && f.set ? " (leave blank to keep)" : ""}

            </span>

            <input

              type={f.secret ? "password" : "text"}

              placeholder={f.secret && f.set ? f.masked : ""}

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

          Save SMTP

        </button>

        <div className="border-t border-[var(--border)] pt-4">

          <label className="block text-sm">

            <span className="text-[var(--muted)]">Send test to</span>

            <input

              type="email"

              value={testTo}

              onChange={(e) => setTestTo(e.target.value)}

              className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2"

            />

          </label>

          <button

            type="button"

            onClick={sendTest}

            className="mt-2 rounded border border-[var(--border)] px-3 py-1 text-sm"

          >

            Send test

          </button>

          <p className="mt-2 text-xs text-[var(--muted)]">

            Test works when SMTP is configured (even if outbound email is not active yet).

          </p>

        </div>

      </div>

    </div>

  );

}

