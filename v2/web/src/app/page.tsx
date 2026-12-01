import { LandingPage } from "@/components/marketing/LandingPage";
import { LandingFooter } from "@/components/marketing/LandingFooter";
import { fetchPublicSiteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const site = await fetchPublicSiteConfig();
  const year = new Date().getFullYear();
  return (
    <LandingPage
      downloadInitial={{
        downloads_section_enabled: site.downloads_section_enabled,
        downloads: site.downloads,
      }}
    >
      <LandingFooter year={year} siteName={site.site_name} />
    </LandingPage>
  );
}
