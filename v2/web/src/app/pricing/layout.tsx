import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing",
  description: "VaultGram subscription packages — Free, Pro, Team, and custom tiers from your admin panel.",
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
