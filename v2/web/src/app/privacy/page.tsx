import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl p-8 prose prose-invert">
      <Link href="/dashboard" className="text-[var(--accent)] no-underline hover:underline">
        ← Back
      </Link>
      <h1 className="mt-6 text-3xl font-bold">Privacy &amp; security</h1>
      <p className="text-[var(--muted)]">Last updated: May 2026</p>

      <h2 className="mt-8 text-xl font-semibold">What we store</h2>
      <ul className="list-disc pl-6 text-[var(--muted)]">
        <li>Your app account (email, password hash, plan, usage counters).</li>
        <li>
          Per linked Telegram account: label, API ID/hash (encrypted), and an encrypted MTProto session
          so we can access your Telegram files on your behalf.
        </li>
        <li>Payment and audit records for billing and admin operations.</li>
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Your Telegram credentials</h2>
      <p className="text-[var(--muted)]">
        You provide API ID and API Hash from{" "}
        <a href="https://my.telegram.org/apps" className="text-[var(--accent)]">
          my.telegram.org
        </a>
        . These are stored encrypted. We do not sell your data.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Sessions &amp; control</h2>
      <p className="text-[var(--muted)]">
        You can sign out, revoke refresh sessions from Account settings, and unlink Telegram accounts
        at any time. Unlinking deletes the stored Telegram session for that account.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Incidents</h2>
      <p className="text-[var(--muted)]">
        If you suspect unauthorized access, change your app password, revoke all sessions, unlink
        affected Telegram accounts, and rotate your Telegram API credentials at my.telegram.org.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Contact</h2>
      <p className="text-[var(--muted)]">
        For privacy requests (access/delete), contact your platform operator. Self-hosted deployments
        may use a different policy.
      </p>
    </main>
  );
}
