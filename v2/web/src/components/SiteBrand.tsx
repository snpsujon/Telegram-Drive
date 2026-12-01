"use client";

import Link from "next/link";
import { HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchPublicSiteConfigClient, type PublicSiteConfig } from "@/lib/site-config";

export const BRAND = "VaultGram";

type Props = {
  className?: string;
  iconClassName?: string;
  nameClassName?: string;
};

export function SiteBrand({
  className = "group flex items-center gap-2.5",
  iconClassName = "flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--accent)] to-cyan-400 text-white shadow-lg shadow-[var(--accent)]/25",
  nameClassName = "text-lg font-bold tracking-tight",
}: Props) {
  const [cfg, setCfg] = useState<PublicSiteConfig | null>(null);

  useEffect(() => {
    fetchPublicSiteConfigClient().then(setCfg);
  }, []);

  const name = cfg?.site_name || BRAND;

  return (
    <Link href="/" className={className}>
      {cfg?.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cfg.logo_url}
          alt={name}
          className="h-9 w-auto max-w-[140px] object-contain"
        />
      ) : (
        <span className={iconClassName}>
          <HardDrive className="h-5 w-5" strokeWidth={2.2} />
        </span>
      )}
      <span className={nameClassName}>{name}</span>
    </Link>
  );
}
