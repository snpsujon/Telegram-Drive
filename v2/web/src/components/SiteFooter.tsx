import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="shrink-0 border-t border-[var(--border)] bg-[var(--card)]/40 py-4">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-1 px-6 text-center text-xs text-[var(--muted)] sm:flex-row sm:gap-3">
        <p>
          Built by{" "}
          <Link
            href="https://snpsujon.me"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--accent)] hover:underline"
          >
            snpsujon
          </Link>
        </p>
        {/* <span className="hidden text-[var(--border)] sm:inline">·</span> */}
        {/* <Link
          href="https://snpsujon.me"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[var(--accent)]"
        >
          snpsujon.me
        </Link> */}
      </div>
    </footer>
  );
}
