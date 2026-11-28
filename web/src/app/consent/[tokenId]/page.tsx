"use client";

import { useState, useEffect } from "react";
import { notFound, useParams } from "next/navigation";
import { useAccount } from "wagmi";
import Link from "next/link";
import {
  useConsentRules,
  useHeartbeatConfig,
  useIsHeartbeatMissed,
  useTokenOwner,
  useSendHeartbeat,
} from "@/hooks/useConsentToken";
import { useWatchHeartbeat, useWatchStateChange } from "@/hooks/useContractEvents";
import { ECGLine } from "@/components/svg/ECGLine";
import { CountdownRing } from "@/components/svg/CountdownRing";
import { Headstone } from "@/components/svg/Headstone";
import { JackOLantern } from "@/components/spooky/JackOLantern";
import { Candle } from "@/components/svg/Candle";
import { Skull } from "@/components/svg/Skull";
import { Bolt } from "@/components/svg/Bolt";
import { Check } from "@/components/svg/Check";
import { VaultUpload } from "@/components/VaultUpload";
import { TxError } from "@/components/site/TxError";
import { DeathClaim } from "@/components/flags/DeathClaim";
import { RslExport } from "@/components/flags/RslTools";
import { EstateOwnerPanel } from "@/components/flags/Estate";
import { PqConsentPanel } from "@/components/flags/PqConsent";
import { PrivateRulesCard, usePrivateCommitment } from "@/components/flags/PrivateRules";
import { VoiceSample } from "@/components/flags/VoiceSample";
import { ALL_SCOPES } from "@/lib/privateRules";

// ConsentToken.ESTATE_CUSTODY: holds the token once the owner is DECEASED
const ESTATE_CUSTODY = "0xdead0000000000000000000000000000decea5ed";

enum State {
  ALIVE = 0,
  DECEASED = 1,
}

const AUDIENCE_LABEL = ["Family only", "Anyone", "Do not resurrect"];
const PURPOSE_LABEL = ["Private", "Commercial"];

enum Audience {
  FAMILY_ONLY = 0,
  ANYONE = 1,
  DO_NOT_RESURRECT = 2,
}

enum Purpose {
  PRIVATE = 0,
  COMMERCIAL = 1,
}

