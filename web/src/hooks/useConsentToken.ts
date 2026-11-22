import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { Address, decodeEventLog } from 'viem';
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
  const { writeContract, data: hash, error, isPending } = useWriteContract();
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
  }) => {
    writeContract({
      address: CONSENT_TOKEN_ADDRESS,
      abi: consentTokenAbi,
      functionName: 'mint',
      args: [
        params.scopes,
        params.audience,
        params.purpose,
        params.expiry,
        params.heirs,
        BigInt(params.heirThreshold),
        BigInt(params.heartbeatInterval),
      ],
    });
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
  const { writeContract, data: hash, error, isPending } = useWriteContract();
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

export function useAttestDeath() {
  const { writeContract, data: hash, error, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const attestDeath = (tokenId: bigint) => {
    writeContract({
      address: CONSENT_TOKEN_ADDRESS,
      abi: consentTokenAbi,
      functionName: 'attestDeath',
      args: [tokenId],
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
