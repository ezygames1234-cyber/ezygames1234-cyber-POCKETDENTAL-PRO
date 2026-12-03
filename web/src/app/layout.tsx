import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "POCKETDENTAL PRO | Clinic workspace",
  description: "Modern dental clinic management by SVANAM SOFTS."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
