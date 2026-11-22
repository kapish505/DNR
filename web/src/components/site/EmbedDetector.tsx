"use client";

import { useEffect } from "react";

/** Inside the /demo split view, pages render in iframes: hide the site chrome there. */
export function EmbedDetector() {
  useEffect(() => {
    try {
      if (window.self !== window.top) document.documentElement.setAttribute("data-embedded", "");
    } catch {
      document.documentElement.setAttribute("data-embedded", "");
    }
  }, []);
  return null;
}
