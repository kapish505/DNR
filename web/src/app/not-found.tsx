"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Headstone } from "@/components/svg/Headstone";
import { JackOLantern } from "@/components/spooky/JackOLantern";
import { Spider } from "@/components/spooky/Spider";
import { SiteHeader } from "@/components/site/SiteHeader";

export default function NotFound() {
  const path = usePathname() || "/";
  const shown = path.length > 22 ? `${path.slice(0, 21)}…` : path;
  return (
    <>
      <SiteHeader />
      <main className="container flex min-h-[100svh] flex-col items-center justify-center gap-10 pt-16 text-center lg:flex-row lg:text-left">
        <Spider className="left-[30%]" drop={160} after={3000} />
        <div className="relative">
          <Headstone epitaph={["Here lies", shown, "", "It did not consent", "to be found"]} className="h-80 w-60 animate-rise" />
          <JackOLantern className="absolute -left-12 bottom-1 z-20 h-16 w-20" />
          <JackOLantern mood="gape" className="absolute -right-8 bottom-3 z-20 h-11 w-14" />
        </div>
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
