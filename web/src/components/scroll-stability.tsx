"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const STORAGE_KEY = "pocketdental:pending-scroll";
const MAX_AGE_MS = 20_000;

type PendingScroll = {
  y: number;
  savedAt: number;
};

function readPendingScroll(): PendingScroll | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PendingScroll>;
    if (
      typeof value.y !== "number" ||
      !Number.isFinite(value.y) ||
      typeof value.savedAt !== "number" ||
      Date.now() - value.savedAt > MAX_AGE_MS
    ) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { y: Math.max(0, value.y), savedAt: value.savedAt };
  } catch {
    window.sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function restoreScroll(y: number) {
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => window.scrollTo(0, y));
  });
}

/**
 * Keep the current viewport position when a server-action form saves and
 * Next.js revalidates/redirects the current page. This lives in the root
 * layout so the behavior is shared by every workspace page.
 */
export default function ScrollStability() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = pathname + "?" + searchParams.toString();
  const observerRef = useRef<MutationObserver | null>(null);
  const observerTimeoutRef = useRef<number | null>(null);
  const mutationRestoreTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const pending = readPendingScroll();
    if (!pending) return;

    window.sessionStorage.removeItem(STORAGE_KEY);
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (observerTimeoutRef.current !== null) {
      window.clearTimeout(observerTimeoutRef.current);
      observerTimeoutRef.current = null;
    }
    if (mutationRestoreTimeoutRef.current !== null) {
      window.clearTimeout(mutationRestoreTimeoutRef.current);
      mutationRestoreTimeoutRef.current = null;
    }
    restoreScroll(pending.y);
  }, [routeKey]);

  useEffect(() => {
    const handleSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.method.toLowerCase() === "dialog") return;
      const target = form.getAttribute("target");
      if (target && target !== "_self") return;
      if (form.dataset.preserveScroll === "false") return;

      const y = window.scrollY;
      window.sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ y, savedAt: Date.now() } satisfies PendingScroll)
      );

      observerRef.current?.disconnect();
      if (observerTimeoutRef.current !== null) {
        window.clearTimeout(observerTimeoutRef.current);
      }
      if (mutationRestoreTimeoutRef.current !== null) {
        window.clearTimeout(mutationRestoreTimeoutRef.current);
      }

      // Some server actions refresh data without changing the URL. Watch the
      // rendered page briefly so the viewport is restored after that update too.
      const observer = new MutationObserver(() => {
        if (mutationRestoreTimeoutRef.current !== null) {
          window.clearTimeout(mutationRestoreTimeoutRef.current);
        }
        mutationRestoreTimeoutRef.current = window.setTimeout(() => restoreScroll(y), 120);
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      });
      observerRef.current = observer;
      observerTimeoutRef.current = window.setTimeout(() => {
        observer.disconnect();
        if (observerRef.current === observer) observerRef.current = null;
        observerTimeoutRef.current = null;
        window.sessionStorage.removeItem(STORAGE_KEY);
      }, MAX_AGE_MS);
    };

    // Capture before Next.js handles the server-action form submission.
    document.addEventListener("submit", handleSubmit, true);
    return () => {
      document.removeEventListener("submit", handleSubmit, true);
      observerRef.current?.disconnect();
      if (observerTimeoutRef.current !== null) window.clearTimeout(observerTimeoutRef.current);
      if (mutationRestoreTimeoutRef.current !== null) window.clearTimeout(mutationRestoreTimeoutRef.current);
    };
  }, []);

  return null;
}
