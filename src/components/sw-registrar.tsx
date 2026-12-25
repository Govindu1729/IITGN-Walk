"use client";

import { useEffect } from "react";

/**
 * Registers the offline PWA service worker (`/sw.js`).
 *
 * Only registered in production builds — a cached app shell during `next dev`
 * causes confusing stale-asset behavior while iterating.
 */
export function SwRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        // Non-fatal: the app works fine online without the service worker.
        console.warn("Service worker registration failed:", err);
      });
    };

    // Wait for the page to be fully loaded so SW installation doesn't
    // compete with critical resources.
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
