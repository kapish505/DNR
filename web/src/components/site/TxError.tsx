"use client";

import { useEffect, useState } from "react";
import { Ghost } from "@/components/svg/Ghost";
import { friendlyError } from "@/lib/errors";

/** A small ghost at the bottom of the screen that explains a failed transaction in plain words. */
export function TxError({ error, fallback }: { error: unknown; fallback?: string }) {
  const [dismissed, setDismissed] = useState<unknown>(null);

  useEffect(() => {
    if (!error) setDismissed(null);
  }, [error]);

  if (!error || dismissed === error) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md items-start gap-3 rounded-xl border border-bone/15 bg-stone/95 p-4 shadow-2xl backdrop-blur animate-rise"
    >
      <Ghost className="mt-0.5 h-7 w-7 shrink-0 animate-float text-bone/80" />
      <p className="flex-1 text-sm leading-relaxed text-bone">
        {friendlyError(error, fallback ?? "That did not go through. Try again.")}
      </p>
      <button
        onClick={() => setDismissed(error)}
        className="-m-1 p-1 text-ash-400 transition-colors duration-150 hover:text-bone"
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}
