"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReadContract, useWaitForTransactionReceipt } from "wagmi";
import type { Address } from "viem";
import { consentTokenAbi } from "@/generated/abis";
import { useDnrWrite } from "@/hooks/useDnrWrite";
import { TxError } from "@/components/site/TxError";

const CONSENT_TOKEN = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;
// Measured on Sepolia: marking DECEASED plus moving to custody costs ~300k; keep headroom
const FINALIZE_GAS = 800_000n;

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const fmt = (s: number) => {
  if (s <= 0) return "now";
  const d = Math.floor(s / 86_400), h = Math.floor((s % 86_400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
};

/**
 * Spec 8: the claim on a death-proof token. Shown whenever the token uses death proof
 * (it is real on-chain state, so it is not hidden when the flag is off).
 */
export function DeathClaim({ tokenId, alive, isOwner, onFinalized }: { tokenId: bigint; alive: boolean; isOwner: boolean; onFinalized?: () => void }) {
  const now = useNow();
  const { data, refetch } = useReadContract({
    address: CONSENT_TOKEN,
    abi: consentTokenAbi,
    functionName: "getDeathProof",
    args: [tokenId],
    query: { refetchInterval: 6_000 },
  });
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (isSuccess) {
      refetch();
      onFinalized?.();
    }
  }, [isSuccess, refetch, onFinalized]);

  if (!data) return null;
  const [registrars, window, openedAt, quorumAt, proofAt, proofUid, attesters] = data as readonly [
    readonly Address[], bigint, bigint, bigint, bigint, `0x${string}`, readonly Address[],
  ];
  if (registrars.length === 0 || !alive) return null;

  const open = openedAt > 0n;
  const hasProof = proofUid !== `0x${"0".repeat(64)}`;
  const endsAt = quorumAt > 0n && hasProof ? Number(quorumAt > proofAt ? quorumAt : proofAt) + Number(window) : null;
  const ready = endsAt !== null && now >= endsAt;

  const steps: [string, boolean, string][] = [
    ["Heirs confirm", quorumAt > 0n, open ? `${attesters.length} attested` : "Opens when the heartbeat lapses and an heir attests"],
    ["Registrar confirms", hasProof, hasProof ? "Attested on EAS" : `Waiting for ${registrars.length === 1 ? "the registrar" : "a registrar"}`],
    ["Time to object passes", ready, endsAt === null ? `${fmt(Number(window))} once both above are done` : ready ? "Passed" : `${fmt(endsAt - now)} left`],
  ];

  return (
    <section className="card mt-16">
      <TxError error={error} fallback="The death could not be finalised. Try again." />
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="eyebrow">Proof of death</p>
          <h2 className="mt-2 font-display text-3xl text-bone">{open ? "A claim is open" : "No claim"}</h2>
        </div>
        <Link href={`/registrar?token=${tokenId}`} className="text-sm text-ash-200 underline decoration-bone/30 underline-offset-4 hover:text-bone">
          Registrar page
        </Link>
      </div>
      <p className="mt-3 max-w-2xl text-sm text-ash-400">
        Heirs alone cannot declare this death. A registrar must confirm it too, and then the owner still has time to object.
        {open && isOwner && " You are here: one heartbeat cancels this claim, and the heirs who attested are noted in the record."}
      </p>
      <ol className="mt-6 grid gap-3 sm:grid-cols-3">
        {steps.map(([title, done, detail], i) => (
          <li key={title} className={`rounded-xl border p-4 ${done ? "border-bone/30 bg-bone/[0.05]" : "border-bone/[0.08] bg-ash-900"}`}>
            <p className="font-mono text-xs text-ash-400">{i + 1}</p>
            <p className={`mt-1 font-display text-xl ${done ? "text-bone" : "text-ash-200"}`}>{title}</p>
            <p className="mt-1 text-sm text-ash-400">{detail}</p>
          </li>
        ))}
      </ol>
      {ready && (
        <button
          onClick={() => writeContract({ address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: "finalizeDeath", args: [tokenId], gas: FINALIZE_GAS })}
          disabled={isPending || confirming}
          className="btn-primary mt-6"
        >
          {isPending ? "Signing…" : confirming ? "Recording…" : "Finalise the death"}
        </button>
      )}
    </section>
  );
}
