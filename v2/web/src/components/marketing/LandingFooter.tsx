import Link from "next/link";
import { LandingFooterActions } from "./LandingFooterActions";

type Props = {
  year: number;
  siteName: string;
};

/** Server-rendered landing footer (static text — no hydration issues). */
export function LandingFooter({ year, siteName }: Props) {
  return (
    <footer className="border-t border-[var(--border)] py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-sm text-[var(--muted)] sm:flex-row">
        <p className="text-center sm:text-left">
          © {year} {siteName} · Telegram Drive v2 ·{" "}
          <a
            href="https://snpsujon.me"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent)] hover:underline"
          >
            snpsujon
          </a>
        </p>
        <LandingFooterActions />
      </div>
    </footer>
  );
}
