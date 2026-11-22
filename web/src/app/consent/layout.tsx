import type { ReactNode } from "react";
import { AppShell } from "@/components/site/AppShell";

export default function Layout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
