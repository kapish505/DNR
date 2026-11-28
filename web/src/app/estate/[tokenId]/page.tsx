"use client";

import { JackOLantern } from "@/components/spooky/JackOLantern";
import { useState, useEffect } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { notFound, useParams } from "next/navigation";
import { useAccount } from "wagmi";
import Link from "next/link";
import { SignInGate } from "@/components/SignInGate";
import { Address, isAddress } from "viem";
import {
  useConsentRules,
  useHeartbeatConfig,
  useIsHeartbeatMissed,
  useTokenOwner,
  useSendHeartbeat,
  useAttestDeath,
  useHasAttestedDeath,
} from "@/hooks/useConsentToken";
import {
  useProposePass,
  useApprovePass,
  useRevokePass,
  useIsPassValid,
  usePassDetails,
} from "@/hooks/useSummoningPass";
import {
  useWatchHeartbeat,
  useWatchDeathAttestation,
  useWatchStateChange,
  useWatchPassMinted,
  useWatchPassRevoked,
} from "@/hooks/useContractEvents";
import { ECGLine } from "@/components/svg/ECGLine";
import { CountdownRing } from "@/components/svg/CountdownRing";
import { Headstone } from "@/components/svg/Headstone";
import { Candle } from "@/components/svg/Candle";
import { Skull } from "@/components/svg/Skull";
import { Bolt } from "@/components/svg/Bolt";
import { HoldButton } from "@/components/HoldButton";
import { useEstateLedger } from "@/hooks/useEstateLedger";
import { TxError } from "@/components/site/TxError";
import { EstateHeirPanel, ProposalFee } from "@/components/flags/Estate";
import { DeathClaim } from "@/components/flags/DeathClaim";
import { RulesList, useOpenRules, usePrivateCommitment } from "@/components/flags/PrivateRules";
import { proveRequest } from "@/lib/privateRulesProver";
import { requestFits, type RuleScope } from "@/lib/privateRules";
import { friendlyError } from "@/lib/errors";

const PURPOSE_LABEL = ["Private", "Commercial"];

enum State {
  ALIVE = 0,
  DECEASED = 1,
}

enum Audience {
  FAMILY_ONLY = 0,
  ANYONE = 1,
}

enum Purpose {
  PRIVATE = 0,
  COMMERCIAL = 1,
}

