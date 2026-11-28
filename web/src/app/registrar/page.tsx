"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { useAccount, useReadContract, useWaitForTransactionReceipt } from "wagmi";
import { encodeAbiParameters, parseEventLogs, zeroAddress, zeroHash, type Address, type Hex } from "viem";
import { consentTokenAbi } from "@/generated/abis";
import { useDnrWrite } from "@/hooks/useDnrWrite";
import { SignInGate } from "@/components/SignInGate";
import { TxError } from "@/components/site/TxError";

const CONSENT_TOKEN = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;
const EAS = process.env.NEXT_PUBLIC_EAS_ADDRESS as Address | undefined;
const SCHEMA = process.env.NEXT_PUBLIC_DEATH_SCHEMA as Hex | undefined;

// EAS attest() and its Attested event (ethereum-attestation-service/eas-contracts)
const easAbi = [
  {
    type: "function",
    name: "attest",
    stateMutability: "payable",
    inputs: [
      {
        name: "request",
        type: "tuple",
        components: [
          { name: "schema", type: "bytes32" },
          {
            name: "data",
            type: "tuple",
            components: [
              { name: "recipient", type: "address" },
              { name: "expirationTime", type: "uint64" },
              { name: "revocable", type: "bool" },
              { name: "refUID", type: "bytes32" },
              { name: "data", type: "bytes" },
              { name: "value", type: "uint256" },
            ],
          },
        ],
      },
    ],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "event",
    name: "Attested",
    inputs: [
      { name: "recipient", type: "address", indexed: true },
      { name: "attester", type: "address", indexed: true },
      { name: "uid", type: "bytes32", indexed: false },
      { name: "schemaUID", type: "bytes32", indexed: true },
    ],
  },
] as const;

/**
 * Spec 8: the registrar (a stand-in for a death registry or notary) confirms a death on the
 * Ethereum Attestation Service, then attaches that attestation to the token's open claim.
 */
function Registrar() {
  const { authenticated } = usePrivy();
  const { address } = useAccount();
  const params = useSearchParams();
  const [tokenInput, setTokenInput] = useState(params.get("token") ?? "");
  const tokenId = /^\d+$/.test(tokenInput.trim()) ? BigInt(tokenInput.trim()) : undefined;

  const { data, refetch } = useReadContract({
    address: CONSENT_TOKEN,
    abi: consentTokenAbi,
    functionName: "getDeathProof",
    args: tokenId !== undefined ? [tokenId] : undefined,
    query: { enabled: tokenId !== undefined, refetchInterval: 8_000 },
  });

  const attest = useDnrWrite();
  const attestReceipt = useWaitForTransactionReceipt({ hash: attest.data });
  const submit = useDnrWrite();
  const submitReceipt = useWaitForTransactionReceipt({ hash: submit.data });

  // Step 2 follows step 1: attach the new attestation to the claim
  useEffect(() => {
    if (!attestReceipt.data || tokenId === undefined || submit.data || submit.isPending) return;
    const uid = (parseEventLogs({ abi: easAbi, logs: attestReceipt.data.logs, eventName: "Attested" })[0] as { args: { uid: Hex } } | undefined)?.args.uid;
    if (uid) submit.writeContract({ address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: "submitDeathProof", args: [tokenId, uid], gas: 600_000n });
  }, [attestReceipt.data, tokenId, submit]);

  useEffect(() => {
    if (submitReceipt.isSuccess) refetch();
  }, [submitReceipt.isSuccess, refetch]);

  if (!authenticated) {
    return <SignInGate reason="Registrars sign in to confirm a death. Only the registrar a person named while alive can do this for their record." />;
  }

  const [registrars, , openedAt, , , proofUid] = (data ?? []) as unknown as [readonly Address[], bigint, bigint, bigint, bigint, Hex];
  const named = !!registrars?.some((r) => r.toLowerCase() === address?.toLowerCase());
  const open = (openedAt ?? 0n) > 0n;
  const proven = !!proofUid && proofUid !== zeroHash;
  const busy = attest.isPending || attestReceipt.isLoading || submit.isPending || submitReceipt.isLoading;

  let status = "";
  if (tokenId !== undefined && data) {
    if (!registrars.length) status = "This record does not use death proof: there is nothing for a registrar to confirm.";
    else if (!named) status = "You are not this record's registrar.";
    else if (proven) status = "You have confirmed this death. The owner's time to object is now running.";
    else if (!open) status = "No claim is open. Heirs open one when the heartbeat lapses.";
    else status = "A claim is open and waits for you.";
  }

  return (
    <main className="container max-w-2xl pb-28 pt-14">
      <TxError error={attest.error || submit.error} fallback="The confirmation did not go through. Try again." />
      <p className="eyebrow">Registrar</p>
      <h1 className="mt-3 text-display-lg text-bone">Confirm a death</h1>
      <p className="mt-5 text-lg text-ash-200">
        You were named while they lived to make sure nobody is declared dead by mistake. Confirm only what you have verified:
        your attestation is public and signed by you.
      </p>

      <label className="label mt-10 block" htmlFor="token">Consent record number</label>
      <input id="token" value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="e.g. 4" inputMode="numeric" className="input max-w-xs" />
      {status && <p className="mt-4 text-ash-200" role="status">{status}</p>}

      {tokenId !== undefined && named && open && !proven && EAS && SCHEMA && (
        <button
          className="btn-primary mt-6"
          disabled={busy}
          onClick={() =>
            attest.writeContract({
              address: EAS,
              abi: easAbi,
              functionName: "attest",
              args: [
                {
                  schema: SCHEMA,
                  data: {
                    recipient: zeroAddress,
                    expirationTime: 0n,
                    revocable: true,
                    refUID: zeroHash,
                    data: encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [CONSENT_TOKEN, tokenId]),
                    value: 0n,
                  },
                },
              ],
            })
          }
        >
          {attest.isPending || attestReceipt.isLoading ? "Attesting on EAS…" : submit.isPending || submitReceipt.isLoading ? "Attaching to the claim…" : "Confirm this death"}
        </button>
      )}

      {tokenId !== undefined && (
        <p className="mt-10 text-sm">
          <Link href={`/consent/${tokenId}`} className="text-ash-200 underline decoration-bone/30 underline-offset-4 hover:text-bone">
            View the record
          </Link>
        </p>
      )}
    </main>
  );
}

// useSearchParams needs a Suspense boundary for static rendering
export default function RegistrarPage() {
  return (
    <Suspense fallback={<main className="container min-h-[60vh]" />}>
      <Registrar />
    </Suspense>
  );
}
