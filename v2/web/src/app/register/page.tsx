"use client";

import { useRouter } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { register } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();

  return (
    <AuthForm
      title="Create account"
      subtitle="Register to manage Telegram accounts in the cloud."
      submitLabel="Create account"
      alternateHref="/login"
      alternateLabel="Already have an account? Sign in"
      onSubmit={async (email, password) => {
        await register(email, password);
        router.replace("/dashboard");
      }}
    />
  );
}
