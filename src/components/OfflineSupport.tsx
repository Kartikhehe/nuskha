"use client";
import { useEffect } from "react";
import { features } from "@/config/features";

/** Registers the service worker that keeps the app usable without signal. */
export function OfflineSupport() {
  useEffect(() => {
    if (
      !features.offline ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    )
      return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Offline support is optional; the site works without it.
    });
  }, []);
  return null;
}
