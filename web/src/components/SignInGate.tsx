"use client";

import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";

interface SignInGateProps {
  /** Who needs to sign in here, e.g. "Heirs sign in to attest." */
  reason: string;
}

/** Shown on pages that act as a specific person. Email login, no wallet popups. */
export function SignInGate({ reason }: SignInGateProps) {
  const { ready, login } = usePrivy();
  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="card max-w-md text-center">
        <h1 className="mb-3 text-display-md text-bone">Sign in to continue</h1>
        <p className="text-graveyard-muted mb-6">{reason}</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={login} disabled={!ready} className="btn-primary">
            Sign in with email
          </button>
          <Link href="/" className="btn-secondary">
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
