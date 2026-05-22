"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  FolderTree,
  HardDrive,
  Layers,
  Lock,
  Sparkles,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { fetchMe } from "@/lib/api";
import type { AuthUser } from "@/lib/auth";
import { isLoggedIn } from "@/lib/auth";
import { BRAND, MarketingHeader } from "@/components/marketing/MarketingHeader";
import { PricingCards } from "@/components/marketing/PricingCards";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8080";

const TAGLINE = "Telegram storage that feels like a real drive.";

const features = [
  {
    icon: Layers,
    title: "Multi-account hub",
    description:
      "Link several Telegram accounts and switch between them without juggling apps or sessions.",
  },
  {
    icon: FolderTree,
    title: "Folders & paths",
    description:
      "Create folders, upload directory trees, and browse channel files with a familiar drive layout.",
  },
  {
    icon: Upload,
    title: "Upload & download",
    description:
      "Drag files in, download singles or whole folders, and track transfers in one place.",
  },
  {
    icon: Sparkles,
    title: "Rich previews",
    description:
      "Thumbnails, PDFs, documents, and media open in the browser—no download required.",
  },
  {
    icon: Lock,
    title: "Your credentials",
    description:
      "Sessions are encrypted at rest. You control API keys; we never see your Telegram password.",
  },
  {
    icon: Users,
    title: "Built for teams",
    description:
      "Plans scale account limits. Admin tools, billing gateways, and audit logs when you need them.",
  },
];

const steps = [
  { n: "01", title: "Create your account", body: "Sign up with email and pick a plan that fits your workspace." },
  { n: "02", title: "Link Telegram", body: "Add API credentials, verify by phone, and connect one or more accounts." },
  { n: "03", title: "Browse & manage", body: "Open channels as drives—upload, organize, preview, and download from the web." },
];

