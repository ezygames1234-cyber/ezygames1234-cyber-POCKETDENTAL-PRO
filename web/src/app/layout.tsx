import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import "./mobile-ux.css";
import { ThemeProvider } from "@/components/theme-provider";
import ScrollStability from "@/components/scroll-stability";
import GlobalOperationIndicator from "@/components/global-operation-indicator";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://pocketdental-pro-preview.ezygames1234.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "POCKETDENTAL PRO-3D | Dental Practice & 3D Education Studio",
  description: "POCKETDENTAL PRO-3D by SVANAM SOFTS — a dental practice workspace with interactive 3D tooth education for patient explanations.",
  alternates: { canonical: "/" }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="citrus">
      <body>
        <ThemeProvider>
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
