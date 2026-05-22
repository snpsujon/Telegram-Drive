import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "VaultGram — Telegram storage that feels like a drive",
    template: "%s · VaultGram",
  },
  description:
    "VaultGram turns your Telegram accounts into a web drive. Browse, upload, preview, and manage files from any browser.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
