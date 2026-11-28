"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchChainStats, logsClient } from "@/lib/chainStats";
import { Reveal } from "@/components/site/Reveal";

function CountUp({ value }: { value: number | null }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value === null) return;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 1200);
      setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{value === null ? "·" : shown}</>;
}

export function Proof() {
  const [stats, setStats] = useState<{ tokens: number; passes: number; revocations: number } | null>(null);

  useEffect(() => {
    const consent = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as `0x${string}` | undefined;
    const pass = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as `0x${string}` | undefined;
    if (!consent || !pass) return;
    fetchChainStats(logsClient, consent, pass)
      .then((s) => setStats({ tokens: s.consentIds.length, passes: s.passIds.length, revocations: s.revocations }))
      .catch(() => setStats({ tokens: 0, passes: 0, revocations: 0 }));
  }, []);

  const items = [
    { label: "People who wrote their rules", value: stats?.tokens ?? null },
    { label: "Summoning passes granted", value: stats?.passes ?? null },
    { label: "Times someone said stop", value: stats?.revocations ?? null },
  ];

  return (
    <section className="relative py-28">
      <div className="container">
        <Reveal className="grid grid-cols-1 gap-10 rounded-2xl border border-bone/[0.08] bg-ash-900 p-8 sm:p-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="eyebrow">Read live from Ethereum Sepolia</p>
            <dl className="mt-8 grid grid-cols-3 gap-6">
              {items.map((it) => (
                <div key={it.label}>
                  <dd className="font-sans text-5xl font-light tracking-tight text-bone tabular-nums sm:text-6xl">
                    <CountUp value={it.value} />
                  </dd>
                  <dt className="mt-2 text-sm leading-snug text-ash-400">{it.label}</dt>
                </div>
              ))}
            </dl>
          </div>
          <div className="space-y-4 text-sm leading-relaxed text-ash-200 lg:border-l lg:border-bone/[0.08] lg:pl-10">
            <p>
              <span className="text-bone">The chain is the authority.</span> Contracts are source-verified,
              covered by 138 tests including fuzz and invariant runs, and every summoning is a public record in
              the{" "}
              <Link href="/audit" className="text-bone underline decoration-bone/30 underline-offset-4 transition-colors duration-150 hover:decoration-bone">
                Book of the Dead
              </Link>
              .
            </p>
            <p>
              <span className="text-bone">Our server never holds a key.</span> Memories are encrypted in the
              browser; the key is released by Lighthouse Kavach only while{" "}
              <code className="font-mono text-xs text-bone">hasValidPass</code> holds on-chain.
            </p>
            <p className="text-ash-400">
              Lighthouse holds the key shards, which makes it the one outside party this design has to trust.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
