"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminSwitch } from "@/components/admin/AdminSwitch";
import {
  fetchSiteConfig,
  saveSiteConfig,
  uploadSiteDownload,
  type PlatformDownloadConfig,
} from "@/lib/admin-api";

const DOWNLOAD_PLATFORMS = [
  {
    id: "windows" as const,
    label: "Windows (desktop)",
    upload: true,
    accept: ".exe,.msi,.zip,application/vnd.microsoft.portable-executable",
    hint: "Upload installer or paste a direct download URL",
  },
  {
    id: "mac" as const,
    label: "macOS",
    upload: true,
    accept: ".dmg,.zip",
    hint: "Upload DMG/ZIP or paste a download URL",
  },
  {
    id: "android" as const,
    label: "Android",
    upload: true,
    accept: ".apk,application/vnd.android.package-archive",
    hint: "Upload APK or paste Play Store / direct link",
  },
  {
    id: "ios" as const,
    label: "iOS",
    upload: false,
    accept: "",
    hint: "App Store or TestFlight URL only (no file upload)",
  },
];

const emptyDownloads = (): Record<string, PlatformDownloadConfig> => ({
  windows: { enabled: false, url: "", label: "" },
  mac: { enabled: false, url: "", label: "" },
  android: { enabled: false, url: "", label: "" },
  ios: { enabled: false, url: "", label: "" },
});

type Props = {
  /** Hide page title when embedded in Site & SEO */
  embedded?: boolean;
};

export function AdminAppDownloadsPanel({ embedded = false }: Props) {
  const [fieldsSnapshot, setFieldsSnapshot] = useState<Record<string, string>>({});
  const [gaEnabled, setGaEnabled] = useState(false);
  const [recaptchaEnabled, setRecaptchaEnabled] = useState(false);
  const [downloadsSectionEnabled, setDownloadsSectionEnabled] = useState(false);
  const [downloads, setDownloads] =
    useState<Record<string, PlatformDownloadConfig>>(emptyDownloads);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  const load = useCallback(async () => {
    const cfg = await fetchSiteConfig();
    setGaEnabled(cfg.ga_enabled);
    setRecaptchaEnabled(cfg.recaptcha_enabled);
    setDownloadsSectionEnabled(cfg.downloads_section_enabled ?? false);
    setDownloads({ ...emptyDownloads(), ...(cfg.downloads ?? {}) });
    const v: Record<string, string> = {};
    for (const f of cfg.fields ?? []) {
      if (!f.secret && f.masked) v[f.key] = f.masked;
    }
    setFieldsSnapshot(v);
  }, []);

  useEffect(() => {
    load().catch((e) => {
      const message = e instanceof Error ? e.message : "Load failed";
      if (message.toLowerCase().includes("not found")) {
        setErr(
          "App downloads API not found — restart the API server so new routes load."
        );
      } else {
        setErr(message);
      }
    });
  }, [load]);

  async function save() {
    setErr(null);
    setMsg(null);
    try {
      await saveSiteConfig(
        fieldsSnapshot,
        gaEnabled,
        recaptchaEnabled,
        downloadsSectionEnabled,
        downloads
      );
      setMsg("App download settings saved.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function uploadApp(platform: "windows" | "mac" | "android" | "ios", file: File) {
    setUploading(platform);
    setErr(null);
    try {
      const { url } = await uploadSiteDownload(platform, file);
      setDownloads((d) => ({
        ...d,
        [platform]: { ...d[platform], url, enabled: true },
      }));
      setMsg(`${platform} file uploaded. Click Save to publish on the home page.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  function patchDownload(platform: string, patch: Partial<PlatformDownloadConfig>) {
    setDownloads((d) => ({
      ...d,
      [platform]: { ...d[platform], ...patch },
    }));
  }

  return (
    <div className="w-full">
      {!embedded && (
        <>
          <h1 className="text-2xl font-bold">App downloads</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Upload desktop and mobile apps, or link to store pages. Controls the download
            section on the public home page.
          </p>
        </>
      )}

      {err && <p className="mt-4 text-sm text-red-400">{err}</p>}
      {msg && <p className="mt-4 text-sm text-emerald-400">{msg}</p>}

      <section
        id="app-downloads"
        className={`space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 ${
          embedded ? "mt-6" : "mt-8"
        }`}
      >
        {embedded && <h2 className="text-lg font-semibold">App downloads</h2>}
        <p className="text-xs text-[var(--muted)]">
          Shown on the home page when enabled. Upload installers (max 200 MiB) or paste
          external URLs (GitHub Releases, Play Store, App Store). Turn off a platform to
          hide it from visitors.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <p className="text-sm text-[var(--muted)]">Show downloads section on home page</p>
          <AdminSwitch
            checked={downloadsSectionEnabled}
            onCheckedChange={setDownloadsSectionEnabled}
          />
        </div>
        <div className="space-y-6">
          {DOWNLOAD_PLATFORMS.map((p) => {
            const row = downloads[p.id] ?? { enabled: false, url: "", label: "" };
            const hasUrl = !!row.url?.trim();
            return (
              <div
                key={p.id}
                className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--background)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-medium">{p.label}</h3>
                  <AdminSwitch
                    checked={row.enabled}
                    onCheckedChange={(enabled) => patchDownload(p.id, { enabled })}
                    disabled={!hasUrl}
                  />
                </div>
                <p className="mt-1 text-xs text-[var(--muted)]">{p.hint}</p>
                <label className="mt-3 block text-sm">
                  <span className="text-[var(--muted)]">Download URL</span>
                  <input
                    type="url"
                    value={row.url ?? ""}
                    onChange={(e) => patchDownload(p.id, { url: e.target.value })}
                    placeholder="https://…"
                    className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--card)] px-3 py-2"
                  />
                </label>
                <label className="mt-3 block text-sm">
                  <span className="text-[var(--muted)]">Button label (optional)</span>
                  <input
                    type="text"
                    value={row.label ?? ""}
                    onChange={(e) => patchDownload(p.id, { label: e.target.value })}
                    placeholder={p.label}
                    className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--card)] px-3 py-2"
                  />
                </label>
                {p.upload && (
                  <label className="mt-3 inline-block cursor-pointer rounded border border-[var(--border)] px-3 py-2 text-xs hover:bg-[var(--card)]">
                    {uploading === p.id ? "Uploading…" : `Upload ${p.label} file`}
                    <input
                      type="file"
                      accept={p.accept}
                      className="hidden"
                      disabled={!!uploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadApp(p.id, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
                {!hasUrl && (
                  <p className="mt-2 text-xs text-amber-400/90">
                    Add a URL or upload a file before enabling this platform.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <button
        type="button"
        onClick={() => void save()}
        className="mt-8 rounded bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white"
      >
        Save app downloads
      </button>
    </div>
  );
}
