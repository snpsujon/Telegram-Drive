"use client";

import { useEffect, useState } from "react";
import { fetchPublicSiteConfigClient, type PublicSiteConfig } from "@/lib/site-config";

export function SiteHead() {
  const [cfg, setCfg] = useState<PublicSiteConfig | null>(null);

  useEffect(() => {
    fetchPublicSiteConfigClient().then(setCfg);
  }, []);

  useEffect(() => {
    if (!cfg?.favicon_url) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = cfg.favicon_url;
  }, [cfg?.favicon_url]);

  useEffect(() => {
    if (!cfg?.theme_color) return;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = cfg.theme_color;
  }, [cfg?.theme_color]);

  useEffect(() => {
    if (!cfg?.ga_enabled || !cfg.ga_measurement_id) return;
    const id = cfg.ga_measurement_id;
    if (document.getElementById("ga-script")) return;

    const s1 = document.createElement("script");
    s1.id = "ga-script";
    s1.async = true;
    s1.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(s1);

    const s2 = document.createElement("script");
    s2.id = "ga-inline";
    s2.textContent = `
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', '${id.replace(/'/g, "")}');
    `;
    document.head.appendChild(s2);
  }, [cfg?.ga_enabled, cfg?.ga_measurement_id]);

  return null;
}