export default function EstateManagementPage() {
  const { authenticated } = usePrivy();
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
  const { data: hasAttested } = useHasAttestedDeath(tokenId, address as Address);

  // Contract writes
  const { sendHeartbeat, isPending: isSendingHeartbeat, error: heartbeatError } = useSendHeartbeat();
  const { attestDeath, isPending: isAttesting, error: attestError } = useAttestDeath();
  const { proposePass, isPending: isProposing, isSuccess: proposalSuccess, error: proposeTxError } = useProposePass();
  const { revokePass, isPending: isRevoking, isSuccess: revokeSuccess, error: revokeError } = useRevokePass();
  const { approvePass, isPending: isApproving, isSuccess: approveSuccess, error: approveError } = useApprovePass();

  // Local state
  const [proposeError, setProposeError] = useState("");
  const [proposalForm, setProposalForm] = useState({
    grantee: "",
    expiryDays: 7,
    scopes: {} as Record<string, boolean>,
  });
  const [heartbeatProgress, setHeartbeatProgress] = useState(0);

  // Parse consent rules
  const expiry = consentRules?.expiry || BigInt(0);
  // Spec 11: private rules are opened by the heir (Kavach checks canReadRules), never read from the chain
  const privateCommitment = usePrivateCommitment(tokenId);
  const privateRules = useOpenRules(tokenId, privateCommitment, expiry, false);
  const opened = privateRules.opened;
  const scopes: readonly string[] = privateCommitment ? opened?.rules.scopes ?? [] : consentRules?.scopes || [];
  const audience = privateCommitment ? opened?.rules.audience ?? 0 : consentRules?.audience || 0;
  const purpose = privateCommitment ? opened?.rules.purpose ?? 0 : consentRules?.purpose || 0;
  const [proving, setProving] = useState(false);
  const state = consentRules?.state || 0;

  // Parse heartbeat config
  const lastHeartbeat = heartbeatConfig?.[0] || BigInt(0);
  const interval = heartbeatConfig?.[1] || BigInt(60);
  const heirs = heartbeatConfig?.[2] || [];
  const heirThreshold = heartbeatConfig?.[3] || BigInt(0);
  const attestationCount = heartbeatConfig?.[4] || BigInt(0);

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

  useWatchDeathAttestation(tokenId, (heir, count) => {
    refetchHeartbeat();
  });

  useWatchStateChange(tokenId, (newState) => {
    refetchRules();
    refetchHeartbeat();
  });

  // Proposals, approvals and passes, rebuilt from chain history
  const ledger = useEstateLedger(tokenId, state === State.DECEASED);
  const { reload } = ledger;
  useWatchPassMinted(tokenId, () => reload());
  useWatchPassRevoked(tokenId, () => reload());
  useEffect(() => {
    if (proposalSuccess || approveSuccess || revokeSuccess) {
      const t = window.setTimeout(reload, 2500);
      return () => window.clearTimeout(t);
    }
  }, [proposalSuccess, approveSuccess, revokeSuccess, reload]);

  // Check if current user is owner
  const isOwner = tokenOwner?.toLowerCase() === address?.toLowerCase();

  // Check if current user is heir
  const isHeir = heirs.some((h) => h.toLowerCase() === address?.toLowerCase());

  // Initialize scope checkboxes
  useEffect(() => {
    const initial: Record<string, boolean> = {};
    scopes.forEach((scope) => {
      initial[scope] = false;
    });
    setProposalForm((prev) => ({ ...prev, scopes: initial }));
  }, [scopes.length]);

  // Reset form on success
  useEffect(() => {
    if (proposalSuccess) {
      setProposalForm({
        grantee: "",
        expiryDays: 7,
        scopes: {},
      });
    }
  }, [proposalSuccess]);

  const handleSendHeartbeat = () => {
    sendHeartbeat(tokenId);
  };

  const handleAttestDeath = () => {
    attestDeath(tokenId);
  };

  const handleProposePass = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedScopes = Object.entries(proposalForm.scopes)
      .filter(([_, selected]) => selected)
      .map(([scope, _]) => scope);

    if (selectedScopes.length === 0) {
      setProposeError("Choose at least one thing they may hear.");
      return;
    }
    if (!isAddress(proposalForm.grantee.trim())) {
      setProposeError("The grantee must be a wallet address (0x…).");
      return;
    }
    setProposeError("");

    const expiryTimestamp = BigInt(Math.floor(Date.now() / 1000) + proposalForm.expiryDays * 24 * 60 * 60);

    let proof: `0x${string}` | undefined;
    if (privateCommitment) {
      if (!opened) return setProposeError("Open the rules first.");
      const request = { scopes: selectedScopes as RuleScope[], audience: audience as 0 | 1, purpose: purpose as 0 | 1 };
      const unfit = requestFits(opened.rules, request);
      if (unfit) return setProposeError(unfit);
      setProving(true);
      try {
        proof = await proveRequest(opened.rules, opened.salt, privateCommitment, request);
      } catch (err) {
        return setProposeError(friendlyError(err, "The proof could not be made. Try again."));
      } finally {
        setProving(false);
      }
    }

    proposePass({
      consentTokenId: tokenId,
      grantee: proposalForm.grantee.trim() as Address,
      expiry: expiryTimestamp,
      scopes: selectedScopes,
      audience,
      purpose,
      proof,
    });
  };

  const handleRevokePass = (passId: bigint) => {
    revokePass(passId);
  };

  if (!authenticated) {
    return <SignInGate reason="Heirs sign in to manage the estate: propose, approve and revoke summoning passes." />;
  }

  if (!consentRules) {
    return (
      <main className="container flex min-h-[70vh] items-center justify-center">
        <p className="font-display text-2xl text-ash-400" role="status">Opening the estate…</p>
      </main>
    );
  }

  if (!isOwner && !isHeir) {
    return (
      <main className="container flex min-h-[78vh] items-center justify-center py-16">
        <div className="max-w-lg text-center animate-rise">
          <h1 className="text-display-md text-bone">This estate is not yours to keep</h1>
          <p className="mt-5 text-lg text-ash-200">Only the owner and the heirs they named can open it.</p>
          <Link href={`/consent/${tokenId}`} className="btn-secondary mt-8">View the public record</Link>
        </div>
      </main>
    );
  }

  const deceased = state === State.DECEASED;
  const dnr = audience === 2;
  const threshold = Number(heirThreshold);
  const pending = ledger.proposals.filter((p) => !p.executed);

  return (
    <main className="container pb-28 pt-14">
      <TxError error={revokeError || approveError || proposeTxError || attestError || heartbeatError} />
      <header className="grid grid-cols-1 items-end gap-10 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="eyebrow">Estate of consent token #{tokenId.toString()}</p>
          <h1 className="mt-5 text-display-xl text-bone">
            {deceased ? <>The <span className="text-ember">estate</span></> : "Still among us"}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ash-200">
            {deceased
              ? dnr
                ? "They chose not to be resurrected, so no pass can ever be granted."
                : `Grant time-limited passes within their rules. ${threshold} of ${heirs.length} heirs must agree to each one; any one of you can revoke.`
              : "Nothing can be granted while they live. Passes become possible only after the heirs confirm a death."}
          </p>
        </div>
        {deceased && (
          <div className="relative hidden lg:block">
          <JackOLantern className="absolute -left-10 bottom-0 z-20 h-14 w-16" />
          <Headstone
            epitaph={dnr ? ["DO NOT", "RESURRECT"] : privateCommitment && !opened ? [`Token #${tokenId.toString()}`, "", "Rules sealed"] : [`Token #${tokenId.toString()}`, ...scopes.map((x: string) => `${x}: yes`), PURPOSE_LABEL[purpose] + " only"]}
            className="h-60 w-44"
          />
          </div>
        )}
      </header>

      {/* Alive: owner heartbeat, heirs pointed to the vigil */}
      {!deceased && (
        <section className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {isOwner && (
            <div className="card">
              <p className="eyebrow">Your heartbeat</p>
              <div className="mt-5 flex items-center gap-5">
                <ECGLine isAlive={!isHeartbeatMissed} className="h-16 flex-1" />
                <CountdownRing progress={1 - heartbeatProgress} className="h-24 w-24 shrink-0" />
              </div>
              <button onClick={handleSendHeartbeat} disabled={isSendingHeartbeat} className="btn-primary mt-5 w-full">
                {isSendingHeartbeat ? "Beating…" : "I am still here"}
              </button>
            </div>
          )}
          {isHeir && (
            <div className="card">
              <p className="eyebrow">For heirs</p>
              <p className="mt-4 font-display text-3xl text-bone">
                {isHeartbeatMissed ? "The heartbeat has stopped" : "Their heart still beats"}
              </p>
              <p className="mt-3 text-ash-400">
                {isHeartbeatMissed
                  ? `${attestationCount.toString()} of ${threshold} heirs have confirmed.`
                  : "You can confirm a death only after they miss a heartbeat."}
              </p>
              {isHeartbeatMissed && (
                <Link href={`/consent/${tokenId}/attest`} className="btn-primary mt-6">
                  {hasAttested ? "View the vigil" : "Light your candle"}
                </Link>
              )}
            </div>
          )}
        </section>
      )}

      {/* Spec 8: a pending death claim, while the owner is still recorded as alive */}
      <DeathClaim tokenId={tokenId} alive={!deceased} isOwner={isOwner} onFinalized={() => refetchRules()} />

      {/* Spec 9: the estate's balance and each heir's share */}
      {deceased && <EstateHeirPanel tokenId={tokenId} isHeir={isHeir} />}

      {deceased && isHeir && privateCommitment && !opened && (
        <section className="card mt-16">
          <p className="eyebrow">Private rules</p>
          <h2 className="mt-2 font-display text-3xl text-bone">Their rules were kept private</h2>
          <p className="mt-3 max-w-2xl text-sm text-ash-400">
            Only a fingerprint of them is on chain. As an heir you can open them; a pass you propose is checked against them with a
            zero-knowledge proof made on this device, so the rules themselves never leave it.
          </p>
          <button type="button" className="btn-primary mt-6" disabled={privateRules.busy} onClick={privateRules.open}>
            {privateRules.busy ? "Opening…" : "Open the rules"}
          </button>
          {privateRules.error && <p role="alert" className="mt-3 text-sm text-bone">{privateRules.error}</p>}
        </section>
      )}

      {deceased && isHeir && privateCommitment && opened && (
        <section className="card mt-16">
          <p className="eyebrow">Their private rules</p>
          <RulesList rules={opened.rules} />
          {dnr && <p className="mt-4 text-sm text-bone">They said Do Not Resurrect. No pass can be proven.</p>}
        </section>
      )}

      {deceased && !dnr && isHeir && (!privateCommitment || opened) && (
        <section className="mt-16 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.1fr]">
          {/* Grant a pass */}
          <form onSubmit={handleProposePass} className="card space-y-6">
            <div>
              <p className="eyebrow">Grant a pass</p>
              <p className="mt-2 text-sm text-ash-400">
                {threshold > 1 ? `Your proposal counts as the first of ${threshold} approvals.` : "Minted as soon as you propose."}
              </p>
            </div>
            <div>
              <label className="label" htmlFor="grantee">Who may summon</label>
              <input
                id="grantee"
                placeholder="0x… wallet address"
                value={proposalForm.grantee}
                onChange={(e) => setProposalForm({ ...proposalForm, grantee: e.target.value })}
                className="input font-mono text-sm"
                spellCheck={false}
                required
              />
              {audience === 0 && <p className="mt-2 text-xs text-ash-400">Family only: the grantee must be one of the heirs.</p>}
            </div>
            <div>
              <p className="label">What they may hear</p>
              <div className="flex flex-wrap gap-2">
                {scopes.map((scope: string) => {
                  const on = !!proposalForm.scopes[scope];
                  return (
                    <button
                      key={scope}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setProposalForm({ ...proposalForm, scopes: { ...proposalForm.scopes, [scope]: !on } })}
                      className={`h-9 rounded-md border px-3 text-sm capitalize transition-colors duration-150 ${on ? "border-bone/50 bg-bone/10 text-bone" : "border-bone/10 bg-ash-800 text-ash-200 hover:border-bone/20"}`}
                    >
                      {scope}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="label">For how long</p>
              <div className="flex flex-wrap gap-2">
                {[1, 7, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={proposalForm.expiryDays === d}
                    onClick={() => setProposalForm({ ...proposalForm, expiryDays: d })}
                    className={`h-9 rounded-md border px-3 text-sm transition-colors duration-150 ${proposalForm.expiryDays === d ? "border-bone/50 bg-bone/10 text-bone" : "border-bone/10 bg-ash-800 text-ash-200 hover:border-bone/20"}`}
                  >
                    {d === 1 ? "1 day" : `${d} days`}
                  </button>
                ))}
              </div>
            </div>
            {proposeError && <p role="alert" className="text-sm text-bone">{proposeError}</p>}
            <button type="submit" disabled={isProposing || proving} className="btn-primary w-full">
              {proving ? "Proving it fits their rules…" : isProposing ? "Proposing…" : "Propose the pass"}
            </button>
            {privateCommitment && (
              <p className="text-xs text-ash-400">A zero-knowledge proof is made on this device first. It takes a few seconds.</p>
            )}
          </form>

          {/* Awaiting approval */}
          <div className="card">
            <p className="eyebrow">Awaiting the heirs</p>
            {ledger.loading ? (
              <p className="mt-6 text-ash-400">Reading the ledger…</p>
            ) : pending.length === 0 ? (
              <p className="mt-6 font-display text-2xl text-ash-400">No proposals waiting</p>
            ) : (
              <ul className="mt-6 space-y-4">
                {pending.map((p) => {
                  const mine = p.approvers.some((a) => a.toLowerCase() === address?.toLowerCase());
                  return (
                    <li key={p.proposalId.toString()} className="rounded-xl border border-bone/[0.08] bg-ash-800 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-mono text-xs text-ash-200">For {p.grantee.slice(0, 8)}…{p.grantee.slice(-4)}</p>
                        <div className="flex gap-1" aria-label={`${p.approvers.length} of ${threshold} approvals`}>
                          {Array.from({ length: threshold }, (_, i) => (
                            <Candle key={i} lit={i < p.approvers.length} className="h-9 w-5" />
                          ))}
                        </div>
                      </div>
                      <p className="mt-2 text-sm capitalize text-ash-400">
                        {p.scopes.join(", ")} · until {new Date(Number(p.expiry) * 1000).toLocaleDateString()}
                      </p>
                      <ProposalFee tokenId={tokenId} proposalId={p.proposalId} purpose={p.purpose} />
                      {mine ? (
                        <p className="mt-3 text-sm text-amber">You approved. Waiting for {threshold - p.approvers.length} more.</p>
                      ) : (
                        <button onClick={() => approvePass(p.proposalId)} disabled={isApproving} className="btn-primary mt-3 w-full">
                          {isApproving ? "Approving…" : "Approve this pass"}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {deceased && (
        <section className="mt-16">
          <div className="flex items-end justify-between">
            <div>
              <p className="eyebrow">Summoning passes</p>
              <h2 className="mt-3 text-display-md text-bone">Every candle they lit</h2>
            </div>
          </div>
          {ledger.passIds.length === 0 ? (
            <p className="mt-8 font-display text-2xl text-ash-400">
              {ledger.loading ? "Reading the ledger…" : "No passes yet. The dead are resting."}
            </p>
          ) : (
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {ledger.passIds.map((passId) => (
                <PassCard
                  key={passId.toString()}
                  passId={passId}
                  canRevoke={isHeir}
                  onRevoke={() => handleRevokePass(passId)}
                  isRevoking={isRevoking}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function PassCard({
  passId,
  canRevoke,
  onRevoke,
  isRevoking,
}: {
  passId: bigint;
  canRevoke: boolean;
  onRevoke: () => void;
  isRevoking: boolean;
}) {
  const { data: isValid } = useIsPassValid(passId);
  const { data: passDetails } = usePassDetails(passId);

  if (!passDetails) return <div className="h-48 animate-pulse rounded-2xl border border-bone/[0.08] bg-ash-900" />;

  const { grantee, expiry, scopes, revoked } = passDetails;
  const expiryMs = Number(expiry) * 1000;
  const remaining = expiryMs - Date.now();
  const flameHeight = Math.max(0, Math.min(1, remaining / (30 * 86400 * 1000)));
  const expired = !revoked && remaining <= 0;
  const live = !!isValid && !revoked;
  const status = revoked ? "Revoked" : expired ? "Expired" : live ? "Burning" : "Inactive";

  return (
    <article className={`card flex gap-5 ${live ? "" : "opacity-75"}`}>
      <Candle lit={live} flameHeight={flameHeight} className="h-28 w-14 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-3xl text-bone">Pass #{passId.toString()}</h3>
          <span className={revoked ? "badge-revoked" : live ? "badge-summoned" : "badge-deceased"}>{status}</span>
        </div>
        <p className="mt-2 truncate font-mono text-xs text-ash-400">Grantee {grantee}</p>
        <p className="mt-1 text-sm capitalize text-ash-200">
          {scopes.join(", ")} · {live ? `until ${new Date(expiryMs).toLocaleString()}` : `ended ${new Date(expiryMs).toLocaleDateString()}`}
        </p>
        {live && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Link href={`/seance/${passId}`} className="btn-secondary">Enter the séance</Link>
            {canRevoke && (
              <HoldButton onConfirm={onRevoke} disabled={isRevoking} className="h-11 text-sm">
                {isRevoking ? "Snuffing…" : "Hold to revoke"}
              </HoldButton>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
