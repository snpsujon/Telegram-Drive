import type { Metadata } from "next";
import "./globals.css";
import { RuntimeConfigScript } from "@/components/RuntimeConfigScript";
import { PwaRegister } from "@/components/PwaRegister";
import { ConditionalSiteFooter } from "@/components/ConditionalSiteFooter";
import { SiteHead } from "@/components/SiteHead";
import { fetchPublicSiteConfig } from "@/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await fetchPublicSiteConfig();
  const title =
    cfg.seo_title ||
    `${cfg.site_name} — Telegram storage that feels like a drive`;
  const description =
    cfg.seo_description ||
    cfg.tagline ||
    `${cfg.site_name} turns your Telegram accounts into a web drive. Browse, upload, preview, and manage files from any browser.`;
  return {
    title: {
      default: title,
      template: `%s · ${cfg.site_name}`,
    },
    description,
    keywords: cfg.seo_keywords || undefined,
    manifest: "/manifest.json",
    openGraph: cfg.og_image_url
      ? { images: [{ url: cfg.og_image_url }] }
      : undefined,
    icons: cfg.favicon_url ? { icon: cfg.favicon_url } : undefined,
    themeColor: cfg.theme_color || undefined,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="flex min-h-screen flex-col antialiased"
        suppressHydrationWarning
      >
        <RuntimeConfigScript />
        <PwaRegister />
        <SiteHead />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        <ConditionalSiteFooter />
      </body>
    </html>
  );
}
