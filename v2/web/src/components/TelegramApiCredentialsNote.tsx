type Props = {
  /** Tighter copy for the dashboard sidebar */
  compact?: boolean;
};

export function TelegramApiCredentialsNote({ compact }: Props) {
  const link = (
    <a
      href="https://my.telegram.org/apps"
      target="_blank"
      rel="noopener noreferrer"
      className="text-[var(--accent)] hover:underline"
    >
      my.telegram.org
    </a>
  );

  if (compact) {
    return (
      <div className="rounded-md border border-[var(--border)]/80 bg-[var(--background)] px-2.5 py-2 text-[10px] leading-snug text-[var(--muted)]">
        <p className="font-medium text-[var(--foreground)]">Where to get API ID &amp; API Hash</p>
        <ol className="mt-1 list-inside list-decimal space-y-0.5">
          <li>
            Open {link} and sign in with your Telegram phone number.
          </li>
          <li>
            Go to <span className="text-[var(--foreground)]">API development tools</span> → create
            an app (any title/short name).
          </li>
          <li>
            Copy <span className="text-[var(--foreground)]">App api_id</span> (number) and{" "}
            <span className="text-[var(--foreground)]">App api_hash</span> into the fields below.
          </li>
        </ol>
        <p className="mt-1.5 text-[var(--muted)]">
          Use your user API credentials, not a BotFather bot token.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--background)]/60 p-4 text-sm text-[var(--muted)]">
      <p className="font-medium text-[var(--foreground)]">How to get API ID and API Hash</p>
      <ol className="mt-2 list-inside list-decimal space-y-1">
        <li>
          Visit {link} and log in with the same phone number you use in Telegram.
        </li>
        <li>
          Open <strong className="text-[var(--foreground)]">API development tools</strong>. If
          prompted, register a new application (name and short name can be anything, e.g.
          &quot;My Drive&quot; / &quot;mydrive&quot;).
        </li>
        <li>
          On the app page, copy <strong className="text-[var(--foreground)]">App api_id</strong>{" "}
          into <strong>API ID</strong> and <strong className="text-[var(--foreground)]">App
          api_hash</strong> into <strong>API Hash</strong>.
        </li>
        <li>
          Click <strong>Save &amp; link</strong>, then complete phone verification in the link
          wizard.
        </li>
      </ol>
      <p className="mt-3 text-xs">
        These are MTProto user API credentials from Telegram—not a BotFather bot token. Each
        Telegram account you add can use the same app credentials or separate apps.
      </p>
    </div>
  );
}
