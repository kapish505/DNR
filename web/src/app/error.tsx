"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Ghost } from "@/components/svg/Ghost";
import { SiteHeader } from "@/components/site/SiteHeader";

/** Shown when a page crashes. Says what happened, makes it a little funny, and gives one obvious next step. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <SiteHeader />
      <main className="container flex min-h-[100svh] flex-col items-center justify-center gap-10 pt-16 text-center lg:flex-row lg:text-left">
        <Ghost className="h-40 w-40 shrink-0 animate-float text-bone/85" />
        <div className="max-w-md animate-rise">
          <p className="eyebrow">Something went bump</p>
          <h1 className="mt-4 text-display-lg text-bone">
            A poltergeist knocked this page <span className="text-ember">off the shelf</span>
          </h1>
          <p className="mt-5 text-lg text-ash-200">
            Nothing you sealed was touched. Your rules, passes and memories live on-chain and in the vault, not on
            this page. Try again; poltergeists get bored quickly.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <button onClick={reset} className="btn-primary">
              Try again
            </button>
            <Link href="/" className="btn-secondary">
              Back to the living
            </Link>
          </div>
          {error.digest && <p className="mt-6 font-mono text-xs text-ash-400">Haunting reference: {error.digest}</p>}
        </div>
      </main>
    </>
  );
}
