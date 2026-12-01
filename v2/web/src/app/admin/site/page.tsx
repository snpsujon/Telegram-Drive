"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminSwitch } from "@/components/admin/AdminSwitch";
import {
  fetchSiteConfig,
  saveSiteConfig,
  uploadSiteAsset,
  uploadSiteDownload,
  type PlatformDownloadConfig,
  type SiteConfigField,
} from "@/lib/admin-api";

/** Always shown in admin UI (API also returns these in `fields`). */
const FIELD_SCHEMA: SiteConfigField[] = [
  { key: "site_name", label: "Site name", secret: false, set: false },
  { key: "tagline", label: "Tagline", secret: false, set: false },
  { key: "logo_url", label: "Logo URL", secret: false, set: false },
  { key: "favicon_url", label: "Favicon URL", secret: false, set: false },
  { key: "theme_color", label: "Theme color (hex)", secret: false, set: false },
  { key: "seo_title", label: "SEO title", secret: false, set: false },
  { key: "seo_description", label: "SEO description", secret: false, set: false },
  { key: "seo_keywords", label: "SEO keywords", secret: false, set: false },
  { key: "og_image_url", label: "Open Graph image URL", secret: false, set: false },
  {
    key: "ga_measurement_id",
    label: "Google Analytics measurement ID",
    secret: false,
    set: false,
  },
  { key: "recaptcha_site_key", label: "reCAPTCHA site key", secret: false, set: false },
  {
    key: "recaptcha_secret_key",
    label: "reCAPTCHA secret key",
    secret: true,
    set: false,
  },
];

const brandingKeys = ["site_name", "tagline", "logo_url", "favicon_url", "theme_color"];
const seoKeys = ["seo_title", "seo_description", "seo_keywords", "og_image_url"];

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

function mergeFields(apiFields: SiteConfigField[]): SiteConfigField[] {
  const byKey = new Map(apiFields.map((f) => [f.key, f]));
  return FIELD_SCHEMA.map((def) => {
    const fromApi = byKey.get(def.key);
    return fromApi ? { ...def, ...fromApi, label: fromApi.label || def.label } : def;
  });
}

function fieldByKey(fields: SiteConfigField[], key: string) {
  return fields.find((f) => f.key === key);
}

