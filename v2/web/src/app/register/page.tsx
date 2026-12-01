"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { RecaptchaWidget } from "@/components/RecaptchaWidget";
import { register } from "@/lib/api";
import { fetchPublicSiteConfigClient, type PublicSiteConfig } from "@/lib/site-config";

export default function RegisterPage() {
  const router = useRouter();
  const [siteCfg, setSiteCfg] = useState<PublicSiteConfig | null>(null);
  const [recaptchaToken, setRecaptchaToken] = useState("");

  useEffect(() => {
    fetchPublicSiteConfigClient().then(setSiteCfg);
  }, []);

  return (
    <AuthForm
      title="Create account"
      subtitle="Register to manage Telegram accounts in the cloud. You must verify your email before signing in."
      submitLabel="Create account"
      alternateHref="/login"
      alternateLabel="Already have an account? Sign in"
      onSubmit={async (email, password) => {
        const result = await register(email, password, recaptchaToken);
        if (result.access_token) {
          router.replace("/dashboard");
        } else {
          router.replace(`/login?registered=1&email=${encodeURIComponent(email)}`);
        }
      }}
      footer={
        <>
          <div className="mb-6 space-y-2 border-b border-[var(--border)] pb-6">
            <GoogleSignInButton label="Sign up with Google" />
            <p className="text-center text-xs text-[var(--muted)]">or register with email</p>
          </div>
          {siteCfg?.recaptcha_enabled && siteCfg.recaptcha_site_key && (
            <RecaptchaWidget
              siteKey={siteCfg.recaptcha_site_key}
              onToken={setRecaptchaToken}
            />
          )}
          <p className="text-center text-xs text-[var(--muted)]">
            Did not get the email?{" "}
            <Link href="/login" className="text-[var(--accent)]">
              Resend from sign-in
            </Link>
          </p>
        </>
      }
    />
  );
}
