import { useReadContract, useWaitForTransactionReceipt } from 'wagmi';
import { useDnrWrite } from './useDnrWrite';
import { Address, decodeEventLog, type Hex } from 'viem';
import { consentTokenAbi } from '@/generated/abis';

const CONSENT_TOKEN_ADDRESS = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;

export function useConsentRules(tokenId: bigint) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'getConsentRules',
    args: [tokenId],
    query: {
      select: (data) => {
        const [scopes, audience, purpose, expiry, state] = data as readonly [
          readonly string[],
          number,
          number,
          bigint,
          number
        ];
        return {
          scopes,
          audience,
          purpose,
          expiry,
          state,
        };
      },
    },
  });
}

/** Spec 11: the private-rules commitment (zero hash when the rules are public) */
export function useRulesCommitment(tokenId: bigint) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'rulesCommitment',
    args: [tokenId],
  });
}

export function useHeartbeatConfig(tokenId: bigint) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'getHeartbeatConfig',
    args: [tokenId],
  });
}

export function useIsHeartbeatMissed(tokenId: bigint) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'isHeartbeatMissed',
    args: [tokenId],
    query: {
      refetchInterval: 1000, // Poll every second for real-time updates
    },
  });
}

export function useTokenOwner(tokenId: bigint) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'ownerOf',
    args: [tokenId],
  });
}

export function useHasAttestedDeath(tokenId: bigint, heir: Address) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'hasAttestedDeath',
    args: [tokenId, heir],
  });
}

export function useIsTokenLocked(tokenId: bigint) {
  return useReadContract({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    functionName: 'locked',
    args: [tokenId],
  });
}

export function useMintConsentToken() {
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: isConfirming, isSuccess, data: receipt } = useWaitForTransactionReceipt({
    hash,
  });

  // The new token's ID, from the ERC-721 Transfer(from = 0) in the receipt
  let tokenId: bigint | undefined;
  for (const log of receipt?.logs ?? []) {
    if (log.address.toLowerCase() !== CONSENT_TOKEN_ADDRESS.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: consentTokenAbi, data: log.data, topics: log.topics });
      if (ev.eventName === 'Transfer' && BigInt(ev.args.from as string) === 0n) {
        tokenId = ev.args.tokenId as bigint;
        break;
      }
    } catch {
      // not a ConsentToken event we can decode
    }
  }

  const mint = async (params: {
    scopes: string[];
    audience: 0 | 1 | 2; // FAMILY_ONLY | ANYONE | DO_NOT_RESURRECT
    purpose: 0 | 1; // PRIVATE | COMMERCIAL
    expiry: bigint;
    heirs: Address[];
    heirThreshold: number;
    heartbeatInterval: number;
    /** Spec 8: also require a registrar's EAS attestation and an unchallenged window */
    deathProof?: { registrars: Address[]; challengeWindow: number };
    /** Spec 11: store only this commitment; scopes, audience and purpose stay off chain */
    privateCommitment?: Hex;
  }) => {
    if (params.privateCommitment) {
      writeContract({
        address: CONSENT_TOKEN_ADDRESS,
        abi: consentTokenAbi,
        functionName: 'mintPrivate',
        args: [
          params.privateCommitment,
          params.expiry,
          params.heirs,
          BigInt(params.heirThreshold),
          BigInt(params.heartbeatInterval),
          params.deathProof?.registrars ?? [],
          BigInt(params.deathProof?.challengeWindow ?? 0),
        ],
      });
      return;
    }
    const base = [
      params.scopes,
      params.audience,
      params.purpose,
      params.expiry,
      params.heirs,
      BigInt(params.heirThreshold),
      BigInt(params.heartbeatInterval),
    ] as const;
    writeContract(
      params.deathProof
        ? {
            address: CONSENT_TOKEN_ADDRESS,
            abi: consentTokenAbi,
            functionName: 'mintWithDeathProof',
            args: [...base, params.deathProof.registrars, BigInt(params.deathProof.challengeWindow)],
          }
        : { address: CONSENT_TOKEN_ADDRESS, abi: consentTokenAbi, functionName: 'mint', args: [...base] }
    );
  };

  return {
    mint,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    tokenId,
    error,
  };
}

export function useSendHeartbeat() {
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const sendHeartbeat = (tokenId: bigint) => {
    writeContract({
      address: CONSENT_TOKEN_ADDRESS,
      abi: consentTokenAbi,
      functionName: 'heartbeat',
      args: [tokenId],
    });
  };

  return {
    sendHeartbeat,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  };
}

// Measured on Sepolia (2026-11-27): ~252k for a first attestation, ~307k for the final one;
// ~494k for the first attestation on a death-proof token (it opens the claim).
// Sepolia charges far more than forge's local EVM for storage writes: size limits from chain data.
const ATTEST_GAS_LIMIT = 800_000n;

export function useAttestDeath() {
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const attestDeath = (tokenId: bigint) => {
    writeContract({
      address: CONSENT_TOKEN_ADDRESS,
      abi: consentTokenAbi,
      functionName: 'attestDeath',
      args: [tokenId],
      // The final attestation also marks the token DECEASED and moves it to estate custody.
      // An estimate from a node that has not seen the other heirs' attestations prices only
      // the cheap path and runs out of gas, so give fixed headroom (unused gas is refunded).
      gas: ATTEST_GAS_LIMIT,
    });
  };

  return {
    attestDeath,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  };
}
