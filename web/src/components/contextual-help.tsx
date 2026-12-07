"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";

export default function ContextualHelp() {
  const pathname = usePathname() || "/";
  const openGuide = () => {
    window.location.assign(`/help?from=${encodeURIComponent(pathname)}`);
  };

  useEffect(() => {
    const listener = () => openGuide();
    window.addEventListener("pocketdental:help", listener);
    return () => window.removeEventListener("pocketdental:help", listener);
  }, [pathname]);

  if (pathname === "/login" || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname === "/help") return null;

  return (
    <button
      className="context-help-launcher"
      type="button"
      onClick={openGuide}
      aria-label="Open the POCKETDENTAL PRO visual workflow guide"
      title="Open step-by-step clinic workflow guide"
    >
      <CircleHelp size={19} />
      <span>Help & guide</span>
    </button>
  );
}
