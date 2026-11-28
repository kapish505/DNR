"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, useBalance, useBytecode, useReadContract, useReadContracts, useWaitForTransactionReceipt } from "wagmi";
import { formatEther, parseEther, zeroHash, type Address } from "viem";
import { isOn } from "@config/features";
import { estateAccountAbi, summoningPassAbi } from "@/generated/abis";
import { useDnrWrite } from "@/hooks/useDnrWrite";
import { chain } from "@/lib/chain";
import { TxError } from "@/components/site/TxError";

const CONSENT_TOKEN = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;
const SUMMONING_PASS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address;
const REGISTRY = process.env.NEXT_PUBLIC_ERC6551_REGISTRY as Address | undefined;
const IMPLEMENTATION = process.env.NEXT_PUBLIC_ESTATE_IMPLEMENTATION as Address | undefined;

const registryAbi = [
  {
    type: "function",
    name: "createAccount",
    stateMutability: "nonpayable",
    inputs: [
      { name: "implementation", type: "address" },
      { name: "salt", type: "bytes32" },
      { name: "chainId", type: "uint256" },
      { name: "tokenContract", type: "address" },
      { name: "tokenId", type: "uint256" },
    ],
    outputs: [{ name: "account", type: "address" }],
  },
] as const;

/** The token's ERC-6551 estate: its address (computed), whether it exists, and its balance */
function useEstate(tokenId: bigint) {
  const { data: estate } = useReadContract({ address: SUMMONING_PASS, abi: summoningPassAbi, functionName: "estateOf", args: [tokenId] });
  const { data: code, refetch: refetchCode } = useBytecode({ address: estate as Address | undefined, query: { enabled: !!estate } });
  const { data: balance, refetch: refetchBalance } = useBalance({ address: estate as Address | undefined, query: { enabled: !!estate, refetchInterval: 10_000 } });
  return { estate: estate as Address | undefined, exists: !!code && code !== "0x", balance: balance?.value ?? 0n, refetchCode, refetchBalance };
}

function useTx() {
  const write = useDnrWrite();
  const receipt = useWaitForTransactionReceipt({ hash: write.data });
  return { ...write, busy: write.isPending || receipt.isLoading, done: receipt.isSuccess };
}

