import type { Metadata } from "next";
import "./globals.css";
import DesktopHelp from "./desktop/desktop-help";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://pocketdental-pro-preview.ezygames1234.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "POCKETDENTAL PRO | Clinic workspace",
  description: "Modern dental clinic management by SVANAM SOFTS.",
  alternates: { canonical: "/" }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<DesktopHelp /></body></html>;
}
