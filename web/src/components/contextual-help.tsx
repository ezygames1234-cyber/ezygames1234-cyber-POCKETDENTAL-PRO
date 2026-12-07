"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bot } from "lucide-react";

/**
 * Keep one reliable Help experience: the full, organised /help guide.
 * The old floating mini-tour maintained a second step index and guessed
 * selectors across routes. Duplicate routes (Patients, Appointments, Billing)
 * made that state drift and caused Next to jump to unrelated screens.
 */
export default function ContextualHelp() {
  const pathname = usePathname() || "/";
  const router = useRouter();

  const openGuide = useCallback(() => {
    const from = pathname === "/help" ? "/" : pathname;
    router.push(`/help?from=${encodeURIComponent(from)}`);
  }, [pathname, router]);

  useEffect(() => {
    const listener = () => openGuide();
    window.addEventListener("pocketdental:help", listener);
    return () => window.removeEventListener("pocketdental:help", listener);
  }, [openGuide]);

  if (
    pathname === "/login" ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname === "/help"
  ) return null;

  return (
    <button
      className="context-help-launcher"
      type="button"
      onClick={openGuide}
      aria-label="Open POCKETDENTAL PRO Help guide"
      title="Open the complete step-by-step Help guide"
    >
      <Bot size={19} />
      <span>Help &amp; Guide</span>
    </button>
  );
}
