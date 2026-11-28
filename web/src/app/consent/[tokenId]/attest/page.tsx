"use client";

import { useEffect } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { notFound, useParams, useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { Address } from "viem";
import Link from "next/link";
import { SignInGate } from "@/components/SignInGate";
import {
  useConsentRules,
  useHeartbeatConfig,
  useIsHeartbeatMissed,
  useHasAttestedDeath,
  useAttestDeath,
} from "@/hooks/useConsentToken";
import { useWatchDeathAttestation, useWatchStateChange } from "@/hooks/useContractEvents";
import { Candle } from "@/components/svg/Candle";
import { Skull } from "@/components/svg/Skull";
import { Bolt } from "@/components/svg/Bolt";
import { HoldButton } from "@/components/HoldButton";
import { TxError } from "@/components/site/TxError";

enum State {
  ALIVE = 0,
  DECEASED = 1,
}

export default function AttestDeathPage() {
  const { authenticated } = usePrivy();
  const { address } = useAccount();
  const params = useParams();
  const router = useRouter();
  // A mistyped id gets the headstone 404, not a crash
  if (!/^\d+$/.test(String(params.tokenId))) notFound();
  const tokenId = BigInt(params.tokenId as string);

  // Contract reads
  const { data: consentRules } = useConsentRules(tokenId);
  const { data: heartbeatConfig, refetch: refetchHeartbeat } = useHeartbeatConfig(tokenId);
  const { data: isHeartbeatMissed } = useIsHeartbeatMissed(tokenId);
  const { data: hasAttested, refetch: refetchAttestation } = useHasAttestedDeath(
    tokenId,
    address as Address
  );

  // Contract writes
  const { attestDeath, isPending: isAttesting, isSuccess, error: attestError } = useAttestDeath();

  // Parse rules
  const state = consentRules?.state || 0;

  // Parse heartbeat config
  const heirs = heartbeatConfig?.[2] || [];
  const heirThreshold = heartbeatConfig?.[3] || BigInt(0);
  const attestationCount = heartbeatConfig?.[4] || BigInt(0);

  // Check if current user is heir
  const isHeir = heirs.some((h) => h.toLowerCase() === address?.toLowerCase());

  // Watch for attestation events
  useWatchDeathAttestation(tokenId, (heir, count) => {
    refetchHeartbeat();
    refetchAttestation();
  });

  // Watch for state change
  useWatchStateChange(tokenId, (newState) => {
    if (newState === State.DECEASED) {
      router.push(`/consent/${tokenId}`);
    }
  });

  // Redirect on success
  useEffect(() => {
    if (isSuccess) {
      refetchAttestation();
      refetchHeartbeat();
    }
  }, [isSuccess, refetchAttestation, refetchHeartbeat]);

  const handleAttest = () => {
    attestDeath(tokenId);
  };

  if (!authenticated) {
    return <SignInGate reason="Heirs sign in to attest a death. Only heirs named in the consent token can attest." />;
  }

  const panel = (title: string, body: string, action: React.ReactNode, icon?: React.ReactNode) => (
    <main className="container flex min-h-[78vh] items-center justify-center py-16">
      <div className="max-w-lg text-center animate-rise">
        {icon && <div className="mb-6 flex justify-center text-ash-200">{icon}</div>}
        <h1 className="text-display-md text-bone">{title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-ash-200">{body}</p>
        <div className="mt-8 flex justify-center">{action}</div>
      </div>
    </main>
  );

  if (!consentRules || !heartbeatConfig) {
    return (
      <main className="container flex min-h-[70vh] items-center justify-center">
        <p className="font-display text-2xl text-ash-400" role="status">Reading the registry…</p>
      </main>
    );
  }

  if (!isHeir) {
    return panel(
      "This is not your vigil",
      "Only the heirs named in this consent token can confirm a death.",
      <Link href={`/consent/${tokenId}`} className="btn-secondary">Back to the token</Link>
    );
  }

  if (state === State.DECEASED) {
    return panel(
      "Already at rest",
      "Enough heirs have confirmed. The token has passed to the estate.",
      <Link href={`/estate/${tokenId}`} className="btn-primary">Open the estate</Link>,
      <Skull className="h-12 w-12" />
    );
  }

  if (!isHeartbeatMissed) {
    return panel(
      "Their heart still beats",
      "The owner answered within their interval. Nobody can attest while they keep answering.",
      <Link href={`/consent/${tokenId}`} className="btn-secondary">Back to the token</Link>,
      <Bolt className="h-12 w-12 text-amber" />
    );
  }

  const lit = Number(attestationCount);
  const needed = Number(heirThreshold);
  const last = lit === needed - 1 && !hasAttested;

  return (
    <main className="container pb-28 pt-14">
      <TxError error={attestError} fallback="Your candle would not light. Try again." />
      <div className="mx-auto max-w-3xl text-center">
        <p className="eyebrow">Consent token #{tokenId.toString()} · heartbeat missed</p>
        <h1 className="mt-5 text-display-xl text-bone">
          Light a <span className="text-ember">candle</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-ash-200">
          Their heartbeat has stopped. {needed} of {heirs.length} heirs must confirm the death before anything
          changes. Each confirmation lights a candle.
        </p>

        <div className="mt-14 flex items-end justify-center gap-8 sm:gap-12">
          {heirs.map((heir, i) => {
            const mine = heir.toLowerCase() === address?.toLowerCase();
            return (
              <div key={heir} className="flex flex-col items-center gap-3">
                <Candle lit={i < lit} className="h-28 w-14 sm:h-36 sm:w-16" />
                <span className="font-mono text-[0.7rem] text-ash-400">
                  {heir.slice(0, 6)}…{heir.slice(-4)}
                </span>
                {mine && <span className="text-xs font-medium text-amber">You</span>}
              </div>
            );
          })}
        </div>
        <p className="mt-6 font-display text-3xl text-bone" aria-live="polite">
          {lit} of {needed} confirmed
        </p>

        <div className="mx-auto mt-12 max-w-md">
          {hasAttested ? (
            <p className="rounded-lg border border-amber/30 bg-amber/10 px-5 py-4 text-amber">
              Your candle is lit. Waiting for {Math.max(0, needed - lit)} more.
            </p>
          ) : (
            <>
              <HoldButton onConfirm={handleAttest} disabled={isAttesting}>
                {isAttesting ? "Lighting your candle…" : "Hold to confirm their death"}
              </HoldButton>
              <p className="mt-4 text-sm text-ash-400">
                {last
                  ? "Yours is the last confirmation needed. Their consent becomes a headstone and passes to the heirs."
                  : "This cannot be undone. Only confirm what you know."}
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
