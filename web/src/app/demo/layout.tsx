import type { ReactNode } from "react";
import { AppShell } from "@/components/site/AppShell";

// The demo is a full-screen split view, so it has no footer
export default function Layout({ children }: { children: ReactNode }) {
  return <AppShell footer={false}>{children}</AppShell>;
}
