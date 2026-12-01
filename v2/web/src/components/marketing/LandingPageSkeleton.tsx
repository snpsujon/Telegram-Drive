/** Placeholder while the client-only landing page loads (avoids SSR hydration mismatches). */
export function LandingPageSkeleton() {
  return (
    <div
      className="min-h-screen bg-[var(--background)]"
      aria-busy="true"
      aria-label="Loading"
    />
  );
}
