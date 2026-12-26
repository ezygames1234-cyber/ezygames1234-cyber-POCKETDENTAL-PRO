import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import "./mobile-ux.css";
import { ThemeProvider } from "@/components/theme-provider";
import ScrollStability from "@/components/scroll-stability";
import GlobalOperationIndicator from "@/components/global-operation-indicator";
import PwaRegistration from "@/components/pwa-registration";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://pocketdental-pro-preview.ezygames1234.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "POCKETDENTAL PRO | Dental Practice Workspace",
  description: "POCKETDENTAL PRO by SVANAM SOFTS — a secure dental practice workspace for clinic teams.",
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PocketDental Pro"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="citrus">
      <body>
        <ThemeProvider>
          <PwaRegistration />
          <Suspense fallback={null}>
            <ScrollStability />
          </Suspense>
          <GlobalOperationIndicator />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
