"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSignMessage, useWaitForTransactionReceipt } from "wagmi";
import { encodeAbiParameters, zeroAddress, zeroHash, type Address, type Hex } from "viem";
import { isOn } from "@config/features";
import { useDnrWrite } from "@/hooks/useDnrWrite";
import { PQ_KEY_MESSAGE, keysFromWalletSignature, signDocument } from "@/lib/pq";
import { readOnchainDocument } from "@/lib/pqChain";
import { friendlyError } from "@/lib/errors";
import { TxError } from "@/components/site/TxError";
import { useSetVaultIndex } from "@/hooks/useVaultIndex";

const EAS = process.env.NEXT_PUBLIC_EAS_ADDRESS as Address | undefined;
const PQ_SCHEMA = process.env.NEXT_PUBLIC_PQ_SCHEMA as Hex | undefined;

const easAttestAbi = [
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
] as const;

/**
 * Spec 15, owner while alive: sign the consent record with a post-quantum key (ML-DSA-65, derived
 * in the browser from one wallet signature), store the bundle, and anchor its hash on EAS.
 */
export function PqConsentPanel({ tokenId }: { tokenId: bigint }) {
  const { signMessageAsync } = useSignMessage();
  const anchor = useDnrWrite();
  const receipt = useWaitForTransactionReceipt({ hash: anchor.data });
  const [step, setStep] = useState<"idle" | "signing" | "storing" | "anchoring">("idle");
  const [error, setError] = useState("");
  // Spec 12: the bundle is also pinned on IPFS; once anchored, point the chain at the new vault index
  const vaultIndex = useSetVaultIndex();
  const [indexCid, setIndexCid] = useState<string | undefined>();

  useEffect(() => {
    if (receipt.isSuccess || anchor.error) setStep("idle");
    if (receipt.isSuccess && indexCid) {
      vaultIndex.setVaultIndex(tokenId, indexCid);
      setIndexCid(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt.isSuccess, anchor.error]);

  if (!isOn("pqConsent") || !EAS || !PQ_SCHEMA) return null;

  const run = async () => {
    setError("");
    try {
      setStep("signing");
      const document = await readOnchainDocument(tokenId);
      if (!document) throw new Error("The record could not be read from the chain. Try again in a moment.");
      const keys = keysFromWalletSignature(await signMessageAsync({ message: PQ_KEY_MESSAGE }));
      const bundle = signDocument(document, keys);

      setStep("storing");
      const res = await fetch("/api/pq", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bundle }) });
      const out = await res.json();
      if (!res.ok) throw Object.assign(new Error(out.message || "Could not store the signature"), { code: out.error });

      setIndexCid(out.indexCid);
      setStep("anchoring");
      anchor.writeContract({
        address: EAS!,
        abi: easAttestAbi,
        functionName: "attest",
        args: [
          {
            schema: PQ_SCHEMA!,
            data: {
              recipient: zeroAddress,
              expirationTime: 0n,
              revocable: true,
              refUID: zeroHash,
              data: encodeAbiParameters([{ type: "uint256" }, { type: "bytes32" }], [tokenId, out.hash as Hex]),
              value: 0n,
            },
          },
        ],
      });
    } catch (e) {
      setStep("idle");
      setError(friendlyError(e, "The record could not be signed. Try again."));
    }
  };

  const label =
    step === "signing" ? "Deriving your key…" : step === "storing" ? "Storing the signature…" : step === "anchoring" || receipt.isLoading ? "Anchoring on chain…" : receipt.isSuccess ? "Signed again" : "Sign with a post-quantum key";

  return (
    <section className="card mt-16">
      <TxError error={anchor.error} />
      <p className="eyebrow">Post-quantum signature</p>
      <h2 className="mt-2 font-display text-3xl text-bone">Make your consent hard to forge, even later</h2>
      <p className="mt-3 max-w-2xl text-sm text-ash-400">
        Wallet signatures could one day be forged by a quantum computer. This signs your current rules with ML-DSA (FIPS 204) and
        anchors the signature on chain. It protects the record of what you agreed to; your sealed memories are still protected by
        classical cryptography. If you change your rules, sign again.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-bone">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button className="btn-primary" disabled={step !== "idle" || receipt.isLoading} onClick={run}>
          {label}
        </button>
        <Link href={`/verify/${tokenId}`} className="text-sm text-ash-200 underline decoration-bone/30 underline-offset-4 hover:text-bone">
          Check the signature
        </Link>
      </div>
    </section>
  );
}
