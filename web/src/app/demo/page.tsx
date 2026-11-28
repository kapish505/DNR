"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { usePublicClient } from "wagmi";
import { chain } from "@/lib/chain";
import { Address } from "viem";
import { fetchChainStats, logsClient } from "@/lib/chainStats";
import Link from "next/link";
import { CrystalBall } from "@/components/svg/CrystalBall";

/**
 * Demo Page - Split Screen View
 * 
 * Shows estate management (left) and seance chat (right) side-by-side
 * Reads token/pass IDs from URL params or fetches latest from contracts
 */
function DemoContent() {
  const searchParams = useSearchParams();
  const publicClient = usePublicClient({ chainId: chain.id });

  const [tokenId, setTokenId] = useState<string | null>(searchParams.get("token"));
  const [passId, setPassId] = useState<string | null>(searchParams.get("pass"));
  const [loading, setLoading] = useState(false);

  const CONSENT_TOKEN_ADDRESS = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;
  const SUMMONING_PASS_ADDRESS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address;

  // Fetch latest token/pass if not in URL
  useEffect(() => {
    if (!publicClient || (tokenId && passId)) return;

    const client = logsClient;

    async function fetchLatest() {
      setLoading(true);
      try {
        const { consentIds, passIds } = await fetchChainStats(
          client,
          CONSENT_TOKEN_ADDRESS,
          SUMMONING_PASS_ADDRESS
        );
        const latest = (ids: bigint[]) =>
          ids.length > 0 ? ids.reduce((a, b) => (b > a ? b : a)).toString() : "0";
        if (!tokenId) setTokenId(latest(consentIds));
        if (!passId) setPassId(latest(passIds));
      } catch (error) {
        console.error("Failed to fetch latest IDs:", error);
        if (!tokenId) setTokenId("0");
        if (!passId) setPassId("0");
      } finally {
        setLoading(false);
      }
    }

    fetchLatest();
  }, [publicClient, tokenId, passId, CONSENT_TOKEN_ADDRESS, SUMMONING_PASS_ADDRESS]);

  if (loading || !tokenId || !passId) {
    return (
      <main className="container flex min-h-[70vh] flex-col items-center justify-center text-center">
        <CrystalBall className="h-14 w-14" />
        <p className="mt-6 font-display text-2xl text-ash-400" role="status">Finding the latest estate…</p>
      </main>
    );
  }

  return (
    <main className="flex h-[calc(100svh-4rem)] flex-col">
      <section className="border-b border-bone/[0.08]">
        <div className="container flex flex-wrap items-end justify-between gap-6 py-6">
          <div>
            <p className="eyebrow">Live demo · consent token #{tokenId} · pass #{passId}</p>
            <h1 className="mt-2 text-display-md text-bone">
              Revoke, <span className="text-ember">and listen</span>
            </h1>
          </div>
          <ol className="grid gap-x-8 gap-y-1 text-sm text-ash-200 sm:grid-cols-3">
            <li><span className="font-mono text-ash-400">I</span> Ask the persona something, right</li>
            <li><span className="font-mono text-ash-400">II</span> Hold to revoke the pass, left</li>
            <li><span className="font-mono text-ash-400">III</span> The voice stops within seconds</li>
          </ol>
        </div>
      </section>

      <div className="grid grid-cols-1 flex-1 gap-px overflow-hidden bg-bone/[0.08] lg:grid-cols-2">
        {[
          { label: "The estate", who: "Heir view", src: `/estate/${tokenId}?demo=true` },
          { label: "The séance", who: "Grantee view", src: `/seance/${passId}?demo=true` },
        ].map((pane) => (
          <div key={pane.label} className="flex min-h-[70vh] flex-col bg-stone">
            <div className="flex items-center justify-between border-b border-bone/[0.08] px-5 py-3">
              <span className="text-sm font-medium text-bone">{pane.label}</span>
              <span className="text-xs text-ash-400">{pane.who}</span>
            </div>
            <iframe src={pane.src} title={pane.label} className="h-full w-full flex-1 border-0 bg-stone" />
          </div>
        ))}
      </div>
    </main>
  );
}

// useSearchParams needs a Suspense boundary for static rendering
export default function DemoPage() {
  return (
    <Suspense
      fallback={
        <main className="container flex min-h-[70vh] items-center justify-center">
          <p className="font-display text-2xl text-ash-400" role="status">Finding the latest estate…</p>
        </main>
      }
    >
      <DemoContent />
    </Suspense>
  );
}