export default function ConsentTokenPage() {
  const { address } = useAccount();
  const params = useParams();
  // A mistyped id gets the headstone 404, not a crash
  if (!/^\d+$/.test(String(params.tokenId))) notFound();
  const tokenId = BigInt(params.tokenId as string);

  // Contract reads
  const { data: consentRules, refetch: refetchRules } = useConsentRules(tokenId);
  const { data: heartbeatConfig, refetch: refetchHeartbeat } = useHeartbeatConfig(tokenId);
  const { data: isHeartbeatMissed } = useIsHeartbeatMissed(tokenId);
  const { data: tokenOwner } = useTokenOwner(tokenId);

  // Contract writes
  const { sendHeartbeat, isPending: isSendingHeartbeat, error: heartbeatError } = useSendHeartbeat();

  // Local state
  const [heartbeatProgress, setHeartbeatProgress] = useState(0);

  // Parse consent rules
  // Spec 11: with private rules the chain stores no scopes, audience or purpose
  const privateCommitment = usePrivateCommitment(tokenId);
  const scopes = consentRules?.scopes || [];
  const audience = consentRules?.audience || 0;
  const purpose = consentRules?.purpose || 0;
  const expiry = consentRules?.expiry || BigInt(0);
  const state = consentRules?.state || 0;

  // Parse heartbeat config
  const lastHeartbeat = heartbeatConfig?.[0] || BigInt(0);
  const interval = heartbeatConfig?.[1] || BigInt(60);
  const heirs = heartbeatConfig?.[2] || [];
  const heirThreshold = heartbeatConfig?.[3] || BigInt(0);
  const attestationCount = heartbeatConfig?.[4] || BigInt(0);

  // Check if current user is owner
  const isOwner = tokenOwner?.toLowerCase() === address?.toLowerCase();

  // Calculate heartbeat progress
  useEffect(() => {
    if (state === State.DECEASED) return;

    const updateProgress = () => {
      const now = Math.floor(Date.now() / 1000);
      const elapsed = now - Number(lastHeartbeat);
      const progress = Math.min(elapsed / Number(interval), 1);
      setHeartbeatProgress(1 - progress); // Inverted: 1 = full, 0 = missed
    };

    updateProgress();
    const timer = setInterval(updateProgress, 1000);
    return () => clearInterval(timer);
  }, [lastHeartbeat, interval, state]);

  // Watch contract events
  useWatchHeartbeat(tokenId, (timestamp) => {
    refetchHeartbeat();
    setHeartbeatProgress(1);
  });

  useWatchStateChange(tokenId, (newState) => {
    refetchRules();
    refetchHeartbeat();
  });

  const handleSendHeartbeat = () => {
    sendHeartbeat(tokenId);
  };

  // Public view: rules, heartbeat state and heirs are on-chain. Owner-only controls check isOwner.
  if (!consentRules) {
    return (
      <main className="container flex min-h-[70vh] items-center justify-center">
        <p className="font-display text-2xl text-ash-400" role="status">Reading the registry…</p>
      </main>
    );
  }

  const deceased = state === State.DECEASED;
  const missed = !deceased && !!isHeartbeatMissed;
  const dnr = audience === Audience.DO_NOT_RESURRECT;
  const headline = deceased ? "At rest" : missed ? "No answer" : "Still here";
  const sub = deceased
    ? "Their heirs confirmed it. The rules below are now fixed, and only the heirs may act on them."
    : missed
      ? "The heartbeat has lapsed. Nothing opens until enough heirs confirm."
      : "The heartbeat is alive, so nobody can open anything.";

  return (
    <main className="container pb-28 pt-14">
      <TxError error={heartbeatError} fallback="Your check-in did not reach the chain. Try again." />
      {/* State */}
      <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="eyebrow">Consent token #{tokenId.toString()}</p>
            <span className={deceased ? "badge-deceased" : missed ? "badge-revoked no-underline" : "badge-alive"}>
              {deceased ? <Skull className="h-3.5 w-3.5" /> : <Bolt className="h-3.5 w-3.5" />}
              {deceased ? "Deceased" : missed ? "Heartbeat missed" : "Alive"}
            </span>
          </div>
          <h1 className={`mt-5 text-display-xl ${deceased ? "text-bone" : missed ? "text-ash-200" : "text-bone"}`}>
            {headline}
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ash-200">{sub}</p>
          <p className="mt-4 break-all font-mono text-xs text-ash-400">
            {tokenOwner?.toLowerCase() === ESTATE_CUSTODY
              ? "Held in estate custody: control has passed to the heirs"
              : `Owner ${tokenOwner ?? "…"}`}
          </p>
          {deceased && (
            <Link href={`/estate/${tokenId}`} className="btn-primary mt-8">
              Open the estate
            </Link>
          )}
          {missed && (
            <Link href={`/consent/${tokenId}/attest`} className="btn-primary mt-8">
              Heirs: attest
            </Link>
          )}
        </div>

        <div className="relative flex justify-center">
          {deceased && <JackOLantern className="absolute bottom-2 left-[8%] z-20 h-16 w-20" />}
          {deceased && <JackOLantern mood="gape" className="absolute bottom-4 right-[10%] z-20 h-11 w-14" />}
          {deceased ? (
            <Headstone
              epitaph={
                dnr
                  ? ["DO NOT", "RESURRECT", "", `Token #${tokenId.toString()}`]
                  : privateCommitment
                  ? [`Token #${tokenId.toString()}`, "", "Rules sealed", "Known only to", "the heirs", `Until ${new Date(Number(expiry) * 1000).getFullYear()}`]
                  : [
                      `Token #${tokenId.toString()}`,
                      ...scopes.map((x: string) => `${x}: yes`),
                      AUDIENCE_LABEL[audience],
                      PURPOSE_LABEL[purpose] + " only",
                      `Until ${new Date(Number(expiry) * 1000).getFullYear()}`,
                    ]
              }
              className="h-[380px] w-[280px] animate-rise"
            />
          ) : (
            <div className="w-full max-w-md rounded-2xl border border-bone/[0.08] bg-ash-900 p-6">
              <div className="flex items-center gap-5">
                <ECGLine isAlive={!missed} className="h-20 flex-1" />
                <CountdownRing progress={heartbeatProgress} className="h-28 w-28 shrink-0" />
              </div>
              <p className="mt-4 font-mono text-xs text-ash-400">
                Every {Number(interval)}s · last beat {new Date(Number(lastHeartbeat) * 1000).toLocaleTimeString()}
              </p>
              {isOwner && (
                <button onClick={handleSendHeartbeat} disabled={isSendingHeartbeat} className="btn-primary mt-5 w-full">
                  {isSendingHeartbeat ? "Beating…" : "I am still here"}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Spec 8: the claim on a death-proof token */}
      <DeathClaim
        tokenId={tokenId}
        alive={state === State.ALIVE}
        isOwner={isOwner}
        onFinalized={() => {
          refetchRules();
          refetchHeartbeat();
        }}
      />

      {/* Spec 9: the owner sets up the estate while alive */}
      {state === State.ALIVE && isOwner && <EstateOwnerPanel tokenId={tokenId} heirs={heirs} />}

      {/* Spec 15: the owner signs the record with a post-quantum key */}
      {state === State.ALIVE && isOwner && <PqConsentPanel tokenId={tokenId} />}

      {/* Owner, while alive: seal memories */}
      {state === State.ALIVE && isOwner && (
        <div className="mt-16">
          <VaultUpload tokenId={tokenId} scopes={privateCommitment ? ALL_SCOPES : scopes} />
          {(privateCommitment || scopes.includes("voice")) && <VoiceSample tokenId={tokenId} />}
        </div>
      )}

      {/* Rules and heirs */}
      <section className="mt-20 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <p className="eyebrow">The rules</p>
          {privateCommitment ? (
            <PrivateRulesCard
              tokenId={tokenId}
              commitment={privateCommitment}
              expiry={expiry}
              isOwner={isOwner}
              isHeir={heirs.some((h) => h.toLowerCase() === address?.toLowerCase())}
              alive={state === State.ALIVE}
            />
          ) : (
            <>
          <dl className="mt-6 divide-y divide-border/70">
            {[
              ["May be recreated", scopes.length ? scopes.join(", ") : "nothing"],
              ["Who may summon", AUDIENCE_LABEL[audience]],
              ["For what", PURPOSE_LABEL[purpose]],
              ["Rules expire", new Date(Number(expiry) * 1000).toLocaleDateString()],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-sm text-ash-400">{k}</dt>
                <dd className={`text-right font-display text-xl capitalize text-bone`}>{v}</dd>
              </div>
            ))}
          </dl>
          <RslExport
            tokenId={tokenId}
            scopes={scopes}
            audience={audience}
            purpose={purpose}
            expiry={expiry}
            heirThreshold={heirThreshold}
            heirCount={heirs.length}
          />
            </>
          )}
        </div>

        <div className="card">
          <p className="eyebrow">The heirs</p>
          <p className="mt-2 text-sm text-ash-400">
            {heirThreshold.toString()} of {heirs.length} must confirm. {deceased ? "They did." : `${attestationCount.toString()} so far.`}
          </p>
          <div className="mt-6 flex items-end gap-4" aria-hidden="true">
            {heirs.map((_, i) => (
              <Candle key={i} lit={deceased || i < Number(attestationCount)} className="h-16 w-8" />
            ))}
          </div>
          <ul className="mt-6 space-y-2">
            {heirs.map((heir: string) => (
              <li key={heir} className="truncate rounded-lg border border-bone/[0.08] bg-ash-800 px-3 py-2 font-mono text-xs text-ash-200">
                {heir}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
