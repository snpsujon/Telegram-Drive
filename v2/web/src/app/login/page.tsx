"use client";

import { useRouter } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { login } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();

  return (
    <AuthForm
      title="Sign in"
      subtitle="Access your Telegram Drive Cloud account."
      submitLabel="Sign in"
      alternateHref="/register"
      alternateLabel="Create an account"
      onSubmit={async (email, password) => {
        await login(email, password);
        router.replace("/dashboard");
      }}
    />
  );
}