export function LandingPage() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [apiOk, setApiOk] = useState<boolean | null>(null);

  const checkApi = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
      setApiOk(res.ok);
    } catch {
      setApiOk(false);
    }
  }, []);

  useEffect(() => {
    const authed = isLoggedIn();
    setLoggedIn(authed);
    checkApi();
    if (authed) {
      fetchMe()
        .then(setUser)
        .catch(() => setUser(null));
    }
  }, [checkApi]);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        aria-hidden
      >
        <div className="absolute -left-32 top-0 h-[520px] w-[520px] rounded-full bg-[var(--accent)]/20 blur-[120px]" />
        <div className="absolute -right-24 top-1/3 h-[400px] w-[400px] rounded-full bg-cyan-500/10 blur-[100px]" />
        <div className="absolute bottom-0 left-1/2 h-[300px] w-[600px] -translate-x-1/2 rounded-full bg-indigo-600/10 blur-[100px]" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, var(--border) 1px, transparent 0)`,
            backgroundSize: "32px 32px",
          }}
        />
      </div>

      <MarketingHeader loggedIn={loggedIn} />

      <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 md:pt-24">
        <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-10">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/80 px-3 py-1 text-xs font-medium text-[var(--muted)]">
              <Zap className="h-3.5 w-3.5 text-[var(--accent)]" />
              Suggested name for Telegram Drive v2
            </p>
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight md:text-5xl lg:text-6xl">
              <span className="bg-gradient-to-r from-white via-[var(--foreground)] to-[var(--muted)] bg-clip-text text-transparent">
                Your files live in Telegram.
              </span>
              <br />
              <span className="bg-gradient-to-r from-[var(--accent)] via-cyan-300 to-[var(--accent)] bg-clip-text text-transparent">
                {BRAND} makes them usable.
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-[var(--muted)]">
              {TAGLINE} A web-first cloud drive powered by your own Telegram accounts—browse,
              upload, preview, and share without leaving the browser.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link
                href={loggedIn ? "/dashboard" : "/register"}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[var(--accent)]/30 transition hover:brightness-110"
              >
                <Cloud className="h-4 w-4" />
                {loggedIn ? "Go to dashboard" : "Start free"}
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)]/60 px-6 py-3 text-sm font-semibold transition hover:border-[var(--accent)]/50"
              >
                View pricing
              </Link>
            </div>
            <p className="mt-6 text-xs text-[var(--muted)]">
              Also known as <span className="text-[var(--foreground)]">Telegram Drive Cloud</span>{" "}
              during development.
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-[var(--accent)]/20 to-transparent blur-2xl" />
            <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl shadow-black/40">
              <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--background)]/80 px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-xs text-[var(--muted)]">{BRAND} · My workspace</span>
              </div>
              <div className="flex min-h-[280px]">
                <aside className="w-36 shrink-0 border-r border-[var(--border)] bg-[var(--background)]/50 p-3">
                  <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Accounts
                  </p>
                  {["Personal", "Work channel"].map((label, i) => (
                    <div
                      key={label}
                      className={`mb-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${
                        i === 0
                          ? "bg-[var(--accent)]/15 text-[var(--accent)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          i === 0 ? "bg-emerald-400" : "bg-amber-400"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </div>
                  ))}
                </aside>
                <div className="flex-1 p-4">
                  <p className="text-xs text-[var(--muted)]">Photos / 2025</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {["IMG_2042", "Notes.pdf", "Clip.mp4", "Design.png", "Archive.zip", "Draft.docx"].map(
                      (name) => (
                        <div
                          key={name}
                          className="flex aspect-square flex-col items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)]/60 p-2 text-center"
                        >
                          <HardDrive className="mb-1 h-4 w-4 text-[var(--accent)]/70" />
                          <span className="truncate text-[9px] text-[var(--muted)]">{name}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-[var(--border)]/60 bg-[var(--card)]/30 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight">Everything you need in one drive</h2>
            <p className="mt-3 text-[var(--muted)]">
              VaultGram wraps Telegram channels and chats in a product-grade file experience.
            </p>
          </div>
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="group rounded-2xl border border-[var(--border)] bg-[var(--card)]/80 p-6 transition hover:border-[var(--accent)]/40 hover:shadow-lg hover:shadow-[var(--accent)]/5"
              >
                <span className="inline-flex rounded-xl bg-[var(--accent)]/10 p-3 text-[var(--accent)] transition group-hover:bg-[var(--accent)]/20">
                  <Icon className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t border-[var(--border)]/60 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight">Pricing</h2>
            <p className="mt-3 text-[var(--muted)]">
              Packages are loaded from your server—edit them anytime in Admin → Packages.
            </p>
          </div>
          <div className="mt-12">
            <PricingCards user={user} compact />
          </div>
          <p className="mt-8 text-center">
            <Link href="/pricing" className="text-sm font-medium text-[var(--accent)] hover:underline">
              Compare all plans in detail →
            </Link>
          </p>
        </div>
      </section>

      <section id="how-it-works" className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">How it works</h2>
          <div className="mt-14 grid gap-8 md:grid-cols-3">
            {steps.map(({ n, title, body }) => (
              <div key={n} className="relative rounded-2xl border border-[var(--border)] bg-[var(--card)]/50 p-8">
                <span className="text-4xl font-bold text-[var(--accent)]/30">{n}</span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--border)]/60 py-20">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Ready to organize your Telegram files?</h2>
          <p className="mt-4 text-[var(--muted)]">
            Create an account, link your first Telegram API app, and open your drive in minutes.
          </p>
          <Link
            href={loggedIn ? "/dashboard" : "/register"}
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[var(--accent)]/30 transition hover:brightness-110"
          >
            {loggedIn ? "Open dashboard" : "Create free account"}
          </Link>
        </div>
      </section>

      <footer className="border-t border-[var(--border)] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-sm text-[var(--muted)] sm:flex-row">
          <p>
            © {new Date().getFullYear()} {BRAND} · Telegram Drive v2
          </p>
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${
                apiOk === true
                  ? "border-emerald-500/30 text-emerald-400"
                  : apiOk === false
                    ? "border-red-500/30 text-red-400"
                    : "border-[var(--border)]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiOk === true ? "bg-emerald-400" : apiOk === false ? "bg-red-400" : "bg-[var(--muted)]"
                }`}
              />
              API {apiOk === true ? "online" : apiOk === false ? "offline" : "…"}
            </span>
            <Link href="/pricing" className="hover:text-[var(--accent)]">
              Pricing
            </Link>
            <Link href="/login" className="hover:text-[var(--accent)]">
              Sign in
            </Link>
            {loggedIn && (
              <Link href="/settings" className="hover:text-[var(--accent)]">
                Settings
              </Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
