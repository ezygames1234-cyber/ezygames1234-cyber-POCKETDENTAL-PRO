import type { Metadata } from "next";
import "./globals.css";
import ContextualHelp from "@/components/contextual-help";
import PwaRegister from "./pwa-register";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://pocketdental-pro-preview.ezygames1234.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "POCKETDENTAL PRO | Clinic workspace",
  description: "Modern dental clinic management by SVANAM SOFTS.",
  alternates: { canonical: "/" },
  manifest: "/manifest.webmanifest",
  applicationName: "POCKETDENTAL PRO",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "POCKETDENTAL PRO" },
  icons: { icon: "/pwa-icon.svg", apple: "/pwa-icon.svg" },
  formatDetection: { telephone: false }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<ContextualHelp /><PwaRegister /></body></html>;
}