export default function AdminSitePage() {
  const [fields, setFields] = useState<SiteConfigField[]>(FIELD_SCHEMA);
  const [values, setValues] = useState<Record<string, string>>({});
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
    const merged = mergeFields(cfg.fields?.length ? cfg.fields : []);
    setFields(merged);
    setGaEnabled(cfg.ga_enabled);
    setRecaptchaEnabled(cfg.recaptcha_enabled);
    setDownloadsSectionEnabled(cfg.downloads_section_enabled ?? false);
    setDownloads({ ...emptyDownloads(), ...(cfg.downloads ?? {}) });
    const v: Record<string, string> = {};
    for (const f of merged) {
      if (!f.secret && f.masked) v[f.key] = f.masked;
      else v[f.key] = "";
    }
    setValues(v);
  }, []);

  useEffect(() => {
    load().catch((e) => {
      const msg = e instanceof Error ? e.message : "Load failed";
      if (msg.toLowerCase().includes("not found")) {
        setErr(
          "Site settings API not found — restart the API server (stop go run, then run again from v2/api) so new routes load."
        );
      } else {
        setErr(msg);
      }
    });
  }, [load]);

  async function save() {
    setErr(null);
    setMsg(null);
    try {
      await saveSiteConfig(
        values,
        gaEnabled,
        recaptchaEnabled,
        downloadsSectionEnabled,
        downloads
      );
      setMsg("Site settings saved.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function uploadApp(
    platform: "windows" | "mac" | "android" | "ios",
    file: File
  ) {
    setUploading(platform);
    setErr(null);
    try {
      const { url } = await uploadSiteDownload(platform, file);
      setDownloads((d) => ({
        ...d,
        [platform]: { ...d[platform], url, enabled: true },
      }));
      setMsg(`${platform} file uploaded. Click Save settings to apply.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  function patchDownload(
    platform: string,
    patch: Partial<PlatformDownloadConfig>
  ) {
    setDownloads((d) => ({
      ...d,
      [platform]: { ...d[platform], ...patch },
    }));
  }

  async function upload(kind: "logo" | "favicon" | "og", file: File) {
    setUploading(kind);
    setErr(null);
    try {
      const { url } = await uploadSiteAsset(kind, file);
      const key =
        kind === "logo" ? "logo_url" : kind === "favicon" ? "favicon_url" : "og_image_url";
      setValues((v) => ({ ...v, [key]: url }));
      setMsg(`${kind} uploaded. Click Save settings to apply.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  function renderField(key: string, extra?: { placeholder?: string; hint?: string }) {
    const f = fieldByKey(fields, key);
    if (!f) return null;
    return (
      <label key={key} className="block text-sm">
        <span className="flex items-center gap-2 text-[var(--muted)]">
          {f.label}
          {f.set && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
              saved
            </span>
          )}
        </span>
        <input
          type={f.secret ? "password" : "text"}
          value={values[key] ?? ""}
          onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
          placeholder={
            extra?.placeholder ??
            (f.secret ? "Enter new secret (leave blank to keep current)" : undefined)
          }
          className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
        />
        {extra?.hint && <span className="mt-1 block text-xs text-[var(--muted)]">{extra.hint}</span>}
      </label>
    );
  }

  function renderUpload(
    kind: "logo" | "favicon" | "og",
    label: string,
    previewUrl?: string
  ) {
    return (
      <div className="flex flex-wrap items-end gap-3">
        {previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt=""
            className="h-12 max-w-[120px] rounded border border-[var(--border)] object-contain"
          />
        )}
        <label className="cursor-pointer rounded border border-[var(--border)] px-3 py-2 text-xs hover:bg-[var(--background)]">
          {uploading === kind ? "Uploading…" : label}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
            className="hidden"
            disabled={!!uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(kind, f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    );
  }

  const gaConfigured = fieldByKey(fields, "ga_measurement_id")?.set;
  const recaptchaConfigured =
    fieldByKey(fields, "recaptcha_site_key")?.set &&
    fieldByKey(fields, "recaptcha_secret_key")?.set;

  return (
    <div className="w-full">
      <h1 className="text-2xl font-bold">Site settings</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Branding, SEO, Google Analytics, and reCAPTCHA for the public site and auth forms.
      </p>

      <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-xs text-[var(--muted)]">
        <strong className="text-[var(--foreground)]">Where keys are stored:</strong> PostgreSQL
        table <code className="rounded bg-[var(--card)] px-1">system_settings</code>, row{" "}
        <code className="rounded bg-[var(--card)] px-1">site_settings</code>. Values are{" "}
        <strong>encrypted</strong> with <code className="rounded bg-[var(--card)] px-1">SESSION_ENCRYPTION_KEY</code>{" "}
        from <code className="rounded bg-[var(--card)] px-1">v2/.env</code> — not in frontend env
        files. Edit below and click <strong>Save settings</strong>.
      </div>

      {err && <p className="mt-4 text-sm text-red-400">{err}</p>}
      {msg && <p className="mt-4 text-sm text-emerald-400">{msg}</p>}

      <section className="mt-8 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
        <h2 className="text-lg font-semibold">Branding</h2>
        <p className="text-xs text-[var(--muted)]">
          Logo and favicon can be URLs or uploaded files (served from the API).
        </p>
        {brandingKeys.map((k) => renderField(k))}
        <div className="space-y-2">
          <p className="text-xs text-[var(--muted)]">Logo preview / upload</p>
          {renderUpload("logo", "Upload logo", values.logo_url)}
        </div>
        <div className="space-y-2">
          <p className="text-xs text-[var(--muted)]">Favicon preview / upload</p>
          {renderUpload("favicon", "Upload favicon", values.favicon_url)}
        </div>
      </section>

      <section className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
        <h2 className="text-lg font-semibold">SEO</h2>
        {seoKeys.map((k) => renderField(k))}
        <div className="space-y-2">
          <p className="text-xs text-[var(--muted)]">Open Graph image</p>
          {renderUpload("og", "Upload OG image", values.og_image_url)}
        </div>
      </section>

      <section className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
        <h2 className="text-lg font-semibold">Google Analytics</h2>
        <p className="text-xs text-[var(--muted)]">
          Paste your Measurement ID, save, then turn on Active. Public site loads gtag when active.
        </p>
        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--background)] p-4">
          {renderField("ga_measurement_id", {
            placeholder: "G-XXXXXXXXXX",
            hint: "From Google Analytics → Admin → Data streams → Measurement ID",
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <p className="text-sm text-[var(--muted)]">
            {gaConfigured ? "Measurement ID saved" : "Add measurement ID above, then save"}
          </p>
          <AdminSwitch
            checked={gaEnabled}
            onCheckedChange={setGaEnabled}
            disabled={!gaConfigured && !values.ga_measurement_id?.trim()}
          />
        </div>
      </section>

      <section
        id="app-downloads"
        className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">App downloads</h2>
          <Link href="/admin/apps" className="text-xs font-medium text-[var(--accent)] hover:underline">
            Open App downloads page →
          </Link>
        </div>
        <p className="text-xs text-[var(--muted)]">
          Shown on the home page when enabled. Upload installers (max 200 MiB) or paste
          external URLs (GitHub Releases, Play Store, App Store). Disable a platform to hide
          it from the public site.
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

      <section className="mt-6 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
        <h2 className="text-lg font-semibold">reCAPTCHA</h2>
        <p className="text-xs text-[var(--muted)]">
          v2 checkbox keys from{" "}
          <a
            href="https://www.google.com/recaptcha/admin"
            className="text-[var(--accent)]"
            target="_blank"
            rel="noreferrer"
          >
            Google reCAPTCHA admin
          </a>
          . Site key is public; secret stays on the server only.
        </p>
        <div className="space-y-4 rounded-lg border border-dashed border-[var(--border)] bg-[var(--background)] p-4">
          {renderField("recaptcha_site_key", { placeholder: "6Lc..." })}
          {renderField("recaptcha_secret_key")}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <p className="text-sm text-[var(--muted)]">
            {recaptchaConfigured
              ? "Site + secret keys saved"
              : "Enter both keys above, save, then enable"}
          </p>
          <AdminSwitch
            checked={recaptchaEnabled}
            onCheckedChange={setRecaptchaEnabled}
            disabled={
              !recaptchaConfigured &&
              (!values.recaptcha_site_key?.trim() || !values.recaptcha_secret_key?.trim())
            }
          />
        </div>
      </section>

      <button
        type="button"
        onClick={save}
        className="mt-8 rounded bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white"
      >
        Save settings
      </button>
    </div>
  );
}
