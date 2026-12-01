"use client";

import { useEffect, useState } from "react";
import {
  Apple,
  Download,
  Laptop,
  Smartphone,
} from "lucide-react";
import {
  fetchPublicSiteConfigClient,
  type PublicDownload,
  type PublicSiteConfig,
} from "@/lib/site-config";

const platformIcon: Record<string, typeof Laptop> = {
  windows: Laptop,
  mac: Apple,
  android: Smartphone,
  ios: Apple,
};

type Props = {
  /** SSR config — must match the first client render. */
  initial?: Pick<PublicSiteConfig, "downloads_section_enabled" | "downloads">;
};

function hasDownloads(
  cfg?: Pick<PublicSiteConfig, "downloads_section_enabled" | "downloads">
): boolean {
  return !!(
    cfg?.downloads_section_enabled && (cfg.downloads?.length ?? 0) > 0
  );
}

export function DownloadSection({ initial }: Props) {
  const serverHasDownloads = hasDownloads(initial);
  const [clientDownloads, setClientDownloads] = useState<PublicDownload[] | null>(
    null
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (serverHasDownloads) return;
    fetchPublicSiteConfigClient().then((c) => {
      if (hasDownloads(c)) {
        setClientDownloads(c.downloads ?? []);
      }
    });
  }, [serverHasDownloads]);

  const active = serverHasDownloads ? initial!.downloads! : clientDownloads;
  const show = serverHasDownloads || (mounted && (clientDownloads?.length ?? 0) > 0);

  if (!show || !active?.length) return null;

  return (
    <section id="downloads" className="border-t border-[var(--border)]/60 py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight">Get the apps</h2>
          <p className="mt-3 text-[var(--muted)]">
            Use Telegram Drive in your browser, or install the desktop and mobile apps.
          </p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {active.map((item) => (
            <DownloadCard key={item.platform} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}

function DownloadCard({ item }: { item: PublicDownload }) {
  const Icon = platformIcon[item.platform] ?? Download;
  const isStoreLink =
    item.platform === "ios" ||
    item.url.includes("apps.apple.com") ||
    item.url.includes("play.google.com");

  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--card)]/80 p-6 text-center transition hover:border-[var(--accent)]/50 hover:shadow-lg hover:shadow-[var(--accent)]/10"
    >
      <span className="inline-flex rounded-xl bg-[var(--accent)]/10 p-3 text-[var(--accent)] transition group-hover:bg-[var(--accent)]/20">
        <Icon className="h-6 w-6" strokeWidth={1.8} />
      </span>
      <h3 className="mt-4 font-semibold">{item.label}</h3>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--accent)]">
        <Download className="h-4 w-4" />
        {isStoreLink ? "Open store" : "Download"}
      </p>
    </a>
  );
}
