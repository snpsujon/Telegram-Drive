import Link from "next/link";

export default function BillingSuccessPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-xl font-bold">Payment completed</h1>
      <p className="text-[var(--muted)]">If your plan does not update immediately, webhooks are not wired yet (Step 11).</p>
      <Link href="/dashboard" className="text-[var(--accent)] hover:underline">
        Back to dashboard
      </Link>
    </main>
  );
}
