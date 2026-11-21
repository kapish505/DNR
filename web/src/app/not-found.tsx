"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Headstone } from "@/components/svg/Headstone";
import { SiteHeader } from "@/components/site/SiteHeader";

export default function NotFound() {
  const path = usePathname() || "/";
  const shown = path.length > 22 ? `${path.slice(0, 21)}…` : path;
  return (
    <>
      <SiteHeader />
      <main className="container flex min-h-[100svh] flex-col items-center justify-center gap-10 pt-16 text-center lg:flex-row lg:text-left">
        <Headstone epitaph={["Here lies", shown, "", "It did not consent", "to be found"]} className="h-80 w-60 animate-rise" />
        <div className="max-w-md animate-rise" style={{ animationDelay: "200ms" }}>
          <p className="eyebrow">404 · not found</p>
          <h1 className="mt-4 text-display-lg text-bone">
            This page has <span className="text-ember">passed on</span>
          </h1>
          <p className="mt-5 text-lg text-ash-200">
            Whatever lived at this address is gone, and we will not bring it back without permission.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link href="/" className="btn-primary">Return to the living</Link>
            <Link href="/audit" className="btn-secondary">Search the Book of the Dead</Link>
          </div>
        </div>
      </main>
    </>
  );
}
