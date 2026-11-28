"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { Mark } from "./Mark";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/#story", label: "The story" },
  { href: "/#how", label: "How it works" },
  { href: "/#builders", label: "For AI builders" },
  { href: "/#built-with", label: "Built with" },
  { href: "/audit", label: "Book of the Dead" },
];

export function SiteHeader() {
  const { ready, authenticated, login, logout } = usePrivy();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-site-header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b transition-colors duration-200",
        scrolled ? "border-bone/[0.08] bg-stone/80 backdrop-blur-md" : "border-transparent"
      )}
    >
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="group flex items-center gap-3"
          // Knock thirteen times...
          onClick={() => window.dispatchEvent(new Event("dnr:knock"))}
        >
          <Mark className="h-7 w-7" />
          <span className="hidden font-display text-xl text-bone sm:inline">
            Do Not Resurrect
          </span>
          <span className="sr-only sm:hidden">Do Not Resurrect, home</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="nav-link text-sm text-ash-200 transition-colors duration-150 hover:text-bone"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {authenticated ? (
            <>
              <Link href="/consent/create" className="btn-primary h-9 px-4">
                <span className="sm:hidden">Your rules</span>
                <span className="hidden sm:inline">Write your rules</span>
              </Link>
              <button onClick={logout} className="hidden text-sm text-ash-400 hover:text-bone sm:block">
                Sign out
              </button>
            </>
          ) : (
            <button onClick={login} disabled={!ready} className="btn-secondary h-9 px-4">
              <span className="sm:hidden">Sign in</span>
              <span className="hidden sm:inline">Sign in with email</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
