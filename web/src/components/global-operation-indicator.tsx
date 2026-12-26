"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

type OperationKind = "navigation" | "request" | "form";

export default function GlobalOperationIndicator() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [label, setLabel] = useState("Processing your request…");
  const countRef = useRef(0);
  const navigationRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPathRef = useRef(pathname);
  const visibleRef = useRef(false);
  visibleRef.current = visible;

  useEffect(() => {
    const clearTimers = () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (navigationTimerRef.current) clearTimeout(navigationTimerRef.current);
    };

    const refresh = (nextLabel?: string) => {
      if (nextLabel) setLabel(nextLabel);
      setActiveCount(countRef.current);
      if (countRef.current > 0) {
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        if (!showTimerRef.current && !visibleRef.current) {
          showTimerRef.current = setTimeout(() => {
            setVisible(true);
            showTimerRef.current = null;
          }, 180);
        }
      } else {
        if (showTimerRef.current) {
          clearTimeout(showTimerRef.current);
          showTimerRef.current = null;
        }
        hideTimerRef.current = setTimeout(() => {
          setVisible(false);
          hideTimerRef.current = null;
        }, 160);
      }
    };

    const begin = (kind: OperationKind, nextLabel?: string) => {
      countRef.current += 1;
      refresh(nextLabel || (kind === "navigation" ? "Opening your workspace…" : kind === "form" ? "Saving your information…" : "Processing your request…"));
      let ended = false;
      return () => {
        if (ended) return;
        ended = true;
        countRef.current = Math.max(0, countRef.current - 1);
        refresh();
      };
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (navigationRef.current) return;
      navigationRef.current = true;
      const end = begin("navigation", "Opening " + (anchor.getAttribute("aria-label") || anchor.textContent?.trim() || "your workspace") + "…");
      navigationTimerRef.current = setTimeout(() => {
        navigationRef.current = false;
        end();
      }, 30000);
      (window as Window & { __pocketDentalEndNavigation?: () => void }).__pocketDentalEndNavigation = end;
    };

    const onSubmit = (event: Event) => {
      const form = event.target as HTMLFormElement | null;
      if (!form || form.method?.toLowerCase() === "dialog" || form.target === "_blank") return;
      const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
      const customLabel = submitter?.getAttribute("data-loading-label") || form.getAttribute("data-loading-label");
      const end = begin("form", customLabel || "Saving your information…");
      const release = () => {
        end();
        form.removeEventListener("submit", release, true);
      };
      form.addEventListener("reset", release, { once: true });
      // Server actions are also tracked by fetch; this fallback covers native submissions.
      setTimeout(() => {
        if (document.visibilityState === "hidden") release();
      }, 30000);
    };

    const originalFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      const isNextPrefetch = /_next\/static|_next\/image/.test(requestUrl) || (init?.headers && new Headers(init.headers).has("next-router-prefetch"));
      if (isNextPrefetch) return originalFetch(input, init);
      const end = begin("request", method === "GET" ? "Loading information…" : /upload|storage/i.test(requestUrl) ? "Uploading your file…" : "Saving your information…");
      return originalFetch(input, init).finally(end);
    };

    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function(method: string, url: string | URL, async: boolean = true, username?: string | null, password?: string | null) {
      (this as XMLHttpRequest & { __pdMethod?: string; __pdUrl?: string }).__pdMethod = method;
      (this as XMLHttpRequest & { __pdMethod?: string; __pdUrl?: string }).__pdUrl = String(url);
      return originalOpen.call(this, method, url, async, username, password);
    };
    XMLHttpRequest.prototype.send = function(body?: Document | XMLHttpRequestBodyInit | null) {
      const xhr = this as XMLHttpRequest & { __pdEnd?: () => void; __pdMethod?: string; __pdUrl?: string };
      const end = begin("request", /upload|storage/i.test(xhr.__pdUrl || "") ? "Uploading your file…" : (xhr.__pdMethod || "GET").toUpperCase() === "GET" ? "Loading information…" : "Saving your information…");
      xhr.__pdEnd = end;
      xhr.addEventListener("loadend", () => {
        xhr.__pdEnd?.();
        xhr.__pdEnd = undefined;
      }, { once: true });
      return originalSend.call(this, body);
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      clearTimers();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.fetch = originalFetch;
      XMLHttpRequest.prototype.open = originalOpen;
      XMLHttpRequest.prototype.send = originalSend;
    };
  }, []);

  useEffect(() => {
    if (lastPathRef.current !== pathname) {
      lastPathRef.current = pathname;
      navigationRef.current = false;
      const end = (window as Window & { __pocketDentalEndNavigation?: () => void }).__pocketDentalEndNavigation;
      end?.();
      (window as Window & { __pocketDentalEndNavigation?: () => void }).__pocketDentalEndNavigation = undefined;
    }
  }, [pathname]);

  if (!visible) return null;

  return (
    <div className="pd-global-loading" role="status" aria-live="polite" aria-atomic="true">
      <div className="pd-global-loading__panel">
        <span className="pd-global-loading__spinner" aria-hidden="true" />
        <strong>Doctor Ji, Just Wait…</strong>
        <span className="pd-global-loading__message">{label}</span>
        <span className="pd-global-loading__sub">{activeCount > 1 ? "Working on " + activeCount + " tasks" : "Please keep this page open"}</span>
      </div>
    </div>
  );
}
