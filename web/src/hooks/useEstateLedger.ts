"use client";

import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { summoningPassAbi } from "@/generated/abis";
import { getDeployBlock, logsClient, pagedLogs } from "@/lib/chainStats";

const SUMMONING_PASS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address;

export interface Proposal {
  proposalId: bigint;
  grantee: Address;
  proposer: Address;
  expiry: bigint;
  scopes: readonly string[];
  /** 0 PRIVATE, 1 COMMERCIAL */
  purpose: number;
  approvers: Address[];
  executed: boolean;
  passId?: bigint;
}

/**
 * The estate's history, rebuilt from chain events: every proposal (with who
 * approved it) and every minted pass for one consent token. Survives reloads,
 * unlike listening for live events only.
 */
export function useEstateLedger(consentTokenId: bigint, enabled = true) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [passIds, setPassIds] = useState<bigint[]>([]);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!enabled || !SUMMONING_PASS) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const fromBlock = getDeployBlock();
        const toBlock = await logsClient.getBlockNumber();
        const range = { address: SUMMONING_PASS, abi: summoningPassAbi } as const;

        const [proposed, minted] = await Promise.all([
          pagedLogs(
            (from, to) =>
              logsClient.getContractEvents({ ...range, eventName: "PassProposed", args: { consentTokenId }, fromBlock: from, toBlock: to }),
            fromBlock,
            toBlock
          ),
          pagedLogs(
            (from, to) =>
              logsClient.getContractEvents({ ...range, eventName: "PassMinted", args: { consentTokenId }, fromBlock: from, toBlock: to }),
            fromBlock,
            toBlock
          ),
        ]);

        const ids = proposed.map((l) => l.args.proposalId as bigint);
        const approvals = ids.length
          ? await pagedLogs(
              (from, to) =>
                logsClient.getContractEvents({ ...range, eventName: "PassApproved", args: { proposalId: ids }, fromBlock: from, toBlock: to }),
              fromBlock,
              toBlock
            )
          : [];

        const passByProposal = new Map(minted.map((l) => [String(l.args.proposalId), l.args.passId as bigint]));
        const next: Proposal[] = proposed.map((l) => {
          const id = l.args.proposalId as bigint;
          return {
            proposalId: id,
            grantee: l.args.grantee as Address,
            proposer: l.args.proposer as Address,
            expiry: l.args.expiry as bigint,
            scopes: (l.args.scopes as readonly string[]) ?? [],
            purpose: Number(l.args.purpose ?? 0),
            approvers: approvals.filter((a) => a.args.proposalId === id).map((a) => a.args.approver as Address),
            executed: passByProposal.has(String(id)),
            passId: passByProposal.get(String(id)),
          };
        });

        if (!cancelled) {
          setProposals(next.reverse());
          setPassIds(minted.map((l) => l.args.passId as bigint).reverse());
        }
      } catch (error) {
        console.error("Failed to read the estate ledger:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [consentTokenId, enabled, version]);

  return { proposals, passIds, loading, reload };
}
