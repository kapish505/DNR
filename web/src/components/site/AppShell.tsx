import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

/** Shared frame for every app page: fixed header, room beneath it, footer. */
export function AppShell({ children, footer = true }: { children: ReactNode; footer?: boolean }) {
  return (
    <>
      <SiteHeader />
      <div className="shell-pad page-in pt-16">{children}</div>
      {footer && <SiteFooter />}
    </>
  );
}
