"use client";

import { useEffect } from "react";
import { isOn } from "@config/features";

/** Spec 16: register the service worker while the pwa flag is on; remove it when it is off (AC2) */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (isOn("pwa")) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Not installable here (e.g. an insecure origin); the site works the same without it
      });
    } else {
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
    }
  }, []);
  return null;
}
