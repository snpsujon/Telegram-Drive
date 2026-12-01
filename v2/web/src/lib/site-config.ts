import { getApiUrl, getServerApiUrl } from "@/lib/api-url";

export type PublicDownload = {
  platform: string;
  label: string;
  url: string;
};

export type PublicSiteConfig = {
  site_name: string;
  tagline?: string;
  logo_url?: string;
  favicon_url?: string;
  theme_color?: string;
  seo_title?: string;
  seo_description?: string;
  seo_keywords?: string;
  og_image_url?: string;
  ga_enabled: boolean;
  ga_measurement_id?: string;
  recaptcha_enabled: boolean;
  recaptcha_site_key?: string;
  downloads_section_enabled?: boolean;
  downloads?: PublicDownload[];
};

const defaults: PublicSiteConfig = {
  site_name: "VaultGram",
  ga_enabled: false,
  recaptcha_enabled: false,
  downloads_section_enabled: false,
  downloads: [],
};

export async function fetchPublicSiteConfig(): Promise<PublicSiteConfig> {
  try {
    const res = await fetch(`${getServerApiUrl()}/site/config`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return defaults;
    return { ...defaults, ...(await res.json()) };
  } catch {
    return defaults;
  }
}

export async function fetchPublicSiteConfigClient(): Promise<PublicSiteConfig> {
  try {
    const res = await fetch(`${getApiUrl()}/site/config`);
    if (!res.ok) return defaults;
    return { ...defaults, ...(await res.json()) };
  } catch {
    return defaults;
  }
}
