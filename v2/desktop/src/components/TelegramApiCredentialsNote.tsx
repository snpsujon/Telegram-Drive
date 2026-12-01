import { openInBrowser } from "../lib/open-external";
import { isMobileUi } from "../lib/platform";

const TELEGRAM_APPS_URL = "https://my.telegram.org/apps";

type Props = {
  compact?: boolean;
};

function MyTelegramLink({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => void openInBrowser(TELEGRAM_APPS_URL)}
      className="text-[var(--accent)] hover:underline"
    >
      {children}
    </button>
  );
}

export function TelegramApiCredentialsNote({ compact }: Props) {
  const mobile = compact ?? isMobileUi();
  const link = <MyTelegramLink>my.telegram.org</MyTelegramLink>;

  if (mobile) {
    return (
      <div className="rounded-md border border-[var(--border)]/80 bg-[var(--background)] px-2.5 py-2 text-[10px] leading-snug text-[var(--muted)]">
        <p className="font-medium text-[var(--foreground)]">Where to get API ID &amp; API Hash</p>
        <ol className="mt-1 list-inside list-decimal space-y-0.5">
          <li>
            Open {link} in your browser and sign in with your Telegram phone number.
          </li>
          <li>
            Go to <span className="text-[var(--foreground)]">API development tools</span> → create
            an app (any title/short name).
          </li>
          <li>
            Copy <span className="text-[var(--foreground)]">App api_id</span> and{" "}
            <span className="text-[var(--foreground)]">App api_hash</span> below.
          </li>
        </ol>
        <button
          type="button"
          onClick={() => void openInBrowser(TELEGRAM_APPS_URL)}
          className="touch-target mt-2 w-full rounded-lg border border-[var(--border)] py-2 text-[10px] font-medium text-[var(--accent)]"
        >
          Open my.telegram.org
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--background)]/60 p-4 text-sm text-[var(--muted)]">
      <p className="font-medium text-[var(--foreground)]">How to get API ID and API Hash</p>
      <ol className="mt-2 list-inside list-decimal space-y-1">
        <li>Visit {link} and log in with the same phone number you use in Telegram.</li>
        <li>
          Open <strong className="text-[var(--foreground)]">API development tools</strong> and
          register an application if prompted.
        </li>
        <li>
          Copy <strong className="text-[var(--foreground)]">App api_id</strong> and{" "}
          <strong className="text-[var(--foreground)]">App api_hash</strong> into the fields below.
        </li>
      </ol>
      <p className="mt-3 text-xs">
        These are MTProto user API credentials from Telegram—not a BotFather bot token.
      </p>
    </div>
  );
}