/** Spec 9, owner while alive: create the estate, set a minimum fee for commercial passes, set heirs' shares */
export function EstateOwnerPanel({ tokenId, heirs }: { tokenId: bigint; heirs: readonly Address[] }) {
  const { estate, exists, refetchCode } = useEstate(tokenId);
  const create = useTx();
  const fee = useTx();
  const shares = useTx();
  const { data: minimumFee, refetch: refetchFee } = useReadContract({
    address: estate, abi: estateAccountAbi, functionName: "minimumFee", query: { enabled: exists },
  });
  const [feeInput, setFeeInput] = useState("");
  const [pcts, setPcts] = useState<string[]>([]);
  const [shareError, setShareError] = useState("");

  useEffect(() => setPcts(heirs.map(() => (100 / Math.max(heirs.length, 1)).toFixed(2).replace(/\.00$/, ""))), [heirs]);
  useEffect(() => { if (create.done) refetchCode(); }, [create.done, refetchCode]);
  useEffect(() => { if (fee.done) refetchFee(); }, [fee.done, refetchFee]);

  if (!isOn("estateWallet") || !REGISTRY || !IMPLEMENTATION) return null;

  const saveShares = () => {
    setShareError("");
    const bps = pcts.map((p) => Math.round(parseFloat(p || "0") * 100));
    if (bps.some((b) => !Number.isFinite(b) || b < 0)) return setShareError("Shares must be numbers.");
    if (bps.reduce((a, b) => a + b, 0) !== 10_000) return setShareError("Shares must add up to exactly 100%.");
    const named = heirs.filter((_, i) => bps[i] > 0);
    shares.writeContract({
      address: estate!, abi: estateAccountAbi, functionName: "setShares",
      args: [named, bps.filter((b) => b > 0)], estates: [estate!],
    });
  };

  return (
    <section className="card mt-16">
      <TxError error={create.error || fee.error || shares.error} />
      <p className="eyebrow">Your estate</p>
      <h2 className="mt-2 font-display text-3xl text-bone">If someone profits from you, your heirs are paid</h2>
      <p className="mt-3 max-w-2xl text-sm text-ash-400">
        Your record gets its own account (ERC-6551). Commercial passes must pay into it, and after you die each heir withdraws
        their share. Private passes stay free. Nobody, including your heirs, can spend it any other way.
      </p>

      {!exists ? (
        <button
          className="btn-primary mt-6"
          disabled={create.busy || !estate}
          onClick={() =>
            create.writeContract({
              address: REGISTRY, abi: registryAbi, functionName: "createAccount",
              args: [IMPLEMENTATION, zeroHash, BigInt(chain.id), CONSENT_TOKEN, tokenId],
            })
          }
        >
          {create.busy ? "Opening…" : "Open my estate"}
        </button>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <p className="label">Minimum fee for a commercial pass</p>
            <p className="font-display text-2xl text-bone">{minimumFee !== undefined ? `${formatEther(minimumFee as bigint)} ETH` : "…"}</p>
            <div className="mt-3 flex gap-2">
              <input value={feeInput} onChange={(e) => setFeeInput(e.target.value)} placeholder="0.01" inputMode="decimal" className="input" aria-label="Minimum fee in ETH" />
              <button
                className="btn-secondary"
                disabled={fee.busy || !feeInput}
                onClick={() => {
                  try {
                    fee.writeContract({ address: estate!, abi: estateAccountAbi, functionName: "setMinimumFee", args: [parseEther(feeInput)], estates: [estate!] });
                  } catch {
                    setShareError("The fee must be a number of ETH, e.g. 0.01.");
                  }
                }}
              >
                {fee.busy ? "Saving…" : "Set fee"}
              </button>
            </div>
          </div>
          <div>
            <p className="label">How your heirs share it</p>
            <ul className="mt-2 space-y-2">
              {heirs.map((h, i) => (
                <li key={h} className="flex items-center gap-2">
                  <span className="flex-1 truncate font-mono text-xs text-ash-200">{h}</span>
                  <input
                    value={pcts[i] ?? ""}
                    onChange={(e) => setPcts((p) => p.map((x, j) => (j === i ? e.target.value : x)))}
                    className="input w-20 text-right"
                    inputMode="decimal"
                    aria-label={`Share for heir ${i + 1}, percent`}
                  />
                  <span className="text-sm text-ash-400">%</span>
                </li>
              ))}
            </ul>
            {shareError && <p role="alert" className="mt-2 text-sm text-bone">{shareError}</p>}
            <button className="btn-secondary mt-3" disabled={shares.busy} onClick={saveShares}>
              {shares.busy ? "Saving…" : shares.done ? "Saved" : "Save shares"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Spec 9, heirs after death: the estate's balance and your share */
export function EstateHeirPanel({ tokenId, isHeir }: { tokenId: bigint; isHeir: boolean }) {
  const { address } = useAccount();
  const { estate, exists, balance, refetchBalance } = useEstate(tokenId);
  const withdraw = useTx();
  const { data, refetch } = useReadContracts({
    contracts: [
      { address: estate, abi: estateAccountAbi, functionName: "releasable", args: [address as Address] },
      { address: estate, abi: estateAccountAbi, functionName: "shareOf", args: [address as Address] },
      { address: estate, abi: estateAccountAbi, functionName: "totalReleased" },
    ],
    query: { enabled: exists && !!address },
  });
  useEffect(() => {
    if (withdraw.done) {
      refetch();
      refetchBalance();
    }
  }, [withdraw.done, refetch, refetchBalance]);

  if (!isOn("estateWallet") || !exists) return null;
  const releasable = (data?.[0]?.result as bigint | undefined) ?? 0n;
  const share = Number((data?.[1]?.result as bigint | undefined) ?? 0n) / 100;
  const paidOut = (data?.[2]?.result as bigint | undefined) ?? 0n;

  return (
    <section className="card mt-16">
      <TxError error={withdraw.error} />
      <p className="eyebrow">The estate</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-display text-4xl text-bone">{formatEther(balance)} ETH</p>
          <p className="mt-1 text-sm text-ash-400">held now · {formatEther(paidOut)} ETH paid to heirs so far</p>
        </div>
        {isHeir && (
          <div className="text-right">
            <p className="text-sm text-ash-200">Your share: {share}% · ready: {formatEther(releasable)} ETH</p>
            <button
              className="btn-primary mt-2"
              disabled={withdraw.busy || releasable === 0n}
              onClick={() => withdraw.writeContract({ address: estate!, abi: estateAccountAbi, functionName: "withdraw", args: [], estates: [estate!] })}
            >
              {withdraw.busy ? "Withdrawing…" : "Withdraw my share"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Spec 9, on a commercial proposal: the fee the estate requires, and paying it (usually the grantee) */
export function ProposalFee({ tokenId, proposalId, purpose }: { tokenId: bigint; proposalId: bigint; purpose: number }) {
  const pay = useTx();
  const { data } = useReadContracts({
    contracts: [
      { address: SUMMONING_PASS, abi: summoningPassAbi, functionName: "requiredFee", args: [tokenId] },
      { address: SUMMONING_PASS, abi: summoningPassAbi, functionName: "feePaid", args: [proposalId] },
    ],
    query: { refetchInterval: 10_000 },
  });
  const required = (data?.[0]?.result as bigint | undefined) ?? 0n;
  const paid = useMemo(() => ((data?.[1]?.result as readonly [bigint, Address] | undefined)?.[0] ?? 0n), [data]);
  if (!isOn("estateWallet") || purpose !== 1 || required === 0n) return null;
  const missing = required > paid ? required - paid : 0n;

  return (
    <div className="mt-3 rounded-lg border border-bone/10 p-3 text-sm">
      <TxError error={pay.error} />
      <p className="text-ash-200">
        Commercial: the estate asks {formatEther(required)} ETH. {missing === 0n ? "Paid." : `${formatEther(missing)} ETH still due before the last approval.`}
      </p>
      {missing > 0n && (
        <button
          className="btn-secondary mt-2"
          disabled={pay.busy}
          onClick={() => pay.writeContract({ address: SUMMONING_PASS, abi: summoningPassAbi, functionName: "payPassFee", args: [proposalId], value: missing })}
        >
          {pay.busy ? "Paying…" : `Pay ${formatEther(missing)} ETH to the estate`}
        </button>
      )}
    </div>
  );
}
